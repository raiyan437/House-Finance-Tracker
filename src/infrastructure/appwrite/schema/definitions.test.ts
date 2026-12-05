import { describe, expect, it } from "vitest";
import {
  BUCKET,
  AVATAR_MAX_FILE_BYTES,
  CARD_NAME_STORAGE_CAPACITY,
  EXPENSE_NAME_STORAGE_CAPACITY,
  HOUSEHOLD_NAME_STORAGE_CAPACITY,
  MAINTENANCE_FUNCTION,
  MANUAL_SOURCE_JSON_MAX_CHARACTERS,
  PROFILE_DISPLAY_NAME_STORAGE_CAPACITY,
  RECEIPT_MAX_FILE_BYTES,
  SCHEMA_VERSION,
  TABLES,
  tableById,
  type TableDefinition,
} from "./definitions";

function columns(table: TableDefinition): Map<string, string> {
  return new Map(table.columns.map((column) => [column.key, column.kind]));
}

describe("Appwrite schema definitions (approved Schema V11)", () => {
  it("stores every exact monetary value in a bigint column", () => {
    expect(columns(tableById("expenses")!).get("amountPoisha")).toBe("bigint");
    const settlements = columns(tableById("settlements")!);
    expect(settlements.get("amountPoisha")).toBe("bigint");
    expect(settlements.get("originalAmountPoisha")).toBe("bigint");
    for (const table of TABLES) {
      for (const column of table.columns) {
        if (column.key.toLowerCase().includes("poisha")) expect(column.kind).toBe("bigint");
      }
    }
  });

  it("stores the optional Manual Expense source on the existing parent Expense row", () => {
    const expense = tableById("expenses")!;
    expect(expense.columns.find((column) => column.key === "manualSourceJson")).toEqual({
      key: "manualSourceJson", kind: "mediumtext", required: false,
    });
    expect(TABLES.some((table) => table.id === "expense_items")).toBe(false);
    expect(MANUAL_SOURCE_JSON_MAX_CHARACTERS).toBe(4_194_303);
  });

  it("keeps private Card associations out of the general Expense row", () => {
    const expenseColumns = [...columns(tableById("expenses")!).keys()];
    expect(expenseColumns.some((key) => key.toLowerCase().includes("card"))).toBe(false);
    expect(tableById("expense_card_private_details")).toBeDefined();
    expect(tableById("expenses")!.columns.map((c) => c.key)).not.toContain("cardAssocToken");
  });

  it("does not persist derived financial-lock state", () => {
    for (const table of TABLES) {
      expect(table.columns.map((column) => column.key)).not.toContain("financialLockedAt");
      expect(table.columns.map((column) => column.key)).not.toContain("lockedAt");
    }
  });

  it("does not persist balances, recommendations, or analytics aggregates", () => {
    const forbidden = ["balance", "recommendation_cache", "snapshot_total", "monthly_total"];
    for (const table of TABLES) {
      for (const column of table.columns) {
        expect(forbidden.some((fragment) => column.key.includes(fragment))).toBe(false);
      }
    }
  });

  it("defines the coordination guard and reservation infrastructure tables", () => {
    const ids = TABLES.map((table) => table.id);
    for (const id of ["coordination_guards", "receipt_reservations", "command_outcomes", "schema_metadata"]) {
      expect(ids).toContain(id);
    }
  });

  it("keeps the receipts bucket private with frozen file limits", () => {
    expect(BUCKET.fileSecurity).toBe(true);
    expect(BUCKET.maxFileSizeBytes).toBe(RECEIPT_MAX_FILE_BYTES);
    expect(RECEIPT_MAX_FILE_BYTES).toBe(10 * 1024 * 1024);
  });

  it("defines exactly one scheduled maintenance function skeleton within Free-plan limits", () => {
    expect(MAINTENANCE_FUNCTION.intervalMinutes).toBe(60);
    expect(MAINTENANCE_FUNCTION.timeoutSeconds).toBeLessThanOrEqual(900);
    expect(MAINTENANCE_FUNCTION.execute).toEqual([]);
  });

  it("exposes a stable schema version and lookup helper", () => {
    expect(SCHEMA_VERSION).toBe(11);
    expect(tableById("personal_salaries")).toBeDefined();
    expect(tableById("personal_expenses")).toBeDefined();
    expect(tableById("carried_expense_balances")).toBeDefined();
    expect(TABLES.every((table) => table.id.length <= 36 && /^[a-z_]+$/.test(table.id))).toBe(true);
    expect(tableById("missing")).toBeUndefined();
  });

  it("defines the additive in-app notification table and retention lookup index", () => {
    const notifications = tableById("notifications")!;
    expect(notifications.columns.map((column) => column.key)).toEqual([
      "recipientUserId", "householdId", "scope", "type", "title", "body", "entityType", "entityId", "createdAt", "readAt",
    ]);
    expect(notifications.indexes).toEqual([
      { key: "by_recipient_created", type: "key", columns: ["recipientUserId", "createdAt"] },
      { key: "by_recipient_read", type: "key", columns: ["recipientUserId", "readAt"] },
      { key: "by_created", type: "key", columns: ["createdAt"] },
      { key: "by_entity", type: "key", columns: ["entityType", "entityId"] },
    ]);
  });

  it("defines indexed links and global date indexes needed for bounded retention", () => {
    expect(tableById("expenses")!.indexes).toContainEqual({ key: "retention_candidates", type: "key", columns: ["expenseDate"] });
    expect(tableById("personal_expenses")!.indexes).toContainEqual({ key: "retention_candidates", type: "key", columns: ["expenseDate"] });
    expect(tableById("audit_events")!.indexes).toContainEqual({ key: "by_aggregate", type: "key", columns: ["aggregateType", "aggregateId"] });
    expect(tableById("command_outcomes")!.indexes).toContainEqual({ key: "by_resource", type: "key", columns: ["resourceId"] });
    expect(tableById("receipt_reservations")!.indexes).toContainEqual({ key: "by_expense_state", type: "key", columns: ["expenseId", "state"] });
  });

  it("adds only optional private avatar infrastructure to Profiles", () => {
    const profileColumns = tableById("profiles")!.columns;
    expect(profileColumns.find((column) => column.key === "avatarFileId")).toEqual({
      key: "avatarFileId", kind: "string", size: 64, required: false,
    });
    expect(profileColumns.find((column) => column.key === "avatarUpdatedAt")).toEqual({
      key: "avatarUpdatedAt", kind: "datetime", required: false,
    });
    expect(tableById("profiles")!.indexes).toEqual([]);
    expect(AVATAR_MAX_FILE_BYTES).toBe(5_242_880);
  });

  it("treats Profile Display Name length as provider capacity rather than a product maximum", () => {
    const displayName = tableById("profiles")!.columns.find((column) => column.key === "displayName");
    expect(displayName).toEqual(expect.objectContaining({
      kind: "string",
      size: PROFILE_DISPLAY_NAME_STORAGE_CAPACITY,
      required: true,
    }));
    expect(PROFILE_DISPLAY_NAME_STORAGE_CAPACITY).toBe(16_383);
  });

  it("treats Household-name length as provider capacity rather than a product maximum", () => {
    const name = tableById("households")!.columns.find((column) => column.key === "name");
    expect(name).toEqual(expect.objectContaining({
      kind: "string",
      size: HOUSEHOLD_NAME_STORAGE_CAPACITY,
      required: true,
    }));
    expect(HOUSEHOLD_NAME_STORAGE_CAPACITY).toBe(16_383);
  });

  it("defines only the approved R3 name capacities and optional private snapshot name", () => {
    const cardName = tableById("cards")!.columns.find((column) => column.key === "name");
    const expenseName = tableById("expenses")!.columns.find((column) => column.key === "name");
    const snapshotName = tableById("expense_card_private_details")!.columns.find((column) => column.key === "cardName");
    expect(cardName).toEqual(expect.objectContaining({ kind: "string", size: CARD_NAME_STORAGE_CAPACITY, required: true }));
    expect(expenseName).toEqual(expect.objectContaining({ kind: "string", size: EXPENSE_NAME_STORAGE_CAPACITY, required: true }));
    expect(snapshotName).toEqual(expect.objectContaining({ kind: "string", size: CARD_NAME_STORAGE_CAPACITY, required: false }));
    expect(CARD_NAME_STORAGE_CAPACITY).toBe(16_383);
    expect(EXPENSE_NAME_STORAGE_CAPACITY).toBe(16_383);
    expect(tableById("expense_card_private_details")!.indexes.flatMap((index) => index.columns)).not.toContain("cardName");
  });
});
