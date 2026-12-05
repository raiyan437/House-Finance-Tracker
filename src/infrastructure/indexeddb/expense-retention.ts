import { ApplicationError } from "@/application/errors/application-error";
import { calculateHouseholdBalances, carryExpenseBalances } from "@/domain/balances/calculate-household-balances";
import type { ExpenseDate } from "@/domain/dates/expense-date";
import { toBalanceExpense } from "@/domain/records/domain-records";
import { householdId } from "@/domain/shared/identifiers";
import type { IDBPDatabase } from "idb";
import { abortSafely } from "./atomic-context";
import { fromCarriedExpenseBalances } from "./carried-expense-balances";
import { fromExpenseRecord, fromMembershipRecord, fromSettlementRecord } from "./mappers";
import type { HouseFinanceDatabase } from "./records";

export const EXPENSE_RETENTION_CUTOFF_KEY = "expense-retention-cutoff";

export async function purgeExpiredLocalExpenses(db: IDBPDatabase<HouseFinanceDatabase>, cutoff: ExpenseDate): Promise<void> {
  const tx = db.transaction([
    "appMeta", "expenses", "personalExpenses", "carriedExpenseBalances", "memberships", "settlements",
    "expenseComments", "expenseCardPrivateDetails", "receiptMetadata", "receiptBlobs", "auditEvents", "notifications", "commandOutcomes",
  ], "readwrite");
  try {
    const expiredRange = IDBKeyRange.upperBound(cutoff, true);
    const expenses = tx.objectStore("expenses");
    const personalExpenses = tx.objectStore("personalExpenses");
    const [expired, privateKeys] = await Promise.all([
      expenses.index("expenseDate").getAll(expiredRange),
      personalExpenses.index("date").getAllKeys(expiredRange),
    ]);
    const expenseIds = new Set(expired.map((row) => row.id));
    const affectedHouseholds = new Set(expired.map((row) => row.householdId));
    const carryStore = tx.objectStore("carriedExpenseBalances");
    for (const id of affectedHouseholds) {
      const house = householdId(id);
      const [previous, householdExpenses, membershipRows, settlementRows] = await Promise.all([
        carryStore.get(house),
        expenses.index("householdId").getAll(house),
        tx.objectStore("memberships").index("householdId").getAll(house),
        tx.objectStore("settlements").index("householdId").getAll(house),
      ]);
      const oldCarry = fromCarriedExpenseBalances(previous);
      const ledger = householdExpenses.map((row) => toBalanceExpense(fromExpenseRecord(row, row.id)));
      const members = membershipRows.map((row) => fromMembershipRecord(row, row.key));
      const settlements = settlementRows.map((row) => fromSettlementRecord(row, row.id));
      const before = calculateHouseholdBalances(house, members, ledger, settlements, oldCarry);
      const nextCarry = carryExpenseBalances(oldCarry, ledger.filter((expense) => expenseIds.has(expense.expenseId)));
      const remaining = ledger.filter((expense) => !expenseIds.has(expense.expenseId));
      const after = calculateHouseholdBalances(house, members, remaining, settlements, nextCarry);
      if (before.balances.some((balance, index) => balance.balance !== after.balances[index]?.balance)) {
        throw new ApplicationError("PERSISTENCE_FAILURE", "Expense retention would change a household balance.");
      }
      if (nextCarry.length > 0) {
        await carryStore.put({ householdId: house, balances: nextCarry.map(({ memberId, amount }) => ({ memberId, amount: amount.toString() })) });
      } else if (previous) {
        await carryStore.delete(house);
      }
    }

    if (expired.length > 0) {
      const receipts = tx.objectStore("receiptMetadata");
      const comments = tx.objectStore("expenseComments");
      const receiptIds = new Set<string>();
      const commentIds = new Set<string>();
      for (const { id } of expired) {
        const [attachedReceipts, attachedComments] = await Promise.all([
          receipts.index("expenseId").getAllKeys(id),
          comments.index("expenseCreatedAtId").getAllKeys(IDBKeyRange.bound([id], [id, []], false, true)),
        ]);
        for (const key of attachedReceipts) receiptIds.add(key);
        for (const key of attachedComments) commentIds.add(key);
        await tx.objectStore("expenseCardPrivateDetails").delete(id);
        await expenses.delete(id);
      }

      for (const id of receiptIds) {
        await tx.objectStore("receiptBlobs").delete(id);
        await receipts.delete(id);
      }
      for (const id of commentIds) await comments.delete(id);

      const audits = tx.objectStore("auditEvents");
      const notifications = tx.objectStore("notifications");
      const commands = tx.objectStore("commandOutcomes");
      for (const audit of await audits.getAll()) {
        if ((audit.aggregateType === "expense" && expenseIds.has(audit.aggregateId)) ||
            (audit.aggregateType === "receipt" && receiptIds.has(audit.aggregateId))) await audits.delete(audit.id);
      }
      for (const notice of await notifications.getAll()) {
        if (notice.entityType === "expense" && notice.entityId && expenseIds.has(notice.entityId)) await notifications.delete(notice.id);
      }
      for (const outcome of await commands.getAll()) {
        if ((outcome.commandType === "create-expense" && expenseIds.has(outcome.resourceId)) ||
            (outcome.commandType === "upload-receipt" && receiptIds.has(outcome.resourceId)) ||
            (outcome.commandType === "create-expense-comment" && commentIds.has(outcome.resourceId))) await commands.delete(outcome.key);
      }
    }
    for (const key of privateKeys) await personalExpenses.delete(key);

    const meta = tx.objectStore("appMeta");
    const checkpoint = await meta.get(EXPENSE_RETENTION_CUTOFF_KEY);
    if (!checkpoint || checkpoint.value < cutoff) await meta.put({ key: EXPENSE_RETENTION_CUTOFF_KEY, value: cutoff });
    await tx.done;
  } catch (error) {
    abortSafely(tx);
    throw error;
  }
}
