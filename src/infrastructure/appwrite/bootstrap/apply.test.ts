import { describe, expect, it } from "vitest";
import type { Functions, Storage, TablesDB } from "node-appwrite";
import { BUCKET, DATABASE_ID, MAINTENANCE_FUNCTION, SCHEMA_METADATA_ROW_ID, SCHEMA_VERSION, TABLES } from "../schema/definitions";
import { planSchemaApplication, type AppwriteSchemaReader, type SchemaPlan } from "./planner";
import { applySchemaPlan, type AppwriteBootstrapClients } from "./apply";

function emptyReader(): AppwriteSchemaReader {
  return {
    getDatabase: async () => undefined,
    listTables: async () => [],
    listColumns: async () => [],
    listIndexes: async () => [],
    getBucket: async () => undefined,
    getFunction: async () => undefined,
    getSchemaVersionRow: async () => undefined,
  };
}

function recordingClients(
  initialColumns: { tableId: string; key: string; status: string; size?: number; type?: string; elements?: readonly string[]; required?: boolean }[] = [],
  initialIndexes: { tableId: string; key: string; status: string }[] = [],
  version?: number,
): AppwriteBootstrapClients & { calls: string[] } {
  const calls: string[] = [];
  const columns = structuredClone(initialColumns);
  const indexes = structuredClone(initialIndexes);
  const tablesDB = {
    create: async ({ databaseId }: { databaseId: string }) => {
      calls.push(`db:${databaseId}`);
    },
    createTable: async ({ tableId }: { tableId: string }) => {
      calls.push(`table:${tableId}`);
    },
    listColumns: async ({ tableId }: { tableId: string }) => ({
      columns: columns.filter((column) => column.tableId === tableId).map(({ key, status, size, type, elements, required }) => ({ key, status, size, type, elements, required })),
      total: 0,
    }),
    listIndexes: async ({ tableId }: { tableId: string }) => ({
      indexes: indexes.filter((index) => index.tableId === tableId).map(({ key, status }) => ({ key, status })),
      total: 0,
    }),
    createStringColumn: async ({ tableId, key, size, required }: { tableId: string; key: string; size: number; required: boolean }) => {
      calls.push(`col:str:${tableId}.${key}`);
      columns.push({ tableId, key, status: "available", size, type: "string", required });
    },
    createMediumtextColumn: async ({ tableId, key, required }: { tableId: string; key: string; required: boolean }) => {
      calls.push(`col:mediumtext:${tableId}.${key}`);
      columns.push({ tableId, key, status: "available", type: "mediumtext", required });
    },
    createBigIntColumn: async ({ tableId, key }: { tableId: string; key: string }) => {
      calls.push(`col:bigint:${tableId}.${key}`);
      columns.push({ tableId, key, status: "available" });
    },
    createIntegerColumn: async ({ tableId, key }: { tableId: string; key: string }) => {
      calls.push(`col:int:${tableId}.${key}`);
      columns.push({ tableId, key, status: "available" });
    },
    createDatetimeColumn: async ({ tableId, key }: { tableId: string; key: string }) => {
      calls.push(`col:dt:${tableId}.${key}`);
      columns.push({ tableId, key, status: "available" });
    },
    createEnumColumn: async ({ tableId, key, elements }: { tableId: string; key: string; elements: string[] }) => {
      calls.push(`col:enum:${tableId}.${key}`);
      columns.push({ tableId, key, status: "available", elements });
    },
    createIndex: async ({ tableId, key }: { tableId: string; key: string }) => {
      calls.push(`index:${tableId}.${key}`);
      indexes.push({ tableId, key, status: "available" });
    },
    updateStringColumn: async ({ tableId, key, size, required, xdefault }: { tableId: string; key: string; size: number; required: boolean; xdefault: string | null }) => {
      calls.push(`col:widen:${tableId}.${key}:${size}:${String(xdefault)}`);
      const column = columns.find((candidate) => candidate.tableId === tableId && candidate.key === key);
      if (!column) throw new Error("missing column");
      column.size = size;
      column.required = required;
      column.status = "available";
    },
    updateEnumColumn: async ({ tableId, key, elements, required }: { tableId: string; key: string; elements: string[]; required: boolean }) => {
      calls.push(`col:enum-expand:${tableId}.${key}:${elements.length}`);
      const column = columns.find((candidate) => candidate.tableId === tableId && candidate.key === key);
      if (!column) throw new Error("missing column");
      column.elements = elements;
      column.required = required;
      column.status = "available";
    },
    getRow: async () => ({ version }),
    createTransaction: async () => ({ $id: "migration" }),
    updateTransaction: async () => {},
    updateRow: async ({ rowId }: { rowId: string }) => { calls.push(`row:${rowId}`); },
    createRow: async ({ rowId }: { rowId: string }) => {
      calls.push(`row:${rowId}`);
    },
  } as unknown as TablesDB;
  const storage = {
    createBucket: async ({ bucketId }: { bucketId: string }) => {
      calls.push(`bucket:${bucketId}`);
    },
  } as unknown as Storage;
  const functions = {
    create: async ({ functionId }: { functionId: string }) => {
      calls.push(`fn:${functionId}`);
    },
  } as unknown as Functions;
  return { tablesDB, storage, functions, calls };
}

function completeColumnsWithLegacyHouseholdName() {
  return TABLES.flatMap((table) => table.columns.map((column) => ({
    tableId: table.id,
    key: column.key,
    status: "available",
    size: table.id === "households" && column.key === "name" ? 64 : column.size,
    type: column.kind,
    required: column.required,
  })));
}

function completeColumnsWithLegacyProfileDisplayName() {
  return TABLES.flatMap((table) => table.columns.map((column) => ({
    tableId: table.id,
    key: column.key,
    status: "available",
    size: table.id === "profiles" && column.key === "displayName" ? 64 : column.size,
    type: column.kind,
    required: column.required,
  })));
}

function completeColumnsWithLegacyExpenseCategories() {
  const legacyCategories = ["internet", "gas", "groceries", "food", "entertainment", "cigarettes", "pets", "repairs", "housing", "others"];
  return TABLES.flatMap((table) => table.columns.map((column) => ({
    tableId: table.id,
    key: column.key,
    status: "available",
    size: column.size,
    type: column.kind,
    elements: table.id === "expenses" && column.key === "iconCategory" ? legacyCategories : column.elements,
    required: column.required,
  })));
}

function completeColumnsWithoutManualSource() {
  return TABLES.flatMap((table) => table.columns
    .filter((column) => table.id !== "expenses" || column.key !== "manualSourceJson")
    .map((column) => ({ tableId: table.id, key: column.key, status: "available", type: column.kind, required: column.required, size: column.size, elements: column.elements })));
}

function completeIndexes() {
  return TABLES.flatMap((table) => table.indexes.map((index) => ({
    tableId: table.id,
    key: index.key,
    status: "available",
  })));
}

describe("schema bootstrap applier", () => {
  it("does no work if an upgrade plan was superseded by a newer schema", async () => {
    const stale = { ...await planSchemaApplication(emptyReader()), createDatabase: false, metadataRowVersion: SCHEMA_VERSION - 1 };
    const clients = recordingClients([], [], SCHEMA_VERSION + 1);
    await expect(applySchemaPlan(stale, clients, { dryRun: false })).rejects.toThrow(/version changed/i);
    expect(clients.calls).toEqual([]);
  });

  it("refuses to bootstrap over tables added after the initial plan", async () => {
    const stale = { ...await planSchemaApplication(emptyReader()), createDatabase: false, inspectSettings: true };
    const clients = recordingClients();
    Object.assign(clients.tablesDB, { listTables: async () => ({ tables: [{ $id: "schema_metadata" }] }) });
    await expect(applySchemaPlan(stale, clients, { dryRun: false })).rejects.toThrow(/no longer empty/i);
    expect(clients.calls).toEqual([]);
  });

  it("performs no remote calls during dry-run and still reports the full ordered plan", async () => {
    const clients = recordingClients();
    const plan = await planSchemaApplication(emptyReader());
    const result = await applySchemaPlan(plan, clients, { dryRun: true });
    expect(clients.calls).toEqual([]);
    expect(result.performed[0]).toBe(`database:create ${DATABASE_ID}`);
    expect(result.performed).toContain(`column:create expenses.amountPoisha (bigint)`);
    expect(result.performed).toContain(`bucket:create ${BUCKET.id} (private, deny-by-default)`);
    expect(result.performed.at(-1)).toBe(`schema_metadata:publish ${SCHEMA_METADATA_ROW_ID} (version ${SCHEMA_VERSION})`);
    expect(result.performed.filter((action) => action.startsWith("table:create")).length).toBe(TABLES.length);
  });

  it("creates resources in dependency order with columns before indexes and metadata last", async () => {
    const clients = recordingClients();
    const plan = await planSchemaApplication(emptyReader());
    await applySchemaPlan(plan, clients, { dryRun: false });
    expect(clients.calls.indexOf(`table:expenses`)).toBeLessThan(clients.calls.indexOf(`col:bigint:expenses.amountPoisha`));
    expect(clients.calls.indexOf(`col:str:expenses.expenseDate`)).toBeLessThan(clients.calls.indexOf(`index:expenses.by_household_expense_date`));
    expect(clients.calls.indexOf(`fn:${MAINTENANCE_FUNCTION.id}`)).toBeLessThan(clients.calls.indexOf(`row:${SCHEMA_METADATA_ROW_ID}`));
    expect(clients.calls.at(-1)).toBe(`row:${SCHEMA_METADATA_ROW_ID}`);
    expect(clients.calls.filter((call) => call.startsWith("bucket:"))).toEqual([`bucket:${BUCKET.id}`]);
  });

  it("widens an approved string column, verifies readiness, then writes metadata last", async () => {
    const clients = recordingClients(completeColumnsWithLegacyHouseholdName(), completeIndexes(), 2);
    const plan: SchemaPlan = {
      databaseExists: true,
      createDatabase: false,
      tables: [],
      existingCompleteTables: [],
      bucketExists: true,
      createBucket: false,
      functionExists: true,
      createFunction: false,
      metadataRowVersion: 2,
      createMetadataRow: true,
      provisioning: [],
      errors: [],
      drifts: [],
      safeStringCapacityIncreases: [{ tableId: "households", columnKey: "name", fromSize: 64, toSize: 16_383, required: true }],
      safeEnumElementExpansions: [],
      safeOptionalColumnAdditions: [],
    };
    await applySchemaPlan(plan, clients, { dryRun: false, pollIntervalMs: 1, barrierTimeoutMs: 50 });
    expect(clients.calls).toContain("col:widen:households.name:16383:null");
    expect(clients.calls.at(-1)).toBe(`row:${SCHEMA_METADATA_ROW_ID}`);
  });

  it("withholds metadata when an approved widening fails", async () => {
    const clients = recordingClients(completeColumnsWithLegacyHouseholdName(), completeIndexes(), 2);
    const tablesDB = clients.tablesDB as unknown as { updateStringColumn: () => Promise<void> };
    tablesDB.updateStringColumn = async () => { throw new Error("provider rejected widening"); };
    const plan: SchemaPlan = {
      databaseExists: true, createDatabase: false, tables: [], existingCompleteTables: [],
      bucketExists: true, createBucket: false, functionExists: true, createFunction: false,
      metadataRowVersion: 2, createMetadataRow: true, provisioning: [], errors: [], drifts: [],
      safeStringCapacityIncreases: [{ tableId: "households", columnKey: "name", fromSize: 64, toSize: 16_383, required: true }],
      safeEnumElementExpansions: [],
      safeOptionalColumnAdditions: [],
    };
    await expect(applySchemaPlan(plan, clients, { dryRun: false })).rejects.toThrow(/provider rejected widening/);
    expect(clients.calls).not.toContain(`row:${SCHEMA_METADATA_ROW_ID}`);
  });

  it("widens Profile Display Name, verifies capacity availability, then writes Schema V5 metadata last", async () => {
    const clients = recordingClients(completeColumnsWithLegacyProfileDisplayName(), completeIndexes(), 4);
    const plan: SchemaPlan = {
      databaseExists: true, createDatabase: false, tables: [], existingCompleteTables: [],
      bucketExists: true, createBucket: false, functionExists: true, createFunction: false,
      metadataRowVersion: 4, createMetadataRow: true, provisioning: [], errors: [], drifts: [],
      safeStringCapacityIncreases: [{ tableId: "profiles", columnKey: "displayName", fromSize: 64, toSize: 16_383, required: true }],
      safeEnumElementExpansions: [],
      safeOptionalColumnAdditions: [],
    };
    await applySchemaPlan(plan, clients, { dryRun: false, pollIntervalMs: 1, barrierTimeoutMs: 50 });
    expect(clients.calls).toContain("col:widen:profiles.displayName:16383:null");
    expect(clients.calls.at(-1)).toBe(`row:${SCHEMA_METADATA_ROW_ID}`);
  });

  it("expands the approved Expense enum additively, verifies the values, then writes metadata last", async () => {
    const clients = recordingClients(completeColumnsWithLegacyExpenseCategories(), completeIndexes(), 8);
    const plan: SchemaPlan = {
      databaseExists: true, createDatabase: false, tables: [], existingCompleteTables: [],
      bucketExists: true, createBucket: false, functionExists: true, createFunction: false,
      metadataRowVersion: 8, createMetadataRow: true, provisioning: [], errors: [], drifts: [],
      safeStringCapacityIncreases: [],
      safeEnumElementExpansions: [{
        tableId: "expenses",
        columnKey: "iconCategory",
        fromElements: ["internet", "gas", "groceries", "food", "entertainment", "cigarettes", "pets", "repairs", "housing", "others"],
        toElements: ["internet", "electricity", "gas", "groceries", "food", "entertainment", "cigarettes", "pets", "repairs", "housing", "loan", "others"],
        required: false,
      }],
      safeOptionalColumnAdditions: [],
    };
    await applySchemaPlan(plan, clients, { dryRun: false, pollIntervalMs: 1, barrierTimeoutMs: 50 });
    expect(clients.calls).toContain("col:enum-expand:expenses.iconCategory:12");
    expect(clients.calls.at(-1)).toBe(`row:${SCHEMA_METADATA_ROW_ID}`);
  });

  it("adds only the optional Manual Expense column and advances metadata after readiness", async () => {
    const clients = recordingClients(completeColumnsWithoutManualSource(), completeIndexes(), 9);
    const expenseTable = TABLES.find((table) => table.id === "expenses")!;
    const sourceColumn = expenseTable.columns.find((column) => column.key === "manualSourceJson")!;
    const plan: SchemaPlan = {
      databaseExists: true, createDatabase: false,
      tables: [{ table: expenseTable, tableExists: true, columns: [sourceColumn], indexes: [] }],
      existingCompleteTables: [], bucketExists: true, createBucket: false,
      functionExists: true, createFunction: false,
      metadataRowVersion: 9, createMetadataRow: true, provisioning: [], errors: [], drifts: [],
      safeStringCapacityIncreases: [], safeEnumElementExpansions: [],
      safeOptionalColumnAdditions: [{
        tableId: "expenses", columnKey: "manualSourceJson", kind: "mediumtext", required: false,
        fromSchemaVersion: 9, toSchemaVersion: 10,
      }],
    };
    await applySchemaPlan(plan, clients, { dryRun: false, pollIntervalMs: 1, barrierTimeoutMs: 50 });
    expect(clients.calls).toContain("col:mediumtext:expenses.manualSourceJson");
    expect(clients.calls.at(-1)).toBe(`row:${SCHEMA_METADATA_ROW_ID}`);
    expect(clients.calls.filter((call) => call.startsWith("col:")).map((call) => call.startsWith("col:mediumtext:"))).toEqual([true]);
  });

  it("keeps Schema V4 metadata when the Profile widening never becomes available", async () => {
    const clients = recordingClients(completeColumnsWithLegacyProfileDisplayName(), completeIndexes(), 4);
    const originalListColumns = (clients.tablesDB as unknown as { listColumns: (input: { tableId: string }) => Promise<{ columns: unknown[] }> }).listColumns;
    (clients.tablesDB as unknown as { listColumns: (input: { tableId: string }) => Promise<{ columns: unknown[] }> }).listColumns = async (input) => {
      const result = await originalListColumns(input);
      if (input.tableId !== "profiles") return result;
      return {
        ...result,
        columns: result.columns.map((column) => {
          const value = column as { key?: string };
          return value.key === "displayName" ? { ...value, status: "processing" } : value;
        }),
      };
    };
    const plan: SchemaPlan = {
      databaseExists: true, createDatabase: false, tables: [], existingCompleteTables: [],
      bucketExists: true, createBucket: false, functionExists: true, createFunction: false,
      metadataRowVersion: 4, createMetadataRow: true, provisioning: [], errors: [], drifts: [],
      safeStringCapacityIncreases: [{ tableId: "profiles", columnKey: "displayName", fromSize: 64, toSize: 16_383, required: true }],
      safeEnumElementExpansions: [],
      safeOptionalColumnAdditions: [],
    };
    await expect(applySchemaPlan(plan, clients, { dryRun: false, pollIntervalMs: 1, barrierTimeoutMs: 5 })).rejects.toThrow(/profiles\.displayName/);
    expect(clients.calls).not.toContain(`row:${SCHEMA_METADATA_ROW_ID}`);
  });
});
