import { beforeEach, describe, expect, it } from "vitest";
import type { TablesDB } from "node-appwrite";
import { commandId, userId } from "@/domain/shared/identifiers";
import { calendarMonth } from "@/application/analytics/calendar-month";
import { expenseDate } from "@/domain/dates/expense-date";
import { positivePoisha } from "@/domain/money/poisha";
import { isoInstant } from "@/domain/shared/instant";
import { createInMemoryTablesDB, InMemoryTablesReader } from "../reads/in-memory-tables-reader.helper";
import { AppwritePersonalLedger } from "./personal-ledger.server";

const OWNER = userId("u_personal_owner");
const NOW = isoInstant("2026-12-06T06:00:00.000Z");

let reader: InMemoryTablesReader;
let tables: TablesDB;

function ledger(): AppwritePersonalLedger {
  return new AppwritePersonalLedger(tables, OWNER, {} as never, {} as never, {} as never, () => NOW);
}

beforeEach(() => {
  reader = new InMemoryTablesReader();
  tables = createInMemoryTablesDB(reader).tablesDB as unknown as TablesDB;
  reader.seed("personal_salaries", []);
  reader.seed("personal_expenses", []);
  reader.seed("command_outcomes", []);
});

describe("Appwrite Personal ledger", () => {
  it("replays an identical private expense create and rejects a reused key with changed intent", async () => {
    const service = ledger();
    const command = commandId("personal-create-one");
    const entry = { name: "Lunch", date: expenseDate("2026-12-05"), amount: positivePoisha(1250) };

    await service.createExpense(OWNER, entry, NOW, command);
    await service.createExpense(OWNER, entry, NOW, command);

    expect(reader.table("personal_expenses")).toHaveLength(1);
    expect(reader.table("command_outcomes")).toHaveLength(1);
    await expect(service.createExpense(OWNER, { ...entry, amount: positivePoisha(1300) }, NOW, command))
      .rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
    expect(reader.table("personal_expenses")).toHaveLength(1);
  });

  it("records an outcome when a salary save is a no-op so a retry does not fail revision checks", async () => {
    const service = ledger();
    const command = commandId("personal-salary-no-op");
    const month = calendarMonth("2026-12");
    await service.saveSalary(OWNER, month, null, 0, NOW, command);
    await service.saveSalary(OWNER, month, null, 0, NOW, command);

    expect(reader.table("personal_salaries")).toHaveLength(0);
    expect(reader.table("command_outcomes")).toHaveLength(1);
    expect(reader.table("command_outcomes")[0]).toMatchObject({
      actorId: OWNER,
      commandType: "save-personal-salary",
      resourceId: expect.stringMatching(/^ps_/),
    });
  });

  it("rechecks each retention candidate inside its transaction before deleting it", async () => {
    const expired = {
      $id: "private-old",
      ownerId: String(OWNER),
      expenseDate: "2026-08-31",
      name: "Old lunch",
      amountPoisha: "1000",
      createdAt: "2026-08-31T12:00:00.000Z",
      updatedAt: "2026-08-31T12:00:00.000Z",
      revision: 1,
      deletedAt: null,
    };
    reader.seed("personal_expenses", [expired]);
    reader.seed("command_outcomes", [{
      $id: "outcome-old", actorId: String(OWNER), commandType: "create-personal-expense",
      commandId: "personal-create-old", intentDigest: "sha256:old", resourceId: expired.$id, completedAt: expired.createdAt,
    }]);
    const mutableTables = tables as unknown as {
      getRow: (input: { databaseId: string; tableId: string; rowId: string; transactionId?: string }) => Promise<unknown>;
    };
    const originalGetRow = mutableTables.getRow.bind(tables);
    let updatedBetweenPageAndTransaction = false;
    mutableTables.getRow = async (input) => {
      if (input.tableId === "personal_expenses" && input.rowId === expired.$id && input.transactionId && !updatedBetweenPageAndTransaction) {
        updatedBetweenPageAndTransaction = true;
        Object.assign(reader.table("personal_expenses")[0]!, { expenseDate: "2026-12-01" });
      }
      return originalGetRow(input) as Promise<never>;
    };

    await ledger().expireExpenses(OWNER, expenseDate("2026-10-01"));

    expect(updatedBetweenPageAndTransaction).toBe(true);
    expect(reader.table("personal_expenses")).toHaveLength(1);
    expect(reader.table("personal_expenses")[0]?.expenseDate).toBe("2026-12-01");
    expect(await reader.getRow("command_outcomes", "outcome-old")).toBeDefined();
  });

  it("removes idempotency outcomes with an expired private expense", async () => {
    reader.seed("personal_expenses", [{
      $id: "private-expired", ownerId: String(OWNER), expenseDate: "2026-09-30", name: "Old lunch",
      amountPoisha: "1000", revision: 1, createdAt: "2026-09-30T12:00:00.000Z",
      updatedAt: "2026-09-30T12:00:00.000Z", deletedAt: null,
    }]);
    reader.seed("command_outcomes", [{
      $id: "outcome-expired", actorId: String(OWNER), commandType: "create-personal-expense",
      commandId: "personal-create-expired", intentDigest: "sha256:old", resourceId: "private-expired", completedAt: "2026-09-30T12:00:00.000Z",
    }]);

    await ledger().expireExpenses(OWNER, expenseDate("2026-10-01"));

    expect(await reader.getRow("personal_expenses", "private-expired")).toBeUndefined();
    expect(await reader.getRow("command_outcomes", "outcome-expired")).toBeUndefined();
  });
});
