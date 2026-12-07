import "fake-indexeddb/auto";
import { openDB } from "idb";
import { afterEach, describe, expect, it } from "vitest";
import { calendarMonth } from "@/application/analytics/calendar-month";
import { personalActionsForOwner } from "@/application/personal/personal-ledger";
import { expenseDate } from "@/domain/dates/expense-date";
import { allocateManualExpense } from "@/domain/expenses/manual-expense";
import { positivePoisha } from "@/domain/money/poisha";
import { expenseId } from "@/domain/shared/identifiers";
import { isoInstant } from "@/domain/shared/instant";
import { deleteLocalDatabase, openLocalDatabase } from "./database";
import { LocalCurrentSession } from "./development-session";
import { toExpenseRecord, toHouseholdRecord, toMembershipRecord } from "./mappers";
import { IndexedDbPersonalLedger } from "./personal-ledger";
import { IndexedDbAtomicApplicationPersistence } from "./atomic-persistence";
import { IndexedDbCardRepository } from "./repositories";
import { deterministicSeedData, initializeLocalDatabase, SEEDED_USER_IDS } from "./seed";

const month = calendarMonth("2026-08");
const nextMonth = calendarMonth("2026-09");
const instant = isoInstant("2026-09-13T12:00:00.000Z");
const { raiyan, john, sarah } = SEEDED_USER_IDS;
const databases: Awaited<ReturnType<typeof openLocalDatabase>>[] = [];

afterEach(async () => {
  for (const db of databases.splice(0)) {
    db.close();
    await deleteLocalDatabase(db.name);
  }
});

async function setup(name = `personal-${crypto.randomUUID()}`) {
  const db = await openLocalDatabase(name);
  databases.push(db);
  await initializeLocalDatabase(db);
  const repo = new IndexedDbPersonalLedger(db);
  return {
    db,
    session: new LocalCurrentSession(db),
    owner: personalActionsForOwner(repo, raiyan, () => instant),
    member: personalActionsForOwner(repo, john, () => instant),
  };
}

describe("local Personal ledger", () => {
  it("retains the private Card label on edits and archives a Card referenced by Personal", async () => {
    const { db, owner, member, session } = await setup();
    const cards = new IndexedDbCardRepository(db);
    const atomic = new IndexedDbAtomicApplicationPersistence(db);
    const [own, foreign] = deterministicSeedData().cards;
    await cards.create(own);
    await cards.create(foreign);
    const input = { name: "Private transit", date: "2026-09-13", amount: "12.34" };
    await expect(owner.addExpense({ ...input, selectedCardId: foreign.cardId })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await owner.addExpense({ ...input, selectedCardId: own.cardId });
    const [expense] = (await owner.getMonth(nextMonth)).personalExpenses;
    expect(expense.card).toMatchObject({ name: "Daily Debit", cardId: own.cardId });
    await cards.updateDetails({ ...own, name: "Renamed", updatedAt: instant });
    await expect(cards.getOwnedRemovalAction(own.cardId, raiyan)).resolves.toBe("archive");
    await expect(atomic.removeCard({ cardId: own.cardId, ownerId: raiyan, expectedAction: "delete", occurredAt: instant })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(atomic.removeCard({ cardId: own.cardId, ownerId: raiyan, expectedAction: "archive", occurredAt: instant })).resolves.toBe("archived");
    await expect(owner.addExpense({ ...input, selectedCardId: own.cardId })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await owner.editExpense(expense, { ...input, name: "Train", selectedCardId: own.cardId });
    const [revised] = (await owner.getMonth(nextMonth)).personalExpenses;
    expect(revised.card?.name).toBe("Daily Debit");
    await session.switchIdentity(john);
    await expect(member.getMonth(nextMonth)).resolves.toMatchObject({ personalExpenses: [] });
    await session.switchIdentity(raiyan);
    await owner.editExpense(revised, { ...input, selectedCardId: null });
    expect((await owner.getMonth(nextMonth)).personalExpenses[0]?.card).toBeUndefined();
    expect(await db.count("expenses")).toBe(0);
  });

  it("keeps salary and dated expenses owner-private through edit, month move, and soft removal", async () => {
    const { db, owner, member, session } = await setup();
    await owner.saveSalary(month, { amount: "100.01" }, 0);
    await owner.addExpense({ name: "  Bus fare ", date: "2026-08-31", amount: "12.34" });
    const initial = await owner.getMonth(month);
    expect(initial).toMatchObject({ remaining: BigInt(8767), personalTotal: BigInt(1234), hasHousehold: false });
    const [entry] = initial.personalExpenses;
    expect(entry).toMatchObject({ name: "Bus fare", amount: 1234, revision: 1 });

    await session.switchIdentity(john);
    await expect(owner.getMonth(month)).rejects.toMatchObject({ code: "SESSION_UNAVAILABLE" });
    await expect(owner.saveSalary(month, { amount: "1" }, 1)).rejects.toMatchObject({ code: "SESSION_UNAVAILABLE" });
    await expect(member.getMonth(month)).resolves.toMatchObject({ salary: undefined, personalExpenses: [] });
    await expect(member.removeExpense(entry)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(member.editExpense(entry, { name: "Other", date: "2026-08-03", amount: "1" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await session.switchIdentity(raiyan);

    await owner.editExpense(entry, { name: "Train fare", date: "2026-09-01", amount: "22.10" });
    await expect(owner.removeExpense(entry)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(owner.getMonth(month)).resolves.toMatchObject({ remaining: BigInt(10001), personalExpenses: [] });
    const moved = await owner.getMonth(nextMonth);
    expect(moved).toMatchObject({ salary: undefined, remaining: undefined, personalTotal: BigInt(2210) });
    await owner.removeExpense(moved.personalExpenses[0]);
    await expect(owner.getMonth(nextMonth)).resolves.toMatchObject({ personalExpenses: [] });
    expect(await db.get("personalExpenses", [raiyan, entry.id])).toMatchObject({ deletedAt: instant, revision: 3 });
    expect(await db.count("expenses")).toBe(0);
    expect(await db.count("settlements")).toBe(0);
    expect(await db.count("receiptMetadata")).toBe(0);
    expect(await db.count("notifications")).toBe(0);
  });

  it("uses the recorded Multiple Expense share once and honors active membership", async () => {
    const { db, owner, member, session } = await setup();
    const seed = deterministicSeedData();
    const manualSource = {
      sharedParticipantIds: [raiyan, john, sarah],
      items: [
        { name: "Shared items", amount: positivePoisha(9000), assigneeId: null },
        { name: "Assigned addition", amount: positivePoisha(2000), assigneeId: raiyan },
      ],
    };
    const { amount, allocations } = allocateManualExpense(manualSource);
    const manual = toExpenseRecord({ ...seed.expenses[0], expenseId: expenseId("mixed"), name: "Mixed purchase", manualSource, amount, allocations, splitMethod: "amount" });
    const paidOnly = toExpenseRecord({ ...seed.expenses[1], expenseId: expenseId("paid-only"), creatorId: raiyan, payerId: raiyan, name: "Paid for housemates" });
    const deleted = toExpenseRecord({ ...seed.expenses[0], expenseId: expenseId("deleted"), deletedAt: instant, deletedByUserId: raiyan });

    await db.put("households", toHouseholdRecord(seed.household));
    for (const membership of seed.memberships) await db.put("memberships", toMembershipRecord(membership));
    for (const expense of [manual, paidOnly, deleted, toExpenseRecord({ ...seed.expenses[0], expenseId: expenseId("other-month"), expenseDate: expenseDate("2026-09-01") })]) {
      await db.put("expenses", expense);
    }

    await owner.saveSalary(month, { amount: "0" }, 0);
    await owner.addExpense({ name: "Book", date: "2026-08-13", amount: "10" });
    await expect(owner.getMonth(month)).resolves.toMatchObject({
      hasHousehold: true, householdShareTotal: BigInt(5000), paidUpfrontTotal: BigInt(26000), remaining: BigInt(-6000),
      householdExpenses: [{ expenseId: "paid-only", share: undefined, paid: 15000 }, { expenseId: "mixed", share: 5000, paid: 11000 }],
    });
    await session.switchIdentity(john);
    await expect(member.getMonth(month)).resolves.toMatchObject({ householdShareTotal: BigInt(10500), paidUpfrontTotal: BigInt(0), personalExpenses: [] });
    await session.switchIdentity(raiyan);
    await db.delete("memberships", toMembershipRecord(seed.memberships[0]).key);
    await expect(owner.getMonth(month)).resolves.toMatchObject({ householdExpenses: [], hasHousehold: false, remaining: BigInt(-1000) });
  });

  it("upgrades an existing v7 expense and handles exact totals above the single-entry range", async () => {
    const name = `personal-v7-${crypto.randomUUID()}`;
    const old = await openDB(name, 7, { upgrade(db) { db.createObjectStore("expenses", { keyPath: "id" }); } });
    const expense = toExpenseRecord(deterministicSeedData().expenses[0]);
    await old.put("expenses", expense);
    old.close();
    const upgraded = await openLocalDatabase(name);
    databases.push(upgraded);
    expect(upgraded.version).toBe(9);
    expect(await upgraded.getFromIndex("expenses", "householdDate", [expense.householdId, expense.expenseDate])).toEqual(expense);
    expect(await upgraded.count("personalSalaries")).toBe(0);
    expect(await upgraded.count("personalExpenses")).toBe(0);

    const { owner } = await setup();
    const large = { name: "Large entry", date: "2026-08-01", amount: "90071992547409.91" };
    await owner.addExpense(large);
    await owner.addExpense(large);
    await owner.saveSalary(month, { amount: "0" }, 0);
    await expect(owner.getMonth(month)).resolves.toMatchObject({ remaining: BigInt("-18014398509481982") });
    await owner.saveSalary(month, { amount: "" }, 1);
    await expect(owner.saveSalary(month, { amount: "1" }, 1)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(owner.getMonth(month)).resolves.toMatchObject({ salary: { amount: null }, remaining: undefined });
    await expect(owner.addExpense({ ...large, amount: "3.123" })).rejects.toThrow();
    await expect(owner.addExpense({ ...large, date: "2026-02-29" })).rejects.toThrow();
  });

  it("applies the Dhaka date window and expires only the owner's private expenses on rollover", async () => {
    const { db } = await setup();
    const october = calendarMonth("2026-10");
    const november = calendarMonth("2026-11");
    const december = calendarMonth("2026-12");
    const january = calendarMonth("2027-01");
    let now = isoInstant("2026-12-05T10:00:00.000Z");
    const owner = personalActionsForOwner(new IndexedDbPersonalLedger(db), raiyan, () => now);
    const entry = { name: "Boundary entry", amount: "1.25" };
    const householdExpense = toExpenseRecord(deterministicSeedData().expenses[0]);
    await db.put("expenses", householdExpense);

    await expect(owner.getMonth(calendarMonth("2026-09"))).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(owner.getMonth(january)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(owner.addExpense({ ...entry, date: "2026-09-30" })).rejects.toMatchObject({ code: "EXPENSE_DATE_OUTSIDE_ALLOWED_WINDOW" });
    await expect(owner.addExpense({ ...entry, date: "2026-12-06" })).rejects.toMatchObject({ code: "EXPENSE_DATE_IN_FUTURE" });
    await expect(owner.addExpense({ ...entry, date: "2027-01-01" })).rejects.toMatchObject({ code: "EXPENSE_DATE_IN_FUTURE" });
    await owner.addExpense({ ...entry, date: "2026-10-01" });
    await owner.addExpense({ ...entry, date: "2026-11-01" });
    await owner.addExpense({ ...entry, date: "2026-12-05" });
    await owner.saveSalary(october, { amount: "200" }, 0);
    const legacyFuture = { ownerId: raiyan, id: "previously-valid-draft", name: "Legacy future", date: "2026-12-06", amount: 500, revision: 1, createdAt: now, updatedAt: now };
    await db.put("personalExpenses", legacyFuture);
    await db.put("personalExpenses", { ...legacyFuture, ownerId: john, id: "john-october", date: "2026-10-01" });
    await expect(owner.getMonth(december)).resolves.toMatchObject({ personalTotal: BigInt(125), personalExpenses: [{ date: "2026-12-05" }] });

    now = isoInstant("2026-12-31T17:59:59.999Z");
    const [octoberExpense] = (await owner.getMonth(october)).personalExpenses;
    await expect(owner.editExpense(octoberExpense, { ...entry, date: "2027-01-01" })).rejects.toMatchObject({ code: "EXPENSE_DATE_IN_FUTURE" });
    expect(await db.get("personalExpenses", [raiyan, octoberExpense.id])).not.toHaveProperty("deletedAt");

    now = isoInstant("2026-12-31T18:00:00.000Z");
    await expect(owner.getMonth(october)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(owner.editExpense(octoberExpense, { ...entry, date: "2027-01-01" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(owner.getMonth(november)).resolves.toMatchObject({ personalExpenses: [{ date: "2026-11-01" }] });
    expect(await db.get("personalExpenses", [raiyan, octoberExpense.id])).toBeUndefined();
    expect(await db.get("personalExpenses", [john, "john-october"])).not.toHaveProperty("deletedAt");
    expect(await db.get("personalSalaries", [raiyan, october])).toMatchObject({ amount: 20000 });
    expect(await db.get("expenses", householdExpense.id)).toEqual(householdExpense);
    await owner.getMonth(january);
    expect(await db.get("personalExpenses", [raiyan, octoberExpense.id])).toBeUndefined();
  });
});
