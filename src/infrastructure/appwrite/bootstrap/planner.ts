import { AppwriteException, Query, type Functions, type Storage, type TablesDB } from "node-appwrite";
import {
  BUCKET,
  DATABASE_ID,
  MAINTENANCE_FUNCTION,
  SAFE_ENUM_ELEMENT_EXPANSIONS,
  SAFE_OPTIONAL_COLUMN_ADDITIONS,
  SAFE_STRING_CAPACITY_INCREASES,
  SCHEMA_METADATA_ROW_ID,
  SCHEMA_VERSION,
  TABLES,
  type ColumnDefinition,
  type IndexDefinition,
  type TableDefinition,
} from "../schema/definitions";

export interface ExistingColumn {
  readonly key: string;
  readonly array?: boolean;
  readonly status?: string;
  readonly kind?: string;
  readonly format?: string;
  readonly elements?: readonly string[];
  readonly size?: number;
  readonly required?: boolean;
}

interface Resource {
  readonly id: string;
  readonly enabled?: boolean;
  readonly rowSecurity?: boolean;
  readonly $permissions?: readonly string[];
  readonly [key: string]: unknown;
}

export interface ExistingIndex {
  readonly type?: string;
  readonly columns?: readonly string[];
  readonly orders?: readonly string[] | null;
  readonly key: string;
  readonly status?: string;
}

export interface AppwriteSchemaReader {
  readonly inspectSettings?: boolean;
  getDatabase(databaseId: string): Promise<Resource | undefined>;
  listTables(databaseId: string): Promise<readonly Resource[]>;
  listColumns(databaseId: string, tableId: string): Promise<readonly ExistingColumn[]>;
  listIndexes(databaseId: string, tableId: string): Promise<readonly ExistingIndex[]>;
  getBucket(bucketId: string): Promise<Resource | undefined>;
  getFunction(functionId: string): Promise<Resource | undefined>;
  getSchemaVersionRow(): Promise<{ version: number } | undefined>;
}

export function appwriteSchemaReader(clients: Readonly<{ tablesDB: TablesDB; storage?: Storage; functions?: Functions }>): AppwriteSchemaReader {
  async function optional(missingType: string, call: () => Promise<{ $id: string }>): Promise<Resource | undefined> {
    try {
      const result = await call();
      return { ...result, id: result.$id };
    } catch (error) {
      if (error instanceof AppwriteException && error.code === 404 && error.type === missingType) return undefined;
      throw error;
    }
  }
  async function pages<T extends { $id?: string; key?: string }>(read: (queries: string[]) => Promise<readonly T[]>): Promise<T[]> {
    const items: T[] = [];
    const seen = new Set<string>();
    for (;;) {
      const batch = await read([Query.limit(100), Query.offset(items.length)]);
      for (const item of batch) {
        const id = item.key ?? item.$id;
        if (!id || seen.has(id)) throw new Error("Incomplete or repeated Appwrite resource page.");
        seen.add(id);
      }
      items.push(...batch);
      if (batch.length < 100) return items;
    }
  }
  return {
    inspectSettings: true,
    getDatabase: (databaseId) => optional("database_not_found", () => clients.tablesDB.get({ databaseId })),
    listTables: async databaseId => (await pages(async queries =>
      (await clients.tablesDB.listTables({ databaseId, queries })).tables
    )).map(table => ({ ...table, id: table.$id })),
    listColumns: async (databaseId, tableId) => (await pages(async queries =>
      (await clients.tablesDB.listColumns({ databaseId, tableId, queries })).columns
    )).map(column => ({ ...column, kind: column.type })) as ExistingColumn[],
    listIndexes: async (databaseId, tableId) => pages(async queries =>
      (await clients.tablesDB.listIndexes({ databaseId, tableId, queries })).indexes),
    getBucket: (bucketId) => { const storage = clients.storage; return storage ? optional("storage_bucket_not_found", () => storage.getBucket({ bucketId })) : Promise.resolve(undefined); },
    getFunction: (functionId) => { const functions = clients.functions; return functions ? optional("function_not_found", () => functions.get({ functionId })) : Promise.resolve(undefined); },
    getSchemaVersionRow: async () => {
      try {
        const row = await clients.tablesDB.getRow({ databaseId: DATABASE_ID, tableId: "schema_metadata", rowId: SCHEMA_METADATA_ROW_ID });
        return { version: Number(row.version) };
      } catch (error) {
        if (error instanceof AppwriteException && error.code === 404 &&
            (error.type === "row_not_found" || error.type === "document_not_found")) return undefined;
        throw error;
      }
    },
  };
}

export interface PlannedTable {
  readonly table: TableDefinition;
  readonly tableExists: boolean;
  readonly columns: readonly ColumnDefinition[];
  readonly indexes: readonly IndexDefinition[];
}

export interface SafeStringCapacityIncrease {
  readonly tableId: string;
  readonly columnKey: string;
  readonly fromSize: number;
  readonly toSize: number;
  readonly required: boolean;
}

export interface SafeEnumElementExpansion {
  readonly tableId: string;
  readonly columnKey: string;
  readonly fromElements: readonly string[];
  readonly toElements: readonly string[];
  readonly required: boolean;
}

export interface SafeOptionalColumnAddition {
  readonly tableId: string;
  readonly columnKey: string;
  readonly kind: ColumnDefinition["kind"];
  readonly required: false;
  readonly fromSchemaVersion: number;
  readonly toSchemaVersion: number;
}

const PROVISIONING_STATUSES = ["processing"];
const FATAL_PROVISIONING_STATUSES = ["failed", "stuck", "deleting"];

function enumElementsMatch(existing: readonly string[] | undefined, desired: readonly string[] | undefined): boolean {
  return existing !== undefined && desired !== undefined &&
    existing.length === desired.length &&
    existing.every((element, index) => element === desired[index]);
}

function isSafeEnumElementExpansion(existing: readonly string[] | undefined, desired: readonly string[] | undefined): boolean {
  if (existing === undefined || desired === undefined || desired.length <= existing.length) return false;
  if (new Set(existing).size !== existing.length || new Set(desired).size !== desired.length) return false;
  let desiredIndex = -1;
  for (const element of existing) {
    const nextIndex = desired.indexOf(element);
    if (nextIndex <= desiredIndex) return false;
    desiredIndex = nextIndex;
  }
  return true;
}

function columnTypeDrift(existing: ExistingColumn, desired: ColumnDefinition, safeEnumExpansion: boolean): string | undefined {
  if (desired.kind === "enum") {
    if (existing.kind !== "string" || existing.format !== "enum" || !Array.isArray(existing.elements)) {
      return `provider type '${existing.kind ?? "unknown"}' format '${existing.format ?? "none"}' does not identify the column as enum`;
    }
    if (!enumElementsMatch(existing.elements, desired.elements) && !safeEnumExpansion) {
      return `provider enum elements do not exactly match the desired enum elements`;
    }
    return undefined;
  }
  if (existing.kind !== undefined && existing.kind !== desired.kind) {
    return `type is '${existing.kind}', expected '${desired.kind}'`;
  }
  if (existing.format === "enum" || existing.elements !== undefined) {
    return `provider enum metadata is incompatible with desired type '${desired.kind}'`;
  }
  return undefined;
}

export interface SchemaPlan {
  readonly inspectSettings?: boolean;
  readonly databaseExists: boolean;
  readonly createDatabase: boolean;
  readonly tables: readonly PlannedTable[];
  readonly existingCompleteTables: readonly string[];
  readonly bucketExists: boolean;
  readonly createBucket: boolean;
  readonly functionExists: boolean;
  readonly createFunction: boolean;
  readonly metadataRowVersion?: number;
  readonly createMetadataRow: boolean;
  readonly provisioning: readonly string[];
  readonly errors: readonly string[];
  readonly drifts: readonly string[];
  readonly safeStringCapacityIncreases: readonly SafeStringCapacityIncrease[];
  readonly safeEnumElementExpansions: readonly SafeEnumElementExpansion[];
  readonly safeOptionalColumnAdditions: readonly SafeOptionalColumnAddition[];
}

export async function planSchemaApplication(reader: AppwriteSchemaReader): Promise<SchemaPlan> {
  const drifts: string[] = [];
  const errors: string[] = [];
  const provisioning: string[] = [];
  const safeStringCapacityIncreases: SafeStringCapacityIncrease[] = [];
  const safeEnumElementExpansions: SafeEnumElementExpansion[] = [];
  const safeOptionalColumnAdditions: SafeOptionalColumnAddition[] = [];
  const database = await reader.getDatabase(DATABASE_ID);
  if (database && database.id !== DATABASE_ID) drifts.push(`Database identifier mismatch: ${database.id}.`);
  if (database && (database.enabled === false || (reader.inspectSettings && database.enabled !== true))) drifts.push("Database is disabled or unreadable.");
  const resources = database ? await reader.listTables(DATABASE_ID) : [];
  const existingTables = new Set(resources.map(table => table.id));
  for (const table of resources) {
    if (!TABLES.some(definition => definition.id === table.id)) drifts.push(`Unexpected table ${table.id}.`);
    if (reader.inspectSettings || table.$permissions || table.enabled !== undefined || table.rowSecurity !== undefined) {
      if (table.enabled !== true || table.rowSecurity !== false || table.$permissions?.length !== 0) {
        drifts.push(`Table ${table.id} has unexpected access settings or is disabled.`);
      }
    }
  }
  const metadataRow = existingTables.has("schema_metadata") ? await reader.getSchemaVersionRow() : undefined;
  const metadataRowVersion = metadataRow?.version;
  if (metadataRowVersion !== undefined && (!Number.isInteger(metadataRowVersion) || metadataRowVersion < 1 || metadataRowVersion > SCHEMA_VERSION)) {
    errors.push("Unsupported schema version. Use matching or newer migration tooling.");
  }
  if (reader.inspectSettings && resources.length && !metadataRow) errors.push("Existing tables lack an authoritative schema version.");
  const plannedTables: PlannedTable[] = [];
  const complete: string[] = [];
  for (const definition of TABLES) {
    if (!existingTables.has(definition.id)) {
      plannedTables.push({ columns: definition.columns, indexes: definition.indexes, table: definition, tableExists: false });
      continue;
    }
    const [existingColumns, existingIndexes] = await Promise.all([
      reader.listColumns(DATABASE_ID, definition.id),
      reader.listIndexes(DATABASE_ID, definition.id),
    ]);
    const missingColumns = definition.columns.filter((column) => !existingColumns.some((existing) => existing.key === column.key));
    for (const column of missingColumns) {
      const addition = SAFE_OPTIONAL_COLUMN_ADDITIONS.find((candidate) =>
        candidate.tableId === definition.id && candidate.columnKey === column.key &&
        candidate.kind === column.kind && candidate.required === column.required &&
        candidate.toSchemaVersion <= SCHEMA_VERSION,
      );
      if (addition && metadataRowVersion === addition.fromSchemaVersion) {
        safeOptionalColumnAdditions.push(addition);
      } else if (column.key === "manualSourceJson" || (metadataRowVersion !== undefined && metadataRowVersion >= 9)) {
        drifts.push(`Column ${definition.id}.${column.key} is missing without an approved additive migration from Schema V${metadataRowVersion ?? "unknown"}.`);
      }
    }
    const missingIndexes = definition.indexes.filter((index) => !existingIndexes.some((existing) => existing.key === index.key));
    for (const existing of existingIndexes) {
      if (!definition.indexes.some(index => index.key === existing.key)) drifts.push(`Table ${definition.id} has unexpected index ${existing.key}.`);
    }
    const unexpectedColumns = existingColumns.filter(
      (existing) => existing.key !== "$id" && !definition.columns.some((column) => column.key === existing.key),
    );
    for (const column of definition.columns) {
      const existing = existingColumns.find((candidate) => candidate.key === column.key);
      const state = existing?.status;
      if (state !== undefined && PROVISIONING_STATUSES.includes(state)) provisioning.push(`${definition.id}.column:${column.key}`);
      if (state !== undefined && FATAL_PROVISIONING_STATUSES.includes(state)) errors.push(`Column ${definition.id}.${column.key} is in provider state '${state}'.`);
      if (!existing) continue;
      if (reader.inspectSettings && (!existing.kind || typeof existing.required !== "boolean" ||
          (column.kind === "string" && existing.size === undefined) ||
          !["available", ...PROVISIONING_STATUSES, ...FATAL_PROVISIONING_STATUSES].includes(state ?? ""))) {
        errors.push(`Column ${definition.id}.${column.key} has incomplete metadata or unknown readiness.`);
      }
      if (existing.array === true) drifts.push(`Column ${definition.id}.${column.key} must be scalar.`);
      const safeEnumExpansion =
        column.kind === "enum" &&
        isSafeEnumElementExpansion(existing.elements, column.elements) &&
        SAFE_ENUM_ELEMENT_EXPANSIONS.some((migration) =>
          migration.tableId === definition.id &&
          migration.columnKey === column.key &&
          migration.schemaVersion <= SCHEMA_VERSION &&
          enumElementsMatch(existing.elements, migration.fromElements) &&
          enumElementsMatch(column.elements, migration.toElements),
        ) &&
        (existing.required === undefined || existing.required === column.required);
      const typeDrift = columnTypeDrift(existing, column, safeEnumExpansion);
      if (typeDrift) {
        drifts.push(`Column ${definition.id}.${column.key} ${typeDrift}; type changes are refused.`);
        continue;
      }
      if (existing.required !== undefined && existing.required !== column.required) {
        drifts.push(`Column ${definition.id}.${column.key} required=${existing.required}, expected ${column.required}; required-state changes are refused.`);
      }
      if (safeEnumExpansion) {
        safeEnumElementExpansions.push({
          tableId: definition.id,
          columnKey: column.key,
          fromElements: [...(existing.elements ?? [])],
          toElements: [...(column.elements ?? [])],
          required: column.required,
        });
        continue;
      }
      if (column.kind !== "string" || column.size === undefined || existing.size === undefined || existing.size === column.size) continue;
      if (existing.size > column.size) {
        drifts.push(`Column ${definition.id}.${column.key} capacity ${existing.size} exceeds desired ${column.size}; capacity decreases are refused.`);
        continue;
      }
      const approved = SAFE_STRING_CAPACITY_INCREASES.some(
        (migration) =>
          migration.tableId === definition.id &&
          migration.columnKey === column.key &&
          migration.fromSize === existing.size &&
          migration.toSize === column.size &&
          migration.schemaVersion <= SCHEMA_VERSION,
      );
      if (!approved) {
        drifts.push(`Column ${definition.id}.${column.key} capacity increase ${existing.size} -> ${column.size} is not explicitly approved.`);
        continue;
      }
      safeStringCapacityIncreases.push({
        tableId: definition.id,
        columnKey: column.key,
        fromSize: existing.size,
        toSize: column.size,
        required: column.required,
      });
    }
    for (const index of definition.indexes) {
      const actual = existingIndexes.find(existing => existing.key === index.key);
      const state = actual?.status;
      if (actual && reader.inspectSettings && !["available", ...PROVISIONING_STATUSES, ...FATAL_PROVISIONING_STATUSES].includes(state ?? "")) {
        errors.push(`Index ${definition.id}.${index.key} has unknown readiness.`);
      }
      if (actual && (reader.inspectSettings || actual.type || actual.columns || actual.orders)) {
        if (actual.type !== index.type || JSON.stringify(actual.columns) !== JSON.stringify(index.columns) ||
            actual.orders?.some(order => order && order.toUpperCase() !== "ASC")) {
          drifts.push(`Table ${definition.id} index ${index.key} has unexpected type, columns or order.`);
        }
      }
      if (state !== undefined && PROVISIONING_STATUSES.includes(state)) provisioning.push(`${definition.id}.index:${index.key}`);
      if (state !== undefined && FATAL_PROVISIONING_STATUSES.includes(state)) errors.push(`Index ${definition.id}.${index.key} is in provider state '${state}'.`);
    }
    if (missingColumns.length > 0 || missingIndexes.length > 0) {
      plannedTables.push({ columns: missingColumns, indexes: missingIndexes, table: definition, tableExists: true });
    }
    if (unexpectedColumns.length > 0) {
      drifts.push(`Table ${definition.id} has unmanaged columns: ${unexpectedColumns.map((column) => column.key).join(", ")}.`);
    }
    const fullyCorrect =
      missingColumns.length === 0 &&
      missingIndexes.length === 0 &&
      unexpectedColumns.length === 0 &&
      !safeStringCapacityIncreases.some((operation) => operation.tableId === definition.id) &&
      !safeEnumElementExpansions.some((operation) => operation.tableId === definition.id) &&
      !safeOptionalColumnAdditions.some((operation) => operation.tableId === definition.id) &&
      !drifts.some((entry) => entry.startsWith(`Column ${definition.id}.`) || entry.startsWith(`Table ${definition.id} `)) &&
      !provisioning.some((resource) => resource.startsWith(`${definition.id}.`)) &&
      !errors.some((entry) => entry.startsWith(`Column ${definition.id}.`) || entry.startsWith(`Index ${definition.id}.`));
    if (fullyCorrect) complete.push(definition.id);
  }
  const [bucket, maintenance] = await Promise.all([reader.getBucket(BUCKET.id), reader.getFunction(MAINTENANCE_FUNCTION.id)]);
  function checkSettings(resource: Resource | undefined, expected: Record<string, unknown>) {
    if (!resource || (!reader.inspectSettings && Object.keys(resource).length === 1)) return;
    for (const [key, value] of Object.entries(expected)) {
      const actual = resource[key];
      const same = Array.isArray(value) && Array.isArray(actual)
        ? JSON.stringify([...value].sort()) === JSON.stringify([...actual].sort())
        : value === actual;
      if (!same) drifts.push(`Resource ${resource.id} differs on ${key}.`);
    }
  }
  checkSettings(bucket, { enabled: true, fileSecurity: BUCKET.fileSecurity, $permissions: [], maximumFileSize: BUCKET.maxFileSizeBytes,
    allowedFileExtensions: BUCKET.allowedExtensions, encryption: BUCKET.encryption, antivirus: BUCKET.antivirus });
  checkSettings(maintenance, { enabled: true, runtime: MAINTENANCE_FUNCTION.runtime, execute: MAINTENANCE_FUNCTION.execute,
    interval: MAINTENANCE_FUNCTION.intervalMinutes, timeout: MAINTENANCE_FUNCTION.timeoutSeconds, logging: MAINTENANCE_FUNCTION.logging,
    events: [], scopes: ["tables.read", "tables.write", "rows.read", "rows.write", "files.read", "files.write"] });
  return {
    inspectSettings: reader.inspectSettings,
    createBucket: !bucket,
    createDatabase: !database,
    createFunction: !maintenance,
    createMetadataRow: errors.length === 0 && (metadataRow === undefined || metadataRow.version < SCHEMA_VERSION),
    databaseExists: Boolean(database),
    drifts,
    errors,
    provisioning,
    existingCompleteTables: complete,
    functionExists: Boolean(maintenance),
    bucketExists: Boolean(bucket),
    metadataRowVersion,
    safeStringCapacityIncreases,
    safeEnumElementExpansions,
    safeOptionalColumnAdditions,
    tables: plannedTables,
  };
}
