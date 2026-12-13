/**
 * Manual R4 backup: exports database rows and every currently retained Receipt
 * binary into one self-verifying directory outside the repository.
 *
 * Usage:
 *   npx tsx scripts/appwrite-backup.mts
 *   npx tsx scripts/appwrite-backup.mts --online-copy
 *   npx tsx scripts/appwrite-backup.mts --verify <backup-directory>
 *   npx tsx scripts/appwrite-backup.mts --discard-incomplete <staging-name> --yes
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { FORMAT, pausedWriters, publishedDirectory, assertInventory, readSnapshot, listStorageFiles, ledgerDigest, digest, imageExtension } from "./snapshot-integrity";
import { discardAbandonedExport, finishPublication, markStagingDirectory } from "./snapshot-staging";
import { SCHEMA_VERSION } from "../src/infrastructure/appwrite/schema/definitions";
import { Client, Storage, TablesDB } from "node-appwrite";
import sharp from "sharp";
import { loadAppwriteCliEnv } from "./appwrite-cli-env";
import { resolveVerifiedReceiptBinaryPath } from "./receipt-backup-path";
import { resolveVerifiedAvatarBinaryPath } from "./avatar-backup-path";
import { assertAvatarBackupCoverage, hasAvatar } from "./avatar-backup-integrity";

const DATABASE_ID = "hft";
const BUCKET_ID = "receipts";
const MAX_RECEIPT_DECODED_PIXELS = 268_402_689;
const MAX_AVATAR_DECODED_PIXELS = 40_000_000;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
interface ReceiptManifestEntry {
  readonly receiptId: string;
  readonly relativePath: string;
  readonly mimeType: "image/jpeg" | "image/png" | "image/webp";
  readonly sizeBytes: number;
  readonly sha256: string;
}

interface BackupManifest {
  readonly formatVersion: typeof FORMAT;
  readonly schemaVersion: number;
  readonly balanceDigest: string;
  readonly createdAt: string;
  readonly projectId: string;
  readonly scope: string;
  readonly rowsSha256: string;
  readonly tableCounts: Readonly<Record<string, number>>;
  readonly receipts: readonly ReceiptManifestEntry[];
  readonly avatars: readonly AvatarManifestEntry[];
}

interface AvatarManifestEntry {
  readonly userId: string;
  readonly relativePath: string;
  readonly mimeType: ReceiptManifestEntry["mimeType"];
  readonly sizeBytes: number;
  readonly sha256: string;
}

function sha256(value: Uint8Array | string): string {
  return createHash("sha256").update(value).digest("hex");
}

function expectedSharpFormat(mimeType: ReceiptManifestEntry["mimeType"]): string {
  return mimeType === "image/jpeg" ? "jpeg" : mimeType.slice("image/".length);
}

async function verifyDecodedImage(bytes: Uint8Array, mimeType: ReceiptManifestEntry["mimeType"], maxPixels = MAX_RECEIPT_DECODED_PIXELS): Promise<void> {
  imageExtension(mimeType);
  const decoder = sharp(bytes, { failOn: "error", sequentialRead: true, limitInputPixels: maxPixels });
  const metadata = await decoder.metadata();
  if (metadata.format !== expectedSharpFormat(mimeType) || !metadata.width || !metadata.height || metadata.width * metadata.height > maxPixels) {
    throw new Error(`Backup binary is not a valid ${mimeType} image.`);
  }
  await decoder.stats();
}

async function verifyBackup(directory: string): Promise<{ manifest: BackupManifest; bytes: number }> {
  const root = resolve(directory);
  const manifestRaw = readFileSync(join(root, "manifest.json"), "utf8");
  const manifestDigest = readFileSync(join(root, "manifest.sha256"), "utf8").trim();
  if (sha256(manifestRaw) !== manifestDigest) throw new Error("Backup manifest checksum mismatch.");
  const manifest = JSON.parse(manifestRaw) as BackupManifest;
  if (Number(manifest.formatVersion) === 3) throw new Error("Legacy v3 archive. Incomplete V12 inventory. Preserve for diagnostics only.");
  if (manifest.formatVersion !== FORMAT) throw new Error("Unsupported backup format.");
  const rowsRaw = readFileSync(join(root, "rows.json"), "utf8");
  if (sha256(rowsRaw) !== manifest.rowsSha256) throw new Error("Backup rows checksum mismatch.");
  const rows = JSON.parse(rowsRaw) as { tables: Record<string, { count: number; rows: Array<Record<string, unknown>> }> };
  assertInventory(rows.tables, manifest.tableCounts, manifest.schemaVersion);
  if (ledgerDigest(rows.tables) !== manifest.balanceDigest) throw new Error("Backup balance digest mismatch.");
  const metadata = new Map((rows.tables.receipt_metadata?.rows ?? []).map((row) => [String(row.$id), row]));
  const seenReceipts = new Set<string>();
  let totalBytes = 0;
  for (const receipt of manifest.receipts) {
    if (seenReceipts.has(receipt.receiptId)) throw new Error(`Duplicate Receipt backup entry for ${receipt.receiptId}.`);
    seenReceipts.add(receipt.receiptId);
    const row = metadata.get(receipt.receiptId);
    if (!row || row.contentState !== "available" || row.mimeType !== receipt.mimeType || Number(row.sizeBytes) !== receipt.sizeBytes || row.checksum !== receipt.sha256) {
      throw new Error(`Receipt metadata/binary mapping mismatch for ${receipt.receiptId}.`);
    }
    const bytes = new Uint8Array(readFileSync(resolveVerifiedReceiptBinaryPath(root, receipt.receiptId, receipt.relativePath)));
    if (bytes.byteLength !== receipt.sizeBytes || sha256(bytes) !== receipt.sha256) throw new Error(`Receipt binary checksum mismatch for ${receipt.receiptId}.`);
    await verifyDecodedImage(bytes, receipt.mimeType);
    totalBytes += bytes.byteLength;
  }
  const availableCount = [...metadata.values()].filter((row) => row.contentState === "available").length;
  if (availableCount !== manifest.receipts.length) throw new Error("Not every available Receipt has one backed-up binary.");
  const profiles = new Map((rows.tables.profiles?.rows ?? []).map((row) => [String(row.$id), row]));
  assertAvatarBackupCoverage([...profiles.values()], manifest.avatars);
  const seenAvatars = new Set<string>();
  for (const avatar of manifest.avatars) {
    if (seenAvatars.has(avatar.userId)) throw new Error(`Duplicate avatar backup entry for ${avatar.userId}.`);
    seenAvatars.add(avatar.userId);
    const profile = profiles.get(avatar.userId);
    if (!profile || typeof profile.avatarFileId !== "string" || !profile.avatarFileId.startsWith("avatar_") || !profile.avatarUpdatedAt) {
      throw new Error(`Profile/avatar mapping mismatch for ${avatar.userId}.`);
    }
    const bytes = new Uint8Array(readFileSync(resolveVerifiedAvatarBinaryPath(root, avatar.userId, avatar.relativePath)));
    if (bytes.byteLength < 1 || bytes.byteLength > MAX_AVATAR_BYTES || bytes.byteLength !== avatar.sizeBytes || sha256(bytes) !== avatar.sha256) {
      throw new Error(`Avatar binary checksum mismatch for ${avatar.userId}.`);
    }
    await verifyDecodedImage(bytes, avatar.mimeType, MAX_AVATAR_DECODED_PIXELS);
    totalBytes += bytes.byteLength;
  }
  const profileAvatarCount = [...profiles.values()].filter(hasAvatar).length;
  if (profileAvatarCount !== manifest.avatars.length) throw new Error("Not every Profile avatar pointer has exactly one backed-up binary.");
  return { manifest, bytes: totalBytes };
}

const verifyIndex = process.argv.indexOf("--verify");
const discardIndex = process.argv.indexOf("--discard-incomplete");
const backupParent = process.env.APPWRITE_BACKUP_DIR ?? join(homedir(), "hft-backups");
if (discardIndex >= 0) {
  const name = process.argv[discardIndex + 1];
  if (verifyIndex >= 0 || !name || !process.argv.includes("--yes")) throw new Error("Usage: --discard-incomplete <staging-name> --yes");
  discardAbandonedExport(backupParent, name);
  console.log("Removed the selected incomplete local export.");
} else if (verifyIndex >= 0) {
  const directory = process.argv[verifyIndex + 1];
  if (!directory || !existsSync(directory)) throw new Error("Usage: --verify <backup-directory>");
  const verified = await verifyBackup(publishedDirectory(directory));
  console.log(JSON.stringify({ verify: true, directory: resolve(directory), receipts: verified.manifest.receipts.length, avatars: verified.manifest.avatars.length, binaryBytes: verified.bytes, counts: verified.manifest.tableCounts }, null, 2));
} else {
  const cliEnv = loadAppwriteCliEnv(process.argv);
  // The owner can take a best-effort online copy on Free without stopping service.
  // Both inventories must agree. This is distinct from a fenced export.
  const online = process.argv.includes("--online-copy");
  const revision = online ? undefined : await pausedWriters(cliEnv);
  const client = new Client().setEndpoint(cliEnv.endpoint).setProject(cliEnv.projectId).setKey(cliEnv.runtimeApiKey);
  const tables = new TablesDB(client);
  const storage = new Storage(client);
  const stamp = new Date().toISOString().replaceAll(":", "-");
  mkdirSync(backupParent, { recursive: true, mode: 0o700 });
  const parent = realpathSync(backupParent);
  const repo = realpathSync(process.cwd());
  if (parent === repo || parent.startsWith(repo + sep)) throw new Error("Choose a private backup directory outside the repository.");
  const destination = join(parent, `hft-${online ? "online-copy" : "backup"}-${stamp}`);
  const root = mkdtempSync(join(parent, ".hft-incomplete-"));
  try {
    if (process.platform === "win32") {
      const sid = execFileSync("whoami.exe", ["/user", "/fo", "csv", "/nh"], { encoding: "utf8", windowsHide: true }).match(/S-1-\d+(?:-\d+)+/)?.[0];
      if (!sid) throw new Error("Cannot identify the backup owner.");
      execFileSync("icacls.exe", [root, "/inheritance:r", "/grant:r", `*${sid}:(OI)(CI)F`], { windowsHide: true });
    }
    markStagingDirectory(root);
    const receiptDirectory = join(root, "receipts");
    const avatarDirectory = join(root, "avatars");
    mkdirSync(receiptDirectory, { recursive: true });
    mkdirSync(avatarDirectory, { recursive: true });

    const exported = await readSnapshot(tables, DATABASE_ID);
    const counts = Object.fromEntries(Object.entries(exported).map(([id, entry]) => [id, entry.count]));
    assertInventory(exported, counts, SCHEMA_VERSION);
    const metadataRows = exported.receipt_metadata?.rows ?? [];
    const knownStorageIds = new Set(metadataRows.filter(row => row.contentState === "available").map(row => String(row.storageFileId)));
    const profileRows = exported.profiles?.rows ?? [];
    const avatarPointers = profileRows.filter(hasAvatar);
    for (const profile of avatarPointers) knownStorageIds.add(String(profile.avatarFileId));
    const storageFiles = await listStorageFiles(storage);
    if (knownStorageIds.size !== metadataRows.filter(row => row.contentState === "available").length + avatarPointers.length) {
      throw new Error("Duplicate Storage pointer.");
    }
    const storageById = new Map(storageFiles.map((file) => [file.$id, file]));
    const manifestReceipts: ReceiptManifestEntry[] = [];
    for (const row of metadataRows) {
      const fileId = String(row.storageFileId);
      if (row.contentState !== "available") {
        if (storageById.has(fileId)) throw new Error("Terminal Receipt still has Storage content.");
        continue;
      }
      if (!storageById.has(fileId)) throw new Error("Available Receipt is missing Storage content.");
      const downloaded = await storage.getFileDownload({ bucketId: BUCKET_ID, fileId });
      const bytes = new Uint8Array(downloaded);
      const mimeType = String(row.mimeType) as ReceiptManifestEntry["mimeType"];
      const digest = sha256(bytes);
      if (bytes.byteLength !== Number(row.sizeBytes) || digest !== String(row.checksum)) throw new Error(`Available Receipt ${String(row.$id)} failed size/checksum validation.`);
      await verifyDecodedImage(bytes, mimeType);
      const relativePath = `receipts/${String(row.$id)}.bin`;
      writeFileSync(join(root, relativePath), bytes);
      manifestReceipts.push({ receiptId: String(row.$id), relativePath, mimeType, sizeBytes: bytes.byteLength, sha256: digest });
    }
    const manifestAvatars: AvatarManifestEntry[] = [];
    for (const profile of avatarPointers) {
      const userId = String(profile.$id);
      const fileId = String(profile.avatarFileId);
      if (!fileId.startsWith("avatar_") || !profile.avatarUpdatedAt) throw new Error(`Profile ${userId} has invalid avatar infrastructure.`);
      const providerFile = storageById.get(fileId);
      if (!providerFile) throw new Error(`Profile ${userId} is missing its authoritative avatar binary.`);
      const mimeType = String(providerFile.mimeType) as AvatarManifestEntry["mimeType"];
      if (!(["image/jpeg", "image/png", "image/webp"] as const).includes(mimeType)) throw new Error(`Profile ${userId} has an unsupported avatar format.`);
      const bytes = new Uint8Array(await storage.getFileDownload({ bucketId: BUCKET_ID, fileId }));
      if (bytes.byteLength < 1 || bytes.byteLength > MAX_AVATAR_BYTES || bytes.byteLength !== providerFile.sizeOriginal) throw new Error(`Profile ${userId} avatar size verification failed.`);
      await verifyDecodedImage(bytes, mimeType, MAX_AVATAR_DECODED_PIXELS);
      const relativePath = `avatars/${userId}.bin`;
      const digest = sha256(bytes);
      writeFileSync(join(root, relativePath), bytes);
      manifestAvatars.push({ userId, relativePath, mimeType, sizeBytes: bytes.byteLength, sha256: digest });
    }
    const orphans = storageFiles.filter((file) => !knownStorageIds.has(file.$id));
    if (orphans.length) throw new Error(`Backup refused: ${orphans.length} untracked private Storage file(s) require reconciliation.`);

    // Collect twice around the binary reads. Provider revisions and row identities
    // catch replacements, edits and changes with identical aggregate counts.
    const second = await readSnapshot(tables, DATABASE_ID);
    const filesAfter = await listStorageFiles(storage);
    if (digest(exported) !== digest(second) || digest(storageFiles) !== digest(filesAfter)) {
      throw new Error("Data changed during backup. Retry when writers are idle.");
    }
    const rowsPayload = JSON.stringify({ createdAt: new Date().toISOString(), databaseId: DATABASE_ID, tables: exported }, null, 2);
    writeFileSync(join(root, "rows.json"), rowsPayload, "utf8");
    const manifest: BackupManifest = {
      formatVersion: FORMAT,
      schemaVersion: SCHEMA_VERSION,
      balanceDigest: ledgerDigest(exported),
      createdAt: new Date().toISOString(),
      projectId: cliEnv.projectId,
      scope: (online ? "Online double-read copy. Writers were not paused. " : "") + "Database rows plus all authoritative private Receipt and Profile Picture binaries",
      rowsSha256: sha256(rowsPayload),
      tableCounts: counts,
      receipts: manifestReceipts,
      avatars: manifestAvatars,
    };
    const manifestPayload = JSON.stringify(manifest, null, 2);
    writeFileSync(join(root, "manifest.json"), manifestPayload, "utf8");
    writeFileSync(join(root, "manifest.sha256"), sha256(manifestPayload), "utf8");
    const verified = await verifyBackup(root);
    if (!online && await pausedWriters(cliEnv) !== revision) throw new Error("Writer settings changed during backup.");
    if (existsSync(destination)) throw new Error("Backup destination already exists.");
    renameSync(root, destination);
    finishPublication(destination);
    console.log(JSON.stringify({ written: destination, verified: true, receipts: verified.manifest.receipts.length, avatars: verified.manifest.avatars.length, binaryBytes: verified.bytes, counts: manifest.tableCounts }, null, 2));
  } finally {
    if (existsSync(root) && dirname(root) === parent && !lstatSync(root).isSymbolicLink() && realpathSync(root) === root) {
      rmSync(root, { recursive: true, force: true });
    }
  }
}
