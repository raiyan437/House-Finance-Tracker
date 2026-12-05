import { describe, expect, it } from "vitest";
import type { TablesDB } from "node-appwrite";
import { createInMemoryTablesDB, InMemoryTablesReader } from "./reads/in-memory-tables-reader.helper";
import { guardRowId, membershipRowId } from "./ids";
import { retainedExpenseDateCutoff, runMaintenance } from "../../../functions/maintenance/src/main.js";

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
    if (!deleted) throw Object.assign(new Error("missing"), { code: 404 });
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
  it("uses the first day of the third retained Dhaka calendar month as the expense cutoff", () => {
    expect(retainedExpenseDateCutoff(new Date("2026-12-06T12:00:00.000Z"))).toBe("2026-10-01");
    expect(retainedExpenseDateCutoff(new Date("2027-01-02T12:00:00.000Z"))).toBe("2026-11-01");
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
    reader.seed("personal_salaries", [{ $id: "salary_old", ownerId: "u_creator", month: "2026-05", amountPoisha: "50000", revision: 1, updatedAt: "2026-05-01T00:00:00.000Z" }]);
    reader.seed("command_outcomes", [
      { $id: "out_private", actorId: "u_creator", commandType: "create-personal-expense", commandId: "c_old", intentDigest: "sha256:x", resourceId: "p_old", completedAt: "2026-05-31T12:00:00.000Z" },
      { $id: "out_other", actorId: "u_creator", commandType: "create-expense", commandId: "c_shared", intentDigest: "sha256:y", resourceId: "e_shared", completedAt: "2026-05-31T12:00:00.000Z" },
    ]);
    const { tables } = instrumentedTables(reader);

    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).resolves.toMatchObject({ personalExpenses: 1 });

    expect(await reader.getRow("personal_expenses", "p_old")).toBeUndefined();
    expect(await reader.getRow("personal_expenses", "p_keep")).toBeDefined();
    expect(await reader.getRow("personal_salaries", "salary_old")).toBeDefined();
    expect(await reader.getRow("command_outcomes", "out_private")).toBeUndefined();
    expect(await reader.getRow("command_outcomes", "out_other")).toBeDefined();
  });
  it("expires only content strictly before the Dhaka cutoff and never fabricates an actor", async () => {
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
    expect(await reader.getRow("receipt_metadata", "r_old")).toMatchObject({ contentState: "retention-expired", contentRemovedAt: NOW.toISOString(), contentRemovedByUserId: null });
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
    reader.seed("expense_comments", [{ $id: "c_keep", createdAt: "2025-01-01T00:00:00.000Z" }]);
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

    await expect(runMaintenance({ tables, storage, now: NOW })).rejects.toThrow(/non-Receipt Storage resource/);
    expect(storage.files.has("avatar_private")).toBe(true);
    expect(await reader.getRow("receipt_metadata", "r_corrupt")).toMatchObject({ contentState: "available" });
  });

  it("skips overlapping executions while a live lease exists", async () => {
    const reader = new InMemoryTablesReader();
    seedBase(reader);
    reader.seed("coordination_guards", [{ ...guard("maintenance:lease", NOW.getTime() + 60_000), ownerValue: "other-run" }]);
    const { tables } = instrumentedTables(reader);
    await expect(runMaintenance({ tables, storage: new MaintenanceStorage(), now: NOW })).resolves.toEqual({ status: "skipped-overlap" });
  });
});
