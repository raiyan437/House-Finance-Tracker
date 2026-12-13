import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { TablesDB } from "node-appwrite";
import { createInMemoryTablesDB, InMemoryTablesReader } from "./reads/in-memory-tables-reader.helper";
import { guardRowId, membershipRowId } from "./ids";
import { retainedExpenseDateCutoff, runMaintenance } from "../../../functions/maintenance/src/main.js";
import { createAppwriteReadRepositories } from "./reads/read-repositories.server";
import { financialContext } from "@/application/services/service-context";
import { householdId, userId } from "@/domain/shared/identifiers";
import { isoInstant } from "@/domain/shared/instant";

const NOW = new Date("2026-08-27T12:00:00.000Z");

class MaintenanceStorage {
  readonly files = new Map<string, { $id: string; $createdAt: string }>();
  beforeDelete?: (fileId: string) => Promise<void>;
  failNextDelete = false;

  async deleteFile(input: { fileId: string }) {
    await this.beforeDelete?.(input.fileId);
    if (this.failNextDelete) {
      this.failNextDelete = false;
      throw new Error("temporary Storage failure");
    }
    const deleted = this.files.delete(input.fileId);
    if (!deleted) throw Object.assign(new Error("missing"), { code: 404, type: "storage_file_not_found" });
  }

  async getFile({ fileId }: { fileId: string }) {
    const file = this.files.get(fileId);
    if (!file) throw Object.assign(new Error("missing"), { code: 404, type: "storage_file_not_found" });
    return file;
  }

  async listFiles() {
    return { files: [...this.files.values()] };
  }
}

function guard(logicalKey: string, counter: number) {
  return { $id: guardRowId(logicalKey), logicalKey, ownerValue: null, counter, version: 1, createdAt: "2026-08-01T00:00:00.000Z" };
}

function receipt(id: string, createdAt: string, overrides: Record<string, unknown> = {}) {
  return {
    $id: id,
    storageFileId: `receipt_${id.slice(2)}`,
    uploaderId: "u_creator",
    householdId: "h_house",
    expenseId: "e_expense",
    mimeType: "image/png",
    sizeBytes: 100,
    contentState: "available",
    contentRemovedAt: null,
    contentRemovedByUserId: null,
    originalFilename: null,
    checksum: "a".repeat(64),
    createdAt,
    ...overrides,
  };
}

function notification(id: string, createdAt: string) {
  return {
    $id: id,
    recipientUserId: "u_recipient",
    householdId: "h_house",
    scope: "household",
    type: "expense-created",
    title: "New expense",
    body: "Raiyan added Groceries — ৳1.00",
    entityType: "expense",
    entityId: "e_expense",
    createdAt,
    readAt: null,
  };
}

function instrumentedTables(reader: InMemoryTablesReader): { tables: TablesDB; committedOperationCounts: number[] } {
  const base = createInMemoryTablesDB(reader).tablesDB as unknown as Record<string, (...args: never[]) => unknown>;
  const counts = new Map<string, number>();
  const committedOperationCounts: number[] = [];
  const wrapped = { ...base } as Record<string, (...args: never[]) => unknown>;
  wrapped.listRows = (async (input: { tableId: string; queries?: string[] }) => {
    for (const serialized of input.queries ?? []) {
      const query = JSON.parse(serialized);
      if (query.method === "cursorAfter" && !await reader.getRow(input.tableId, query.values[0])) {
        throw Object.assign(new Error("Missing pagination row"), { code: 400, type: "general_cursor_not_found" });
      }
    }
    return base.listRows!(input as never);
  }) as never;
  for (const method of ["createRow", "updateRow", "deleteRow"]) {
    wrapped[method] = (async (input: { transactionId?: string }) => {
      if (input.transactionId) counts.set(input.transactionId, (counts.get(input.transactionId) ?? 0) + 1);
      return base[method]!(input as never);
    }) as never;
  }
  wrapped.updateTransaction = (async (input: { transactionId: string; commit?: boolean }) => {
    if (input.commit) committedOperationCounts.push(counts.get(input.transactionId) ?? 0);
    return base.updateTransaction!(input as never);
  }) as never;
  return { tables: wrapped as unknown as TablesDB, committedOperationCounts };
}

function seedBase(reader: InMemoryTablesReader) {
  reader.seed("profiles", []);
  reader.seed("receipt_metadata", []);
  reader.seed("receipt_reservations", []);
  reader.seed("coordination_guards", []);
}

function householdMember(userId: string, role = "member") {
  return {
    $id: membershipRowId("h_house", userId), householdId: "h_house", userId,
    role, status: "active", joinedAt: "2026-01-01T00:00:00.000Z", leftAt: null,
    statusChangedAt: "2026-01-01T00:00:00.000Z", version: 1,
  };
}

function expiredHouseholdExpense(overrides: Record<string, unknown> = {}) {
  return {
    $id: "e_old", householdId: "h_house", expenseDate: "2026-05-31", amountPoisha: "1000",
    payerId: "u_creator", allocationsJson: JSON.stringify([{ participantId: "u_member", sharePoisha: 1000 }]),
    deletedAt: null, createdAt: "2026-05-31T12:00:00.000Z", ...overrides,
  };
}

function readableExpense(overrides: Record<string, unknown>) {
  return expiredHouseholdExpense({
    name: "Local expense", splitMethod: "amount", paymentMethod: "cash", paymentRefJson: "{}",
    revision: 1, updatedAt: NOW.toISOString(), createdBy: "u_creator", ...overrides,
  });
}

function seedExpiredHousehold(reader: InMemoryTablesReader) {
  reader.seed("memberships", [householdMember("u_creator", "leader"), householdMember("u_member")]);
  reader.seed("expenses", [expiredHouseholdExpense()]);
  reader.seed("carried_expense_balances", [
    { $id: "carry_creator", householdId: "h_house", memberId: "u_creator", amountPoisha: "200", updatedAt: "2026-08-01T00:00:00.000Z" },
    { $id: "carry_member", householdId: "h_house", memberId: "u_member", amountPoisha: "-200", updatedAt: "2026-08-01T00:00:00.000Z" },
  ]);
  reader.seed("settlements", [
    { $id: "s_keep", householdId: "h_house", senderId: "u_member", receiverId: "u_creator", amountPoisha: 250, status: "confirmed", createdAt: "2026-08-01T00:00:00.000Z" },
    { $id: "s_pending", householdId: "h_house", senderId: "u_member", receiverId: "u_creator", amountPoisha: 80, status: "pending", createdAt: "2026-08-02T00:00:00.000Z" },
  ]);
  reader.seed("expense_comments", [{ $id: "c_old", householdId: "h_house", expenseId: "e_old", authorUserId: "u_member", body: "private note", createdAt: "2026-08-20T00:00:00.000Z" }]);
  reader.seed("expense_card_private_details", [{ $id: "e_old", ownerId: "u_creator", cardId: "card_old", cardName: "Old card", snapshotJson: "{}", createdAt: "2026-05-31T12:00:00.000Z" }]);
  reader.seed("audit_events", [
    { $id: "a_expense", householdId: "h_house", aggregateType: "expense", aggregateId: "e_old", actorId: "u_creator", action: "created", changedFieldsJson: "[]", occurredAt: "2026-05-31T12:00:00.000Z" },
    { $id: "a_receipt", householdId: "h_house", aggregateType: "receipt", aggregateId: "r_old", actorId: "u_creator", action: "uploaded", changedFieldsJson: "[]", occurredAt: "2026-05-31T12:00:00.000Z" },
  ]);
  reader.seed("command_outcomes", [
    { $id: "out_expense", actorId: "u_creator", commandType: "create-expense", commandId: "cmd_expense", intentDigest: "sha256:1", resourceId: "e_old", completedAt: "2026-05-31T12:00:00.000Z" },
    { $id: "out_comment", actorId: "u_member", commandType: "create-expense-comment", commandId: "cmd_comment", intentDigest: "sha256:2", resourceId: "c_old", completedAt: "2026-08-20T00:00:00.000Z" },
    { $id: "out_receipt", actorId: "u_creator", commandType: "upload-receipt", commandId: "cmd_receipt", intentDigest: "sha256:3", resourceId: "r_old", completedAt: "2026-05-31T12:00:00.000Z" },
  ]);
  reader.seed("notifications", [
    { ...notification("n_expense", "2026-08-20T00:00:00.000Z"), entityId: "e_old" },
    { ...notification("n_receipt", "2026-08-20T00:00:00.000Z"), $id: "n_receipt", type: "receipt-added", entityType: "receipt", entityId: "r_old" },
  ]);
  reader.seed("receipt_metadata", [receipt("r_old", "2026-05-31T12:00:00.000Z", { expenseId: "e_old" })]);
  reader.seed("receipt_reservations", [{ $id: "q_old", uploaderId: "u_creator", expenseId: "e_old", bytes: 100, state: "released", expiresAt: "2026-05-31T13:00:00.000Z", createdAt: "2026-05-31T12:00:00.000Z" }]);
  reader.seed("coordination_guards", [
    guard("financial:h_house", 0),
    guard("receipt-count:e_old", 1),
    guard("receipt-uploader-bytes:u_creator", 100),
    guard("receipt-project-bytes", 100),
  ]);
}

describe("bounded Appwrite maintenance worker", () => {
  it("drains two batches and preserves exact balances and visible history at each checkpoint", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    seedExpiredHousehold(reader);
    const household = householdId("h_house");
    const retained = readableExpense({ $id: "e_retained", expenseDate: "2026-06-01" });
    reader.seed("expenses", [
      ...Array.from({ length: 26 }, (_, index) => readableExpense({ $id: `e_${String(index).padStart(2, "0")}` })),
      readableExpense({ $id: "e_05_deleted", deletedAt: NOW.toISOString(), deletedByUserId: "u_creator" }),
      retained,
    ]);
    reader.seed("personal_expenses", Array.from({ length: 26 }, (_, index) => ({
      $id: `p_${String(index).padStart(2, "0")}`, ownerId: "u_creator", expenseDate: "2026-05-30",
    })));
    reader.seed("command_outcomes", Array.from({ length: 100 }, (_, index) => ({
      $id: `out_${String(index).padStart(3, "0")}`, resourceId: "p_00",
    })));
    reader.seed("settlements", [{
      $id: "s_keep", householdId: "h_house", senderId: "u_member", receiverId: "u_creator",
      amountPoisha: 250, originalAmountPoisha: 250, status: "confirmed",
      pairKey: '["h_house","u_creator","u_member"]', recommendationDigest: "fixture",
      createdAt: "2026-08-01T00:00:00.000Z", resolvedAt: "2026-08-02T00:00:00.000Z",
    }]);
    const repositories = createAppwriteReadRepositories(reader, userId("u_creator"), "fixture@example.test", {
      now: () => isoInstant(NOW.toISOString()),
    });
    const sheet = async () => {
      const snapshot = await financialContext(repositories, household);
      expect(snapshot.expenses.map((expense) => expense.expenseId)).toEqual(["e_retained"]);
      expect(snapshot.settlements).toHaveLength(1);
      return snapshot.sheet;
    };
    const before = await sheet();
    expect(before.balances.find((entry) => entry.memberId === "u_creator")?.balance).toBe(26950);
    expect(await repositories.expenses.getById("e_00" as never)).toBeUndefined();
    const { tables, committedOperationCounts } = instrumentedTables(reader);
    const storage = new MaintenanceStorage();
    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({
      householdExpenses: 25, personalExpenses: 25, expenseCleanupComplete: false,
    });
    expect(await sheet()).toEqual(before);
    expect(reader.table("command_outcomes")).toEqual([]);

    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({
      householdExpenses: 2, personalExpenses: 1, expenseCleanupComplete: true,
    });
    expect(await sheet()).toEqual(before);
    expect(reader.table("expenses").map((row) => row.$id)).toEqual(["e_retained"]);
    expect(reader.table("personal_expenses")).toEqual([]);
    expect(await reader.getRow("coordination_guards", guardRowId("maintenance:cursor:expense-cutoff")))
      .toMatchObject({ ownerValue: "2026-06-01" });
    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({
      householdExpenses: 0, personalExpenses: 0, expenseCleanupComplete: true,
    });
    expect(await sheet()).toEqual(before);
    expect(Math.max(...committedOperationCounts)).toBeLessThanOrEqual(100);
  });

  it("recovers a deleted Storage cursor and drains more than one page of old notifications", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    const orphanKey = "maintenance:cursor:orphans";
    const legacyKey = "maintenance:cursor:notifications";
    reader.seed("coordination_guards", [
      { ...guard(orphanKey, 0), ownerValue: "receipt_missing" },
      { ...guard(legacyKey, 0), ownerValue: "n_00" },
    ]);
    reader.seed("notifications", Array.from({ length: 26 }, (_, index) =>
      notification(`n_${String(index + 1).padStart(2, "0")}`, "2026-05-01T00:00:00.000Z")));
    const storage = new MaintenanceStorage();
    storage.files.set("receipt_old", { $id: "receipt_old", $createdAt: "2026-05-01T00:00:00.000Z" });
    vi.spyOn(storage, "listFiles").mockImplementation(async (...args: unknown[]) => {
      const input = args[0] as { queries: string[] };
      if (input.queries.some((query) => JSON.parse(query).method === "cursorAfter")) {
        throw Object.assign(new Error("Missing Storage cursor"), { code: 400, type: "general_cursor_not_found" });
      }
      return { files: [...storage.files.values()] };
    });
    const { tables } = instrumentedTables(reader);
    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({ notifications: 25, orphans: 1 });
    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({ notifications: 1, orphans: 0 });
    expect(reader.table("notifications")).toEqual([]);
  });

  it("retries a ledger read when compaction commits between the expense and carry queries", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    seedExpiredHousehold(reader);
    reader.seed("expenses", [readableExpense({ $id: "e_old" })]);
    const guardKey = "financial:h_house";
    const readRows = reader.listRows.bind(reader);
    let interleaved = false;
    const rows = vi.spyOn(reader, "listRows").mockImplementation(async (table, queries, tx) => {
      if (table === "expenses" && !interleaved) {
        interleaved = true;
        const stale = await readRows(table, queries, tx);
        reader.seed("expenses", []);
        reader.seed("coordination_guards", [{ ...guard(guardKey, 1), version: 2 }]);
        reader.seed("carried_expense_balances", [
          { $id: "carry_creator", householdId: "h_house", memberId: "u_creator", amountPoisha: "1200" },
          { $id: "carry_member", householdId: "h_house", memberId: "u_member", amountPoisha: "-1200" },
        ]);
        return stale;
      }
      return readRows(table, queries, tx);
    });
    const repositories = createAppwriteReadRepositories(reader, userId("u_creator"), "fixture@example.test", {
      now: () => isoInstant(NOW.toISOString()),
    });
    expect(await repositories.expenses.readHouseholdLedger!(householdId("h_house"))).toMatchObject({
      expenses: [], balanceExpenses: [], carried: [{ amount: BigInt(1200) }, { amount: BigInt(-1200) }],
    });
    expect(rows.mock.calls.filter(([table]) => table === "expenses")).toHaveLength(2);
  });

  it("uses the first day of the third retained Dhaka calendar month as the expense cutoff", () => {
    expect(retainedExpenseDateCutoff(new Date("2026-12-06T12:00:00.000Z"))).toBe("2026-10-01");
    expect(retainedExpenseDateCutoff(new Date("2027-01-02T12:00:00.000Z"))).toBe("2026-11-01");
  });

  it("rolls back compaction when a staged carry write disappears", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    seedExpiredHousehold(reader);
    const { tables } = instrumentedTables(reader);
    const intercepted = tables as unknown as { updateRow(input: { tableId: string }): Promise<unknown> };
    const original = intercepted.updateRow.bind(tables);
    intercepted.updateRow = async input => input.tableId === "carried_expense_balances" ? {} : original(input);
    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).rejects.toThrow(/balance parity/);
    expect(await reader.getRow("expenses", "e_old")).toBeDefined();
    expect(await reader.getRow("carried_expense_balances", "carry_creator")).toMatchObject({ amountPoisha: "200" });
  });

  it("expires only old recognized authentication counters", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    const old = `auth-rate:auth-login:${"a".repeat(64)}:1`;
    const unknown = `auth-rate:other:${"b".repeat(64)}:1`;
    const active = `auth-rate:auth-login:${"a".repeat(64)}:${Math.floor(NOW.getTime() / 900000)}`;
    reader.seed("coordination_guards", [guard(old, 1), guard(unknown, 1), guard(active, 1)]);
    const { tables } = instrumentedTables(reader);
    await runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW });
    expect(await reader.getRow("coordination_guards", guardRowId(old))).toBeUndefined();
    for (const key of [unknown, active]) expect(await reader.getRow("coordination_guards", guardRowId(key))).toBeDefined();
  });

  it("compacts an expired Household Expense, deletes its linked private rows/files, and keeps settlements", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    seedExpiredHousehold(reader);
    const storage = new MaintenanceStorage();
    storage.files.set("receipt_old", { $id: "receipt_old", $createdAt: "2026-05-31T12:00:00.000Z" });
    const { tables, committedOperationCounts } = instrumentedTables(reader);

    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({
      status: "completed", householdExpenses: 1, expenseCutoff: "2026-06-01",
    });

    expect(await reader.getRow("expenses", "e_old")).toBeUndefined();
    expect(reader.table("carried_expense_balances")).toEqual(expect.arrayContaining([
      expect.objectContaining({ householdId: "h_house", memberId: "u_creator", amountPoisha: "1200" }),
      expect.objectContaining({ householdId: "h_house", memberId: "u_member", amountPoisha: "-1200" }),
    ]));
    expect(await reader.getRow("settlements", "s_keep")).toBeDefined();
    expect(await reader.getRow("settlements", "s_pending")).toBeDefined();
    expect(await reader.getRow("expense_comments", "c_old")).toBeUndefined();
    expect(await reader.getRow("expense_card_private_details", "e_old")).toBeUndefined();
    expect(await reader.getRow("receipt_metadata", "r_old")).toBeUndefined();
    expect(await reader.getRow("receipt_reservations", "q_old")).toBeUndefined();
    expect(reader.table("audit_events")).toEqual([]);
    expect(reader.table("command_outcomes")).toEqual([]);
    expect(reader.table("notifications")).toEqual([]);
    expect(storage.files.has("receipt_old")).toBe(false);
    expect(Math.max(...committedOperationCounts)).toBeLessThanOrEqual(100);
  });

  it("finishes expense cleanup when the old receipt uses the pre-avatar file format", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    seedExpiredHousehold(reader);
    const digest = "a".repeat(34);
    const legacyId = `r_${digest}`;
    const fileId = `f_${digest}`;
    reader.seed("receipt_metadata", [
      receipt(legacyId, "2026-05-31T12:00:00.000Z", { storageFileId: fileId, expenseId: "e_old" }),
      receipt("r_keep", "2026-08-10T12:00:00.000Z", { expenseId: "e_keep" }),
    ]);
    const storage = new MaintenanceStorage();
    storage.files.set(fileId, { $id: fileId, $createdAt: "2026-05-31T12:00:00.000Z" });
    storage.files.set("receipt_keep", { $id: "receipt_keep", $createdAt: "2026-08-10T12:00:00.000Z" });
    const { tables } = instrumentedTables(reader);
    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({
      retention: 1, householdExpenses: 1, expenseCleanupComplete: true,
    });
    expect(await reader.getRow("receipt_metadata", legacyId)).toBeUndefined();
    expect(storage.files.has(fileId)).toBe(false);
    expect(storage.files.has("receipt_keep")).toBe(true);
    expect(await reader.getRow("carried_expense_balances", "carry_creator")).toMatchObject({ amountPoisha: "1200" });
  });

  it("refuses to delete a legacy file when its receipt digest does not match", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    const fileId = `f_${"b".repeat(34)}`;
    reader.seed("receipt_metadata", [
      receipt(`r_${"a".repeat(34)}`, "2026-05-01T00:00:00.000Z", { storageFileId: fileId }),
    ]);
    const storage = new MaintenanceStorage();
    storage.files.set(fileId, { $id: fileId, $createdAt: "2026-05-01T00:00:00.000Z" });
    const { tables } = instrumentedTables(reader);
    await expect(runMaintenance({ tables, storage, now: NOW })).rejects.toThrow("unsupported Storage identifier");
    expect(storage.files.has(fileId)).toBe(true);
  });

  it("resumes Household compaction after a temporary Receipt Storage failure", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    seedExpiredHousehold(reader);
    const storage = new MaintenanceStorage();
    storage.files.set("receipt_old", { $id: "receipt_old", $createdAt: "2026-05-31T12:00:00.000Z" });
    storage.failNextDelete = true;
    const { tables } = instrumentedTables(reader);

    await expect(runMaintenance({ tables, storage, now: NOW })).rejects.toThrow("temporary Storage failure");
    expect(await reader.getRow("expenses", "e_old")).toBeDefined();
    expect(await reader.getRow("carried_expense_balances", "carry_creator")).toMatchObject({ amountPoisha: "200" });
    expect(await reader.getRow("receipt_metadata", "r_old")).toBeDefined();
    expect(storage.files.has("receipt_old")).toBe(true);

    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({ householdExpenses: 1 });
    expect(await reader.getRow("expenses", "e_old")).toBeUndefined();
    expect(await reader.getRow("receipt_metadata", "r_old")).toBeUndefined();
    expect(storage.files.has("receipt_old")).toBe(false);
    expect(await reader.getRow("carried_expense_balances", "carry_creator")).toMatchObject({ amountPoisha: "1200" });
  });

  it("deletes a soft-deleted old expense without adding its contribution to carry", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("memberships", [householdMember("u_creator", "leader"), householdMember("u_member")]);
    reader.seed("expenses", [expiredHouseholdExpense({ deletedAt: "2026-06-01T00:00:00.000Z", deletedByUserId: "u_creator" })]);
    reader.seed("carried_expense_balances", []);
    reader.seed("settlements", []);
    reader.seed("expense_comments", []);
    reader.seed("expense_card_private_details", []);
    reader.seed("audit_events", []);
    reader.seed("command_outcomes", []);
    reader.seed("notifications", []);
    reader.seed("receipt_reservations", []);
    reader.seed("coordination_guards", [guard("financial:h_house", 0)]);

    await runMaintenance({ tables: createInMemoryTablesDB(reader).tablesDB as unknown as TablesDB, storage: new MaintenanceStorage(), now: NOW });

    expect(await reader.getRow("expenses", "e_old")).toBeUndefined();
    expect(reader.table("carried_expense_balances")).toEqual([]);
  });

  it("checks historical participants before removing expense dependencies", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    seedExpiredHousehold(reader);
    reader.seed("memberships", [householdMember("u_creator", "leader")]);
    const { tables } = instrumentedTables(reader);
    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).rejects.toThrow(/unknown Household member/i);
    expect(await reader.getRow("expense_comments", "c_old")).toBeDefined();
    expect(await reader.getRow("expenses", "e_old")).toBeDefined();
  });

  it("does not delete an active expired Household Expense when its allocations are malformed", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    seedExpiredHousehold(reader);
    reader.seed("expenses", [expiredHouseholdExpense({ allocationsJson: "not-json" })]);
    const { tables } = instrumentedTables(reader);

    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).rejects.toThrow(/allocation cannot be read/i);
    expect(await reader.getRow("expenses", "e_old")).toBeDefined();
    expect(await reader.getRow("carried_expense_balances", "carry_creator")).toMatchObject({ amountPoisha: "200" });
    expect(await reader.getRow("carried_expense_balances", "carry_member")).toMatchObject({ amountPoisha: "-200" });
  });

  it("defers compaction while an upload reservation is still active", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    seedExpiredHousehold(reader);
    reader.seed("receipt_reservations", [{
      $id: "q_active", uploaderId: "u_creator", expenseId: "e_old", bytes: 100,
      state: "reserved", expiresAt: "2026-08-27T13:00:00.000Z", createdAt: "2026-08-27T12:00:00.000Z",
    }]);
    const { tables } = instrumentedTables(reader);

    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).resolves.toMatchObject({ householdExpenses: 0 });
    expect(await reader.getRow("expenses", "e_old")).toBeDefined();
    expect(await reader.getRow("carried_expense_balances", "carry_creator")).toMatchObject({ amountPoisha: "200" });
  });

  it("removes aged Personal rows and only their linked command outcomes", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("personal_expenses", [
      { $id: "p_old", ownerId: "u_creator", expenseDate: "2026-05-31", name: "Private lunch", amountPoisha: "1000", createdAt: "2026-05-31T12:00:00.000Z", updatedAt: "2026-05-31T12:00:00.000Z", revision: 1, deletedAt: null },
      { $id: "p_keep", ownerId: "u_creator", expenseDate: "2026-06-01", name: "Retained lunch", amountPoisha: "1200", createdAt: "2026-06-01T12:00:00.000Z", updatedAt: "2026-06-01T12:00:00.000Z", revision: 1, deletedAt: null },
    ]);
    const oldSalary = "ps_" + createHash("sha256").update("u_creator:2026-05").digest("hex").slice(0,32);
    reader.seed("personal_salaries", [{ $id: oldSalary, ownerId: "u_creator", month: "2026-05", amountPoisha: "50000", revision: 1, updatedAt: "2026-05-01T00:00:00.000Z" }]);
    reader.seed("command_outcomes", [
      { $id: "out_private", actorId: "u_creator", commandType: "create-personal-expense", commandId: "c_old", intentDigest: "sha256:x", resourceId: "p_old", completedAt: "2026-05-31T12:00:00.000Z" },
      { $id: "out_other", actorId: "u_creator", commandType: "create-expense", commandId: "c_shared", intentDigest: "sha256:y", resourceId: "e_shared", completedAt: "2026-05-31T12:00:00.000Z" },
    ]);
    const { tables } = instrumentedTables(reader);

    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).resolves.toMatchObject({ personalExpenses: 1 });

    expect(await reader.getRow("personal_expenses", "p_old")).toBeUndefined();
    expect(await reader.getRow("personal_expenses", "p_keep")).toBeDefined();
    expect(await reader.getRow("personal_salaries", oldSalary)).toBeUndefined();
    expect(await reader.getRow("command_outcomes", "out_private")).toBeUndefined();
    expect(await reader.getRow("command_outcomes", "out_other")).toBeDefined();
  });

  it("preserves a Personal expense moved into the retained window before its delete transaction", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    const expense = { $id: "p_moved", ownerId: "u_creator", expenseDate: "2026-05-31" };
    reader.seed("personal_expenses", [expense]);
    reader.seed("command_outcomes", [{ $id: "p_outcome", resourceId: expense.$id }]);
    const { tables } = instrumentedTables(reader);
    const source = tables as unknown as {
      getRow(input: { tableId: string; rowId: string; transactionId?: string }): Promise<unknown>;
    };
    const getRow = source.getRow.bind(source);
    vi.spyOn(source, "getRow").mockImplementation((input) => {
      if (input.tableId === "personal_expenses" && input.rowId === expense.$id && input.transactionId) {
        reader.seed("personal_expenses", [{ ...expense, expenseDate: "2026-06-01" }]);
      }
      return getRow(input);
    });
    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).resolves
      .toMatchObject({ personalExpenses: 0, expenseCleanupComplete: true });
    expect(await reader.getRow("personal_expenses", expense.$id)).toMatchObject({ expenseDate: "2026-06-01" });
    expect(await reader.getRow("command_outcomes", "p_outcome")).toBeDefined();
  });
  it("expires files and metadata strictly before the Dhaka cutoff", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("receipt_metadata", [
      receipt("r_old", "2026-05-31T17:59:59.999Z"),
      receipt("r_equal", "2026-05-31T18:00:00.000Z"),
    ]);
    reader.seed("coordination_guards", [
      guard("receipt-count:e_expense", 2),
      guard("receipt-uploader-bytes:u_creator", 200),
      guard("receipt-project-bytes", 200),
    ]);
    const storage = new MaintenanceStorage();
    storage.files.set("receipt_old", { $id: "receipt_old", $createdAt: "2026-05-31T17:59:59.999Z" });
    storage.files.set("receipt_equal", { $id: "receipt_equal", $createdAt: "2026-05-31T18:00:00.000Z" });
    const instrumented = instrumentedTables(reader);

    await expect(runMaintenance({ tables: instrumented.tables, storage, now: NOW })).resolves.toMatchObject({ status: "completed" });
    expect(await reader.getRow("receipt_metadata", "r_old")).toBeUndefined();
    expect(await reader.getRow("receipt_metadata", "r_equal")).toMatchObject({ contentState: "available" });
    expect(storage.files.has("receipt_old")).toBe(false);
    expect(storage.files.has("receipt_equal")).toBe(true);
    expect(Math.max(...instrumented.committedOperationCounts)).toBeLessThanOrEqual(25);
  });

  it("claims a stale reservation before deleting its deterministic upload file", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("receipt_reservations", [{
      $id: "q_saga", uploaderId: "u_creator", expenseId: "e_expense", bytes: 50,
      state: "reserved", expiresAt: "2026-08-27T10:00:00.000Z", createdAt: "2026-08-27T09:00:00.000Z",
    }]);
    const storage = new MaintenanceStorage();
    storage.files.set("receipt_saga", { $id: "receipt_saga", $createdAt: "2026-08-27T09:30:00.000Z" });
    storage.beforeDelete = async () => {
      expect(await reader.getRow("receipt_reservations", "q_saga")).toMatchObject({ state: "abandoned" });
    };
    const { tables } = instrumentedTables(reader);

    await runMaintenance({ tables, storage, now: NOW });
    expect(storage.files.has("receipt_saga")).toBe(false);
    expect(await reader.getRow("receipt_reservations", "q_saga")).toMatchObject({ state: "released" });
  });

  it("resumes an abandoned cleanup claim after a temporary Storage failure", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("receipt_reservations", [{
      $id: "q_retry", uploaderId: "u_creator", expenseId: "e_expense", bytes: 50,
      state: "reserved", expiresAt: "2026-08-27T10:00:00.000Z", createdAt: "2026-08-27T09:00:00.000Z",
    }]);
    const storage = new MaintenanceStorage();
    storage.files.set("receipt_retry", { $id: "receipt_retry", $createdAt: "2026-08-27T09:30:00.000Z" });
    storage.failNextDelete = true;
    const { tables } = instrumentedTables(reader);

    await expect(runMaintenance({ tables, storage, now: NOW })).rejects.toThrow("temporary Storage failure");
    expect(await reader.getRow("receipt_reservations", "q_retry")).toMatchObject({ state: "abandoned" });
    expect(storage.files.has("receipt_retry")).toBe(true);

    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({ status: "completed" });
    expect(await reader.getRow("receipt_reservations", "q_retry")).toMatchObject({ state: "released" });
    expect(storage.files.has("receipt_retry")).toBe(false);
  });

  it("recomputes quota after a concurrent upload advances the project revision", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    const first = receipt("r_first", NOW.toISOString());
    reader.seed("receipt_metadata", [first]);
    const project = "receipt-project-bytes";
    reader.seed("coordination_guards", [guard(project, 999)]);
    const list = reader.listRows.bind(reader);
    let injected = false;
    vi.spyOn(reader, "listRows").mockImplementation(async (table, queries = [], tx) => {
      const rows = await list(table, queries, tx);
      if (!injected && table === "receipt_metadata" && !tx && queries.some(q => q.includes("available")) &&
          queries.some(q => q.includes("limit") && q.includes("100"))) {
        injected = true;
        reader.seed(table, [first, receipt("r_second", NOW.toISOString())]);
        const guards = await list("coordination_guards");
        reader.seed("coordination_guards", guards.map(row => row.logicalKey === project ? { ...row, version: 2, counter: 200 } : row));
      }
      return rows;
    });
    const { tables } = instrumentedTables(reader);
    const storage = new MaintenanceStorage();
    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({ quota: { projectBytes: 200 } });
    expect(injected).toBe(true);
    expect(await reader.getRow("coordination_guards", guardRowId(project))).toMatchObject({ counter: 200 });
    expect(await reader.getRow("coordination_guards", guardRowId("receipt-count:e_expense"))).toMatchObject({ counter: 2 });
    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({ quota: { repaired: 0 } });
  });

  it("deletes only untracked Receipt files, leaves foreign resources alone, and repairs Receipt-only quota counters", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("receipt_metadata", [receipt("r_kept", "2026-08-20T00:00:00.000Z")]);
    reader.seed("coordination_guards", [
      guard("receipt-count:e_expense", 999),
      guard("receipt-uploader-bytes:u_creator", 999),
      guard("receipt-project-bytes", 999),
    ]);
    const storage = new MaintenanceStorage();
    storage.files.set("receipt_kept", { $id: "receipt_kept", $createdAt: "2026-08-20T00:00:00.000Z" });
    storage.files.set("foreign_old", { $id: "foreign_old", $createdAt: "2026-08-26T11:59:59.999Z" });
    storage.files.set("foreign_new", { $id: "foreign_new", $createdAt: "2026-08-26T12:00:00.001Z" });
    const { tables } = instrumentedTables(reader);

    await runMaintenance({ tables, storage, now: NOW });
    expect(storage.files.has("foreign_old")).toBe(true);
    expect(storage.files.has("foreign_new")).toBe(true);
    expect(await reader.getRow("coordination_guards", guardRowId("receipt-count:e_expense"))).toMatchObject({ counter: 1 });
    expect(await reader.getRow("coordination_guards", guardRowId("receipt-uploader-bytes:u_creator"))).toMatchObject({ counter: 100 });
    expect(await reader.getRow("coordination_guards", guardRowId("receipt-project-bytes"))).toMatchObject({ counter: 100 });
  });

  it("deletes only expired notifications, leaves financial history untouched, and is retry-safe", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("expenses", [{ $id: "e_keep", createdAt: "2025-01-01T00:00:00.000Z" }]);
    reader.seed("settlements", [{ $id: "s_keep", createdAt: "2025-01-01T00:00:00.000Z" }]);
    reader.seed("expense_comments", [{ $id: "c_keep", createdAt: "2026-06-01T00:00:00.000Z" }]);
    reader.seed("notifications", [
      notification("n_old", "2026-05-31T17:59:59.999Z"),
      notification("n_equal", "2026-05-31T18:00:00.000Z"),
      notification("n_new", "2026-08-27T11:59:59.999Z"),
    ]);
    const { tables } = instrumentedTables(reader);

    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).resolves.toMatchObject({ status: "completed", notifications: 1 });
    expect(await reader.getRow("notifications", "n_old")).toBeUndefined();
    expect(await reader.getRow("notifications", "n_equal")).toBeDefined();
    expect(await reader.getRow("notifications", "n_new")).toBeDefined();
    expect(await reader.getRow("expenses", "e_keep")).toBeDefined();
    expect(await reader.getRow("settlements", "s_keep")).toBeDefined();
    expect(await reader.getRow("expense_comments", "c_keep")).toBeDefined();

    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).resolves.toMatchObject({ status: "completed", notifications: 0 });
    expect(await reader.getRow("notifications", "n_old")).toBeUndefined();
  });

  it("cleans only unreferenced avatar resources after 24 hours without applying Receipt retention", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("profiles", [{
      $id: "u_owner", displayName: "Owner", avatarFileId: "avatar_kept", avatarUpdatedAt: "2026-08-20T00:00:00.000Z",
      version: 2, createdAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-08-20T00:00:00.000Z",
    }]);
    const storage = new MaintenanceStorage();
    storage.files.set("avatar_kept", { $id: "avatar_kept", $createdAt: "2026-05-01T00:00:00.000Z" });
    storage.files.set("avatar_orphan_old", { $id: "avatar_orphan_old", $createdAt: "2026-08-26T11:59:59.999Z" });
    storage.files.set("avatar_orphan_new", { $id: "avatar_orphan_new", $createdAt: "2026-08-26T12:00:00.001Z" });
    storage.files.set("receipt_untracked_old", { $id: "receipt_untracked_old", $createdAt: "2026-08-26T11:59:59.999Z" });
    const { tables } = instrumentedTables(reader);

    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({
      status: "completed", orphans: 1, avatarOrphans: 1,
    });
    expect(storage.files.has("avatar_kept")).toBe(true);
    expect(storage.files.has("avatar_orphan_old")).toBe(false);
    expect(storage.files.has("avatar_orphan_new")).toBe(true);
    expect(storage.files.has("receipt_untracked_old")).toBe(false);
  });

  it("fails closed instead of deleting an avatar referenced by Receipt metadata", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("receipt_metadata", [receipt("r_corrupt", "2026-05-01T00:00:00.000Z", { storageFileId: "avatar_private" })]);
    const storage = new MaintenanceStorage();
    storage.files.set("avatar_private", { $id: "avatar_private", $createdAt: "2026-05-01T00:00:00.000Z" });
    const { tables } = instrumentedTables(reader);

    await expect(runMaintenance({ tables, storage, now: NOW })).rejects.toThrow(/unsupported Storage identifier/);
    expect(storage.files.has("avatar_private")).toBe(true);
    expect(await reader.getRow("receipt_metadata", "r_corrupt")).toMatchObject({ contentState: "available" });
  });

  it("purges redated independent details and salary outcomes while preserving the parent and current salary", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    const old = "2026-05-31T17:59:59.999Z";
    const current = "2026-05-31T18:00:00.000Z";
    const salary = (month: string) => ({ $id: "ps_" + createHash("sha256").update("u_creator:" + month).digest("hex").slice(0,32), ownerId: "u_creator", month });
    reader.seed("personal_salaries", [salary("2026-05"), salary("2026-06")]);
    reader.seed("expenses", [{ $id: "e_expense", expenseDate: "2026-06-01" }]);
    reader.seed("expense_comments", [{ $id: "c_old", expenseId: "e_expense", createdAt: old }, { $id: "c_new", expenseId: "e_expense", createdAt: current }]);
    reader.seed("receipt_metadata", [receipt("r_old", old, { contentState: "user-deleted" })]);
    reader.seed("command_outcomes", [
      { $id: "salary", resourceId: salary("2026-05").$id, commandType: "save-personal-salary", actorId: "u_creator" },
      { $id: "reply", resourceId: "c_old", commandType: "create-expense-comment" },
    ]);
    const { tables } = instrumentedTables(reader);
    const storage = new MaintenanceStorage();
    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({ oldSalaries: 1, oldComments: 1, oldReceiptDetails: 1 });
    expect(reader.table("expenses")).toHaveLength(1);
    expect(reader.table("expense_comments")).toMatchObject([{ $id: "c_new" }]);
    expect(reader.table("personal_salaries")).toEqual([salary("2026-06")]);
    expect(reader.table("command_outcomes")).toHaveLength(0);
    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({ oldSalaries: 0, oldComments: 0, oldReceiptDetails: 0 });
  });

  it("requires an old, unreferenced receipt guard and preserves live retries", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    const old = "2026-05-01T00:00:00.000Z";
    const count = (id: string) => ({ ...guard("receipt-count:" + id, 0), createdAt: old });
    const cmd = (value: string) => ({ ...guard("receipt-command:c_" + value.repeat(34), 0), version: 0, ownerValue: "a".repeat(64), createdAt: old });
    reader.seed("coordination_guards", [count("gone"), count("live"), cmd("a"), cmd("b"), cmd("c"), cmd("d")]);
    reader.seed("expenses", [{ $id: "live", expenseDate: "2026-06-10" }]);
    reader.seed("command_outcomes", [{ $id: "c_" + "a".repeat(34) }]);
    reader.seed("receipt_reservations", [{ $id: "q_" + "b".repeat(28), state: "reserved", bytes: 1, expenseId: "live", expiresAt: "2026-09-01" }]);
    const storage = new MaintenanceStorage();
    const fileId = "f_" + "d".repeat(34);
    storage.files.set(fileId, { $id: fileId, $createdAt: old });
    const { tables } = instrumentedTables(reader);
    await expect(runMaintenance({ tables, storage, now: NOW })).resolves.toMatchObject({ obsoleteReceiptGuards: 2 });
    for (const row of [count("gone"), cmd("c")]) expect(await reader.getRow("coordination_guards", row.$id)).toBeUndefined();
    for (const row of [count("live"), cmd("a"), cmd("b"), cmd("d")]) expect(await reader.getRow("coordination_guards", row.$id)).toBeDefined();
  });

  it("skips overlapping executions while a live lease exists", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("coordination_guards", [{ ...guard("maintenance:lease", NOW.getTime() + 60_000), ownerValue: "other-run" }]);
    const { tables } = instrumentedTables(reader);
    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).resolves.toEqual({ status: "skipped-overlap" });
  });
});
