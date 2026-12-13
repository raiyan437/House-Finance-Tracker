import { daysInCalendarMonth, type CalendarMonth } from "@/application/analytics/calendar-month";
import type { IDBPObjectStore, StoreNames } from "idb";
import { ApplicationError } from "@/application/errors/application-error";
import { resolvePersonalExpenseCard, type PersonalExpenseWrite, type PersonalExpenseTarget, type PersonalLedgerRepository, type PersonalMonthSource } from "@/application/personal/personal-ledger";
import { expenseDateWindowAt } from "@/domain/dates/business-calendar";
import { expenseDate, type ExpenseDate } from "@/domain/dates/expense-date";
import { poisha, positivePoisha, type Poisha } from "@/domain/money/poisha";
import { DomainError } from "@/domain/shared/domain-error";
import type { CardId, UserId } from "@/domain/shared/identifiers";
import { isoInstant, type IsoInstant } from "@/domain/shared/instant";
import type { DatabaseSource } from "./database";
import { EXPENSE_RETENTION_CUTOFF_KEY } from "./expense-retention";
import { activeMembershipUserKey } from "./keys";
import { fromCardRecord, fromExpenseRecord, fromHouseholdRecord, fromMembershipRecord } from "./mappers";
import type { HouseFinanceDatabase } from "./records";

function dateRange(owner: string, month: CalendarMonth, latest: ExpenseDate): IDBKeyRange {
  const lastDay = `${month}-${daysInCalendarMonth(month)}`;
  return IDBKeyRange.bound([owner, `${month}-01`], [owner, lastDay < latest ? lastDay : latest]);
}

function assertOwner(ownerId: UserId, currentUserId: string | undefined) {
  if (ownerId !== currentUserId) {
    throw new ApplicationError("SESSION_UNAVAILABLE", "The active account changed. Reopen Personal and try again.");
  }
}

function assertRevision(currentRevision: number, expectedRevision: number) {
  if (currentRevision !== expectedRevision) {
    throw new ApplicationError("CONFLICT", "This entry changed. Reopen it and try again.");
  }
}

function retentionKey(ownerId: UserId): string {
  return `personal-expense-purge-cutoff:${ownerId}`;
}

function assertRetainedDate(date: ExpenseDate, cutoff: string) {
  if (date < cutoff) {
    throw new DomainError("EXPENSE_DATE_OUTSIDE_ALLOWED_WINDOW", "Choose a date in the current month or the previous two months.");
  }
}

export class IndexedDbPersonalLedger implements PersonalLedgerRepository {
  constructor(private readonly source: DatabaseSource) {}

  async readMonth(ownerId: UserId, month: CalendarMonth, latest: ExpenseDate): Promise<PersonalMonthSource> {
    const db = await this.source;
    const tx = db.transaction(["developmentSession", "personalSalaries", "personalExpenses", "memberships", "households", "expenses"], "readonly");
    assertOwner(ownerId, (await tx.objectStore("developmentSession").get("current"))?.currentUserId);
    const [salary, entries, membershipRecord] = await Promise.all([
      tx.objectStore("personalSalaries").get([ownerId, month]),
      tx.objectStore("personalExpenses").index("ownerDate").getAll(dateRange(ownerId, month, latest)),
      tx.objectStore("memberships").index("activeMembershipUserKey").get(activeMembershipUserKey(ownerId)),
    ]);
    const membership = membershipRecord && fromMembershipRecord(membershipRecord);
    const house = membership && await tx.objectStore("households").get(membership.householdId);
    const hasHousehold = Boolean(house && !fromHouseholdRecord(house).deletedAt);
    const expenses = hasHousehold && membership
      ? await tx.objectStore("expenses").index("householdDate").getAll(dateRange(membership.householdId, month, latest))
      : [];
    await tx.done;

    return {
      salary: salary && { amount: salary.amount === null ? null : poisha(salary.amount), revision: salary.revision },
      personalExpenses: entries.filter((entry) => !entry.deletedAt).map(({ id, name, date, amount, createdAt, revision, card }) => ({
        id, name, date: expenseDate(date), amount: positivePoisha(amount), createdAt: isoInstant(createdAt), revision, ...(card && { card }),
      })),
      householdExpenses: expenses.filter((expense) => !expense.deletedAt).map((expense) => fromExpenseRecord(expense)),
      hasHousehold,
    };
  }

  async expireExpenses(ownerId: UserId, cutoff: ExpenseDate) {
    const db = await this.source;
    const tx = db.transaction(["developmentSession", "personalExpenses", "personalSalaries", "appMeta"], "readwrite");
    const expire = async () => {
      assertOwner(ownerId, (await tx.objectStore("developmentSession").get("current"))?.currentUserId);
      const meta = tx.objectStore("appMeta");
      await tx.objectStore("personalSalaries").delete(IDBKeyRange.bound([ownerId], [ownerId, cutoff.slice(0, 7)], false, true));
      const key = retentionKey(ownerId);
      const checkpoint = await meta.get(key);
      if (checkpoint && checkpoint.value >= cutoff) return;

      const range = IDBKeyRange.bound(checkpoint ? [ownerId, checkpoint.value] : [ownerId], [ownerId, cutoff], false, true);
      const index = tx.objectStore("personalExpenses").index("ownerDate");
      for (let cursor = await index.openCursor(range); cursor; cursor = await cursor.continue()) {
        await cursor.delete();
      }
      await meta.put({ key, value: cutoff });
    };
    await Promise.all([expire(), tx.done]);
  }

  async saveSalary(ownerId: UserId, month: CalendarMonth, amount: Poisha | null, revision: number, now: IsoInstant) {
    const db = await this.source;
    const tx = db.transaction(["developmentSession", "personalSalaries"], "readwrite");
    assertOwner(ownerId, (await tx.objectStore("developmentSession").get("current"))?.currentUserId);
    const store = tx.objectStore("personalSalaries");
    const current = await store.get([ownerId, month]);
    assertRevision(current?.revision ?? 0, revision);
    if ((current?.amount ?? null) === amount) {
      await tx.done;
      return;
    }
    await Promise.all([store.put({ ownerId, month, amount, revision: revision + 1, updatedAt: now }), tx.done]);
  }

  async createExpense(ownerId: UserId, { selectedCardId, ...entry }: PersonalExpenseWrite, now: IsoInstant) {
    const id = crypto.randomUUID();
    const db = await this.source;
    const tx = db.transaction(["developmentSession", "personalExpenses", "appMeta", "cards"], "readwrite");
    assertOwner(ownerId, (await tx.objectStore("developmentSession").get("current"))?.currentUserId);
    const meta = tx.objectStore("appMeta");
    const [personalCutoff, globalCutoff] = await Promise.all([meta.get(retentionKey(ownerId)), meta.get(EXPENSE_RETENTION_CUTOFF_KEY)]);
    assertRetainedDate(entry.date, personalCutoff?.value ?? "");
    assertRetainedDate(entry.date, globalCutoff?.value ?? "");
    const card = await resolvePersonalExpenseCard(ownerId, selectedCardId, undefined, async (id) => {
      const raw = await tx.objectStore("cards").get(id);
      return raw?.ownerId === ownerId ? fromCardRecord(raw, id) : undefined;
    });
    await Promise.all([
      tx.objectStore("personalExpenses").add({ ...entry, card, id, ownerId, revision: 1, createdAt: now, updatedAt: now }),
      tx.done,
    ]);
  }

  async updateExpense(ownerId: UserId, target: PersonalExpenseTarget, entry: PersonalExpenseWrite, now: IsoInstant) {
    await this.changeExpense(ownerId, target, now, entry);
  }

  async removeExpense(ownerId: UserId, target: PersonalExpenseTarget, now: IsoInstant) {
    await this.changeExpense(ownerId, target, now, { deletedAt: now });
  }

  private async changeExpense(ownerId: UserId, target: PersonalExpenseTarget, now: IsoInstant, change: PersonalExpenseWrite | { deletedAt: IsoInstant }) {
    const db = await this.source;
    const tx = db.transaction(["developmentSession", "personalExpenses", "appMeta", "cards"], "readwrite");
    assertOwner(ownerId, (await tx.objectStore("developmentSession").get("current"))?.currentUserId);
    const store = tx.objectStore("personalExpenses");
    const entry = await store.get([ownerId, target.id]);
    const { earliestAllowedDate, latestAllowedDate } = expenseDateWindowAt(now);
    if (!entry || entry.deletedAt || entry.date < earliestAllowedDate || entry.date > latestAllowedDate) {
      throw new ApplicationError("NOT_FOUND", "This personal expense is unavailable.");
    }
    assertRevision(entry.revision, target.revision);
    let updated = entry;
    if ("date" in change) {
      const { selectedCardId, ...fields } = change;
      const meta = tx.objectStore("appMeta");
      const [personalCutoff, globalCutoff] = await Promise.all([meta.get(retentionKey(ownerId)), meta.get(EXPENSE_RETENTION_CUTOFF_KEY)]);
      assertRetainedDate(change.date, personalCutoff?.value ?? "");
      assertRetainedDate(change.date, globalCutoff?.value ?? "");
      const card = await resolvePersonalExpenseCard(ownerId, selectedCardId, entry.card, async (id) => {
        const raw = await tx.objectStore("cards").get(id);
        return raw?.ownerId === ownerId ? fromCardRecord(raw, id) : undefined;
      });
      updated = { ...entry, ...fields, card };
    } else {
      updated = { ...entry, deletedAt: change.deletedAt };
    }
    await Promise.all([store.put({ ...updated, revision: entry.revision + 1, updatedAt: now }), tx.done]);
  }
}

export async function hasPersonalExpenseCard<
  Stores extends ArrayLike<StoreNames<HouseFinanceDatabase>>,
  Mode extends "readonly" | "readwrite",
>(
  store: IDBPObjectStore<HouseFinanceDatabase, Stores, "personalExpenses", Mode>,
  ownerId: UserId,
  cardId: CardId,
): Promise<boolean> {
  const range = IDBKeyRange.bound([ownerId], [ownerId, "\uffff"]);
  return (await store.index("ownerDate").getAll(range)).some((entry) => entry.card?.cardId === cardId);
}
