import "fake-indexeddb/auto";
import { Blob as NodeBlob } from "node:buffer";
import { expect, it } from "vitest";
import { calendarMonth } from "@/application/analytics/calendar-month";
import { HouseFinanceApplication } from "@/application/services/application-services";
import { financialContext } from "@/application/services/service-context";
import { expenseDate } from "@/domain/dates/expense-date";
import { expenseId, settlementId } from "@/domain/shared/identifiers";
import { isoInstant } from "@/domain/shared/instant";
import { IndexedDbAtomicApplicationPersistence } from "./atomic-persistence";
import { deleteLocalDatabase, openLocalDatabase } from "./database";
import { LocalCurrentSession } from "./development-session";
import { purgeExpiredLocalExpenses } from "./expense-retention";
import { toExpenseRecord, toSettlementRecord } from "./mappers";
import { IndexedDbRepositories } from "./repositories";
import { deterministicSeedData, SEEDED_USER_IDS, seedLocalDatabase } from "./seed";

it("permanently purges expired expense records and their details while preserving balances and settlement actions", async () => {
  const db = await openLocalDatabase(`expense-retention-${crypto.randomUUID()}`);
  const originalBlob = globalThis.Blob;
  try {
    globalThis.Blob = NodeBlob as unknown as typeof Blob;
    await seedLocalDatabase(db);
    const seed = deterministicSeedData();
    const house = seed.household.householdId;
    const now = isoInstant("2026-12-05T12:00:00.000Z");
    const cutoff = expenseDate("2026-10-01");
    const confirmed = { ...seed.settlement, settlementId: settlementId("confirmed-payment"), status: "confirmed" as const, resolvedAt: isoInstant("2026-08-14T00:00:00.000Z") };
    await db.put("settlements", toSettlementRecord(confirmed));
    const recent = toExpenseRecord({ ...seed.expenses[0], expenseId: expenseId("cutoff-expense"), expenseDate: cutoff });
    await db.put("expenses", recent);
    await db.put("expenseComments", { id: "older-comment", recordVersion: 1, householdId: house, expenseId: recent.id, authorUserId: SEEDED_USER_IDS.john, body: "Aged independently", createdAt: "2026-09-30T17:59:59.999Z" });
    const oldExpense = seed.expenses[0].expenseId;
    await db.put("expenseComments", { id: "old-comment", recordVersion: 1, householdId: house, expenseId: oldExpense, authorUserId: SEEDED_USER_IDS.john, body: "Expired details", createdAt: now });
    await db.put("notifications", { id: "old-expense-notice", recordVersion: 1, recipientUserId: SEEDED_USER_IDS.john, householdId: house, scope: "household", type: "expense-created", title: "Old expense", body: "Expired details", entityType: "expense", entityId: oldExpense, createdAt: now, readAt: null });
    await db.put("commandOutcomes", { key: "old-command", recordVersion: 1, actorId: SEEDED_USER_IDS.raiyan, commandType: "create-expense", commandId: "old-command", intentDigest: "old", resourceId: oldExpense, completedAt: now });
    await db.put("personalExpenses", { ownerId: SEEDED_USER_IDS.john, id: "expired-private", name: "Older private expense", date: "2026-09-30", amount: 10, revision: 2, createdAt: now, updatedAt: now, deletedAt: now });
    await db.put("personalExpenses", { ownerId: SEEDED_USER_IDS.john, id: "cutoff-private", name: "Current private expense", date: cutoff, amount: 10, revision: 1, createdAt: now, updatedAt: now });
    await db.put("personalSalaries", { ownerId: SEEDED_USER_IDS.john, month: "2026-09", amount: 1000, revision: 1, updatedAt: now });

    const repositories = new IndexedDbRepositories(db);
    const session = new LocalCurrentSession(db);
    const app = new HouseFinanceApplication({ repositories, session, atomic: new IndexedDbAtomicApplicationPersistence(db), values: { now: () => now, nextId: (kind) => `${kind}-${crypto.randomUUID()}`, nextHouseholdCodeCandidate: () => "000000001" } });
    const before = await financialContext(repositories, house);
    const beforePage = await app.settlements.getSettlementPage(house);
    // A delayed worker cannot expose an old comment or the confirmed payment.
    const retainedId = expenseId(recent.id);
    expect(await app.expenses.listExpenseComments(retainedId)).toEqual([]);
    expect((await app.expenses.getExpense(retainedId)).commentCount).toBe(0);
    expect(await app.settlements.listHouseholdSettlements(house)).toEqual([seed.settlement]);
    await db.put("expenseComments", { id: "boundary-comment", recordVersion: 1, householdId: house,
      expenseId: recent.id, authorUserId: SEEDED_USER_IDS.john, body: "At the cutoff", createdAt: "2026-09-30T18:00:00.000Z" });
    expect((await app.expenses.getExpense(retainedId)).commentCount).toBe(1);
    await purgeExpiredLocalExpenses(db, cutoff);
    await purgeExpiredLocalExpenses(db, cutoff);

    const after = await financialContext(repositories, house);
    expect(after.sheet).toEqual(before.sheet);
    expect(after.settlements).toEqual(before.settlements);
    expect(await app.settlements.getSettlementPage(house)).toEqual(beforePage);
    expect(await app.analytics.getMonthlyReport(house, calendarMonth("2026-08"), () => calendarMonth("2026-12"))).toMatchObject({ expenseCount: 0, totalSpending: 0 });
    expect(await app.analytics.getMonthlyReport(house, calendarMonth("2026-10"), () => calendarMonth("2026-12"))).toMatchObject({ expenseCount: 1, totalSpending: recent.amountPoisha });
    expect(await db.getAll("expenses")).toEqual([recent]);
    expect(await db.get("personalExpenses", [SEEDED_USER_IDS.john, "expired-private"])).toBeUndefined();
    expect(await db.get("personalExpenses", [SEEDED_USER_IDS.john, "cutoff-private"])).toBeDefined();
    expect(await db.get("personalSalaries", [SEEDED_USER_IDS.john, "2026-09"])).toBeUndefined();
    expect(beforePage.history).toHaveLength(0);
    expect(await app.expenses.listExpenseComments(retainedId)).toMatchObject([{ body: "At the cutoff" }]);
    expect(await db.count("expenseComments")).toBe(1);
    for (const store of ["receiptMetadata", "receiptBlobs", "expenseCardPrivateDetails", "notifications", "commandOutcomes"] as const) {
      expect(await db.count(store), store).toBe(0);
    }
    expect(await db.count("auditEvents")).toBe(1);
    expect(await db.count("cards")).toBe(2);
    expect(await db.count("carriedExpenseBalances")).toBe(1);
    await expect(app.expenses.getExpense(oldExpense)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(app.households.removeMember(SEEDED_USER_IDS.sarah)).rejects.toThrow();

    const recommendation = (await app.settlements.recommendations(house)).find((item) => item.senderId === SEEDED_USER_IDS.sarah)!;
    await session.switchIdentity(recommendation.senderId);
    const paymentId = await app.settlements.createSettlement(recommendation);
    await session.switchIdentity(recommendation.receiverId);
    await app.settlements.confirmSettlement(paymentId);
    expect(await repositories.settlements.getById(paymentId)).toMatchObject({ status: "confirmed" });
  } finally {
    globalThis.Blob = originalBlob;
    db.close();
    await deleteLocalDatabase(db.name);
  }
});

it("rolls back all retention work when a household expense cannot be accounted for", async () => {
  const db = await openLocalDatabase(`failed-retention-${crypto.randomUUID()}`);
  try {
    const expense = toExpenseRecord(deterministicSeedData().expenses[0]);
    await db.put("expenses", expense);
    await expect(purgeExpiredLocalExpenses(db, expenseDate("2026-10-01"))).rejects.toThrow();
    expect(await db.get("expenses", expense.id)).toEqual(expense);
    expect(await db.count("carriedExpenseBalances")).toBe(0);
    expect(await db.get("appMeta", "expense-retention-cutoff")).toBeUndefined();
  } finally {
    db.close();
    await deleteLocalDatabase(db.name);
  }
});
