import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { lstatSync, realpathSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { Client, Functions, Query, Sites, type TablesDB, type Storage } from "node-appwrite";
import type { AppwriteCliEnv } from "./appwrite-cli-env";
import { SCHEMA_VERSION, TABLES, SCHEMA_METADATA_ROW_ID } from "../src/infrastructure/appwrite/schema/definitions";

export const TABLE_IDS = TABLES.map(({ id }) => id);
export const FORMAT = 4;
export type SnapshotRow = Record<string, unknown>;
export type Snapshot = Record<string, { count: number; rows: SnapshotRow[] }>;

/** Operator-controlled downtime only. These commands never switch a live service off or on. */
export async function pausedWriters(env: AppwriteCliEnv): Promise<string> {
  if (!env.bootstrapApiKey) throw new Error("A read-only Site and Function inspection credential is required.");
  const client = new Client().setEndpoint(env.endpoint).setProject(env.projectId).setKey(env.bootstrapApiKey);
  const options = { queries: [Query.limit(100)], total: true };
  const [sites, functions] = await Promise.all([new Sites(client).list(options), new Functions(client).list(options)])
    .catch(() => { throw new Error("Unable to verify paused writers. Check Site and Function read access before maintenance."); });
  if (sites.total !== sites.sites.length || functions.total !== functions.functions.length) {
    throw new Error("Cannot prove the complete writer inventory.");
  }
  return writerRevision([...sites.sites, ...functions.functions], Date.now());
}

export function writerRevision(writers: readonly { $id: string; $updatedAt: string; timeout: number; enabled: boolean }[], now: number) {
  const revisions = writers.map(writer => {
    const updated = Date.parse(writer.$updatedAt);
    if (writer.enabled !== false || !Number.isFinite(updated) || !Number.isSafeInteger(writer.timeout) ||
        writer.timeout < 1 || updated + (writer.timeout + 30) * 1000 > now) {
      throw new Error("Pause Site and Function writers in an approved window and wait for running requests to drain.");
    }
    return [writer.$id, writer.$updatedAt, writer.timeout];
  });
  return digest(revisions);
}

export function publishedDirectory(directory: string) {
  const root = resolve(directory);
  if (basename(root).startsWith(".hft-incomplete-") || lstatSync(root).isSymbolicLink() ||
      basename(realpathSync(root)).startsWith(".hft-incomplete-")) throw new Error("Unpublished backup directory.");
  for (const file of ["rows.json", "manifest.json", "manifest.sha256"]) {
    const stat = lstatSync(join(root, file));
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Backup metadata must be regular files.");
  }
  return root;
}

export function dataOf(table: string, row: SnapshotRow) {
  const definition = TABLES.find(({ id }) => id === table);
  if (!definition) throw new Error("Unknown snapshot table.");
  const columns = new Set(definition.columns.map(({ key }) => key));
  const fields = Object.entries(row).filter(([key]) => !key.startsWith("$"));
  if (fields.some(([key]) => !columns.has(key))) throw new Error(`Unexpected application column in ${table}.`);
  return Object.fromEntries(fields);
}

export function assertInventory(snapshot: Snapshot, counts: Record<string, number>, version: number) {
  const expected = [...TABLE_IDS].sort().join(",");
  if (version !== SCHEMA_VERSION || [snapshot, counts].some((obj) => Object.keys(obj).sort().join(",") !== expected)) {
    throw new Error("Incomplete or unsupported snapshot inventory.");
  }
  for (const id of TABLE_IDS) {
    const { rows, count } = snapshot[id];
    const required = TABLES.find(table => table.id === id)!.columns.filter(column => column.required);
    const ids = new Set<string>();
    if (!Array.isArray(rows) || rows.length !== count || count !== counts[id]) throw new Error(`Incorrect count in ${id}.`);
    for (const row of rows) {
      if (typeof row.$id !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(row.$id) || ids.has(row.$id)) throw new Error(`Invalid or duplicate ID in ${id}.`);
      ids.add(row.$id);
      if (required.some(column => row[column.key] == null)) throw new Error(`Missing required column in ${id}.`);
      if (row.$permissions !== undefined && (!Array.isArray(row.$permissions) || row.$permissions.length)) {
        throw new Error(`Unexpected row access settings in ${id}.`);
      }
      dataOf(id, row);
    }
  }
  const markers = snapshot.schema_metadata.rows;
  if (markers.length !== 1 || markers[0].$id !== SCHEMA_METADATA_ROW_ID || markers[0].version !== version) {
    throw new Error("Schema marker does not match the snapshot.");
  }
  if (snapshot.coordination_guards.rows.some(row => row.logicalKey === "maintenance:lease" &&
      ((row.ownerValue != null && row.ownerValue !== "") || row.counter !== 0))) throw new Error("Resolve the maintenance lease before backup.");
  if (snapshot.coordination_guards.rows.some(row => String(row.logicalKey).startsWith("receipt-cleanup:")) ||
      snapshot.receipt_reservations.rows.some(row => row.state === "reserved")) {
    throw new Error("Finish pending receipt work before taking a recovery snapshot.");
  }
}

export function ledgerDigest(snapshot: Snapshot) {
  const worker = fileURLToPath(new URL("./snapshot-balances.mts", import.meta.url));
  return execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", worker], {
    input: JSON.stringify(snapshot), encoding: "utf8", windowsHide: true,
  }).trim();
}

export function businessDigest(snapshot: Snapshot) {
  return digest(TABLE_IDS.map(table => [table, snapshot[table].rows.map(row => {
    const fields = dataOf(table, row);
    if (table === "schema_metadata") delete fields.appliedAt;
    return [row.$id, fields];
  })]));
}

export function imageExtension(mime: string) {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  throw new Error("Unsupported archive image type.");
}

export function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v,
  )).digest("hex");
}

export async function readSnapshot(tables: TablesDB, databaseId: string): Promise<Snapshot> {
  const snapshot: Snapshot = {};
  for (const tableId of TABLE_IDS) {
    const rows: SnapshotRow[] = [];
    let cursor: string | undefined;
    let total: number | undefined;
    const cursors = new Set<string>();
    do {
      const queries = [Query.orderAsc("$id"), Query.limit(100)];
      if (cursor) queries.push(Query.cursorAfter(cursor));
      const page = await tables.listRows({ databaseId, tableId, queries, total: !cursor });
      if (!cursor) total = page.total;
      rows.push(...page.rows as SnapshotRow[]);
      const next = page.rows.at(-1)?.$id;
      if (page.rows.length === 100 && (!next || cursors.has(next))) throw new Error("Invalid snapshot cursor.");
      cursor = page.rows.length === 100 ? next : undefined;
      if (cursor) cursors.add(cursor);
    } while (cursor);
    if (rows.length !== total) throw new Error(`Incomplete or changing row count in ${tableId}.`);
    snapshot[tableId] = { count: rows.length, rows };
  }
  return snapshot;
}

export async function listStorageFiles(storage: Storage) {
  const files = [];
  const ids = new Set<string>();
  let total: number | undefined;
  let cursor: string | undefined;
  do {
    const queries = [Query.orderAsc("$id"), Query.limit(100)];
    const page = await storage.listFiles({ bucketId: "receipts", total: !cursor, queries: cursor ? [...queries, Query.cursorAfter(cursor)] : queries });
    if (!cursor) total = page.total;
    for (const file of page.files) {
      if (!file.$id || ids.has(file.$id)) throw new Error("Duplicate or missing Storage identity.");
      ids.add(file.$id);
    }
    files.push(...page.files);
    cursor = page.files.length === 100 ? page.files.at(-1)?.$id : undefined;
  } while (cursor);
  if (total !== files.length) throw new Error("Incomplete or changing Storage inventory.");
  return files;
}
