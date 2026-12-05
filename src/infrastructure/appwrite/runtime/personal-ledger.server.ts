import "server-only";

import { createHash } from "node:crypto";
import { Query, type TablesDB } from "node-appwrite";
import { canonicalIntentDigest } from "@/application/idempotency/command-idempotency";
import { daysInCalendarMonth, type CalendarMonth } from "@/application/analytics/calendar-month";
import { ApplicationError } from "@/application/errors/application-error";
import type { ExpenseRepository, HouseholdRepository, MembershipRepository } from "@/application/repositories";
import type { PersonalExpenseFields, PersonalExpenseTarget, PersonalLedgerRepository, PersonalMonthSource } from "@/application/personal/personal-ledger";
import { expenseDateWindowAt } from "@/domain/dates/business-calendar";
import { expenseDate, type ExpenseDate } from "@/domain/dates/expense-date";
import { poishaFromBigInt, positivePoisha, type Poisha } from "@/domain/money/poisha";
import { DomainError } from "@/domain/shared/domain-error";
import type { CommandId, UserId } from "@/domain/shared/identifiers";
import { isoInstant, type IsoInstant } from "@/domain/shared/instant";
import { commandOutcomeRowId } from "../ids";
import { runCommandTransaction, type CommandTransaction } from "./tx-runner.server";

const SALARIES = "personal_salaries";
const PERSONAL_EXPENSES = "personal_expenses";
const COMMAND_OUTCOMES = "command_outcomes";
const MAX_PRIVATE_ROWS = 5_000;
const PAGE_SIZE = 100;

function salaryRowId(ownerId: UserId, month: CalendarMonth): string {
  return `ps_${createHash("sha256").update(`${ownerId}:${month}`).digest("hex").slice(0, 32)}`;
}

function personalExpenseRowId(ownerId: UserId, command: CommandId): string {
  return `pe_${createHash("sha256").update(`${ownerId}:${command}`).digest("hex").slice(0, 32)}`;
}

function parsePoisha(value: unknown, field: string): Poisha {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new ApplicationError("MALFORMED_PERSISTED_DATA", `Stored ${field} is invalid.`, { store: field });
  }
  const text = String(value);
  if (!/^-?\d+$/.test(text)) {
    throw new ApplicationError("MALFORMED_PERSISTED_DATA", `Stored ${field} is invalid.`, { store: field });
  }
  try {
    return poishaFromBigInt(BigInt(text));
  } catch {
    throw new ApplicationError("MALFORMED_PERSISTED_DATA", `Stored ${field} is outside the supported range.`, { store: field });
  }
}

function assertSameOwner(ownerId: UserId, requestedOwnerId: UserId) {
  if (ownerId !== requestedOwnerId) {
    throw new ApplicationError("SESSION_UNAVAILABLE", "The active account changed. Reopen Personal and try again.");
  }
}

function assertRevision(current: number, expected: number) {
  if (current !== expected) throw new ApplicationError("CONFLICT", "This entry changed. Reopen it and try again.");
}

function assertDateAllowed(date: ExpenseDate, now: IsoInstant) {
  const window = expenseDateWindowAt(now);
  if (date < window.earliestAllowedDate) {
    throw new DomainError("EXPENSE_DATE_OUTSIDE_ALLOWED_WINDOW", "Choose a date in the current month or the previous two months.");
  }
  if (date > window.latestAllowedDate) {
    throw new DomainError("EXPENSE_DATE_IN_FUTURE", "Expense Date cannot be after the current Asia/Dhaka business date.");
  }
}

function monthRange(month: CalendarMonth, latest: ExpenseDate) {
  const first = expenseDate(`${month}-01`);
  const last = expenseDate(`${month}-${daysInCalendarMonth(month)}`);
  return { first, last: last < latest ? last : latest };
}

export class AppwritePersonalLedger implements PersonalLedgerRepository {
  constructor(
    private readonly tables: TablesDB,
    private readonly actorId: UserId,
    private readonly memberships: MembershipRepository,
    private readonly households: HouseholdRepository,
    private readonly expenses: ExpenseRepository,
    private readonly now: () => IsoInstant,
  ) {}

  async readMonth(ownerId: UserId, month: CalendarMonth, latest: ExpenseDate): Promise<PersonalMonthSource> {
    assertSameOwner(ownerId, this.actorId);
    const rowId = salaryRowId(ownerId, month);
    const salaryRow = await this.getRow(SALARIES, rowId);
    if (salaryRow && (salaryRow.ownerId !== String(ownerId) || salaryRow.month !== month)) {
      throw new ApplicationError("MALFORMED_PERSISTED_DATA", "Stored Personal salary ownership is invalid.", { store: SALARIES });
    }
    const range = monthRange(month, latest);
    const personalRows = range.first <= range.last
      ? await this.listPrivateRows([Query.equal("ownerId", String(ownerId)), Query.greaterThanEqual("expenseDate", range.first), Query.lessThanEqual("expenseDate", range.last)])
      : [];

    const membership = await this.memberships.findActiveByUser(ownerId);
    const household = membership ? await this.households.getById(membership.householdId) : undefined;
    const hasHousehold = Boolean(membership && household);
    let householdExpenses: PersonalMonthSource["householdExpenses"] = [];
    if (membership && household && range.first <= range.last) {
      const rows = this.expenses.listHouseholdDateRange
        ? await this.expenses.listHouseholdDateRange(membership.householdId, range.first, range.last)
        : (await this.expenses.listHouseholdHistory(membership.householdId)).filter((expense) => expense.expenseDate >= range.first && expense.expenseDate <= range.last);
      householdExpenses = rows;
    }

    if (personalRows.some((row) => row.ownerId !== String(ownerId))) {
      throw new ApplicationError("MALFORMED_PERSISTED_DATA", "Stored Personal expense ownership is invalid.", { store: PERSONAL_EXPENSES });
    }

    const salary = salaryRow
      ? Object.freeze({ amount: salaryRow.amountPoisha === null ? null : parsePoisha(salaryRow.amountPoisha, "Personal salary"), revision: Number(salaryRow.revision) })
      : undefined;
    return Object.freeze({
      salary,
      personalExpenses: personalRows
        .filter((row) => !row.deletedAt)
        .map((row) => Object.freeze({
          id: String(row.$id),
          name: String(row.name),
          date: expenseDate(String(row.expenseDate)),
          amount: positivePoisha(parsePoisha(row.amountPoisha, "Personal expense")),
          createdAt: isoInstant(String(row.createdAt)),
          revision: Number(row.revision),
        })),
      householdExpenses,
      hasHousehold,
    });
  }

  async expireExpenses(ownerId: UserId, cutoff: ExpenseDate): Promise<void> {
    assertSameOwner(ownerId, this.actorId);
    let after: string | undefined;
    let processed = 0;
    for (;;) {
      const queries = [Query.equal("ownerId", String(ownerId)), Query.lessThan("expenseDate", cutoff), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)];
      const page = await this.tables.listRows({
        databaseId: "hft",
        tableId: PERSONAL_EXPENSES,
        queries: after ? [...queries, Query.cursorAfter(after)] : queries,
      });
      if (page.rows.length === 0) return;
      for (const candidate of page.rows) await this.expireOne(ownerId, String(candidate.$id), cutoff);
      processed += page.rows.length;
      if (processed > MAX_PRIVATE_ROWS) {
        throw new ApplicationError("PERSISTENCE_FAILURE", "Personal expense retention exceeded its safe batch limit.");
      }
      after = String(page.rows.at(-1)?.$id ?? "");
      if (page.rows.length < PAGE_SIZE) return;
    }
  }

  private async expireOne(ownerId: UserId, expenseId: string, cutoff: ExpenseDate): Promise<void> {
    let outcomeCursor: string | undefined;
    for (;;) {
      // Leave one write slot for the expense row when this is the final page.
      const queries = [Query.equal("resourceId", expenseId), Query.orderAsc("$id"), Query.limit(99)];
      const page = await this.tables.listRows({
        databaseId: "hft",
        tableId: COMMAND_OUTCOMES,
        queries: outcomeCursor ? [...queries, Query.cursorAfter(outcomeCursor)] : queries,
      });
      const finalOutcomePage = page.rows.length < 99;
      const stillExpired = await runCommandTransaction(this.tables, async ({ tx }) => {
        const current = await this.getRow(PERSONAL_EXPENSES, expenseId, tx.id);
        if (!current || current.ownerId !== String(ownerId) || String(current.expenseDate) >= cutoff) return false;
        for (const outcome of page.rows) {
          const locked = await this.getRow(COMMAND_OUTCOMES, String(outcome.$id), tx.id);
          if (!locked || String(locked.resourceId) !== expenseId) continue;
          tx.recordStagedOperation();
          await this.tables.deleteRow({ databaseId: "hft", tableId: COMMAND_OUTCOMES, rowId: String(outcome.$id), transactionId: tx.id });
        }
        if (finalOutcomePage) {
          tx.recordStagedOperation();
          await this.tables.deleteRow({ databaseId: "hft", tableId: PERSONAL_EXPENSES, rowId: expenseId, transactionId: tx.id });
        }
        return true;
      });
      if (!stillExpired || finalOutcomePage) return;
      outcomeCursor = String(page.rows.at(-1)?.$id ?? "");
    }
  }

  async saveSalary(ownerId: UserId, month: CalendarMonth, amount: Poisha | null, revision: number, now: IsoInstant, command?: CommandId): Promise<void> {
    assertSameOwner(ownerId, this.actorId);
    const currentMonth = now.slice(0, 7);
    const earliestMonth = expenseDateWindowAt(now).earliestAllowedDate.slice(0, 7);
    if (month < earliestMonth || month > currentMonth) {
      throw new ApplicationError("INVALID_INPUT", "Personal is available for the current month and the previous two months.");
    }
    const rowId = salaryRowId(ownerId, month);
    await this.runIdempotent("save-personal-salary", command, { month, amount: amount === null ? null : String(amount), revision }, rowId, async (tx) => {
      const current = await this.getRow(SALARIES, rowId, tx.id);
      if (current && current.ownerId !== String(ownerId)) {
        throw new ApplicationError("MALFORMED_PERSISTED_DATA", "Stored Personal salary ownership is invalid.", { store: SALARIES });
      }
      const currentRevision = current ? Number(current.revision) : 0;
      assertRevision(currentRevision, revision);
      if (current && (current.amountPoisha === null ? null : String(current.amountPoisha)) === (amount === null ? null : String(amount))) return;
      if (!current && amount === null) return;
      tx.recordStagedOperation();
      const data = { ownerId: String(ownerId), month, amountPoisha: amount === null ? null : String(amount), revision: currentRevision + 1, updatedAt: String(now) };
      if (current) await this.tables.updateRow({ databaseId: "hft", tableId: SALARIES, rowId, data, transactionId: tx.id });
      else await this.tables.createRow({ databaseId: "hft", tableId: SALARIES, rowId, data, transactionId: tx.id });
    }, now);
  }

  async createExpense(ownerId: UserId, entry: PersonalExpenseFields, now: IsoInstant, command?: CommandId): Promise<void> {
    assertSameOwner(ownerId, this.actorId);
    assertDateAllowed(entry.date, now);
    const id = command ? personalExpenseRowId(ownerId, command) : crypto.randomUUID();
    await this.runIdempotent("create-personal-expense", command, { name: entry.name, date: String(entry.date), amount: String(entry.amount) }, id, async (tx) => {
      tx.recordStagedOperation();
      await this.tables.createRow({
        databaseId: "hft",
        tableId: PERSONAL_EXPENSES,
        rowId: id,
        data: {
          ownerId: String(ownerId),
          expenseDate: String(entry.date),
          name: entry.name,
          amountPoisha: String(entry.amount),
          revision: 1,
          createdAt: String(now),
          updatedAt: String(now),
        },
        transactionId: tx.id,
      });
    }, now);
  }

  async updateExpense(ownerId: UserId, target: PersonalExpenseTarget, entry: PersonalExpenseFields, now: IsoInstant, command?: CommandId): Promise<void> {
    assertDateAllowed(entry.date, now);
    await this.changeExpense(ownerId, target, now, "edit-personal-expense", command, {
      id: target.id, revision: target.revision, name: entry.name, date: String(entry.date), amount: String(entry.amount),
    }, { expenseDate: String(entry.date), name: entry.name, amountPoisha: String(entry.amount) });
  }

  async removeExpense(ownerId: UserId, target: PersonalExpenseTarget, now: IsoInstant, command?: CommandId): Promise<void> {
    await this.changeExpense(ownerId, target, now, "remove-personal-expense", command, {
      id: target.id, revision: target.revision,
    }, { deletedAt: String(now) });
  }

  private async changeExpense(ownerId: UserId, target: PersonalExpenseTarget, now: IsoInstant, type: "edit-personal-expense" | "remove-personal-expense", command: CommandId | undefined, intent: Record<string, unknown>, change: Record<string, unknown>): Promise<void> {
    assertSameOwner(ownerId, this.actorId);
    await this.runIdempotent(type, command, intent, target.id, async (tx) => {
      const current = await this.getRow(PERSONAL_EXPENSES, target.id, tx.id);
      const window = expenseDateWindowAt(now);
      if (!current || current.ownerId !== String(ownerId) || current.deletedAt ||
          String(current.expenseDate) < window.earliestAllowedDate || String(current.expenseDate) > window.latestAllowedDate) {
        throw new ApplicationError("NOT_FOUND", "This personal expense is unavailable.");
      }
      assertRevision(Number(current.revision), target.revision);
      tx.recordStagedOperation();
      await this.tables.updateRow({
        databaseId: "hft",
        tableId: PERSONAL_EXPENSES,
        rowId: target.id,
        data: { ...change, revision: Number(current.revision) + 1, updatedAt: String(now) },
        transactionId: tx.id,
      });
    }, now);
  }

  private async runIdempotent(
    type: "save-personal-salary" | "create-personal-expense" | "edit-personal-expense" | "remove-personal-expense",
    command: CommandId | undefined,
    intent: Record<string, unknown>,
    resourceId: string,
    stage: (tx: CommandTransaction) => Promise<void>,
    now: IsoInstant,
  ): Promise<void> {
    if (!command) throw new ApplicationError("INVALID_INPUT", "A command ID is required for Personal changes.");
    const descriptor = {
      actorId: String(this.actorId),
      commandType: type,
      commandId: String(command),
      intentDigest: canonicalIntentDigest(intent),
    } as const;
    const rowId = commandOutcomeRowId(descriptor);
    const checkOutcome = async (transactionId?: string): Promise<boolean> => {
      const row = await this.getRow(COMMAND_OUTCOMES, rowId, transactionId);
      if (!row) return false;
      if (String(row.intentDigest) !== descriptor.intentDigest) {
        throw new ApplicationError("IDEMPOTENCY_KEY_REUSED", "This command ID was already used for different content.");
      }
      return true;
    };

    if (await checkOutcome()) return;
    try {
      await runCommandTransaction(this.tables, async ({ tx }) => {
        if (await checkOutcome(tx.id)) return;
        await stage(tx);
        tx.recordStagedOperation();
        await this.tables.createRow({
          databaseId: "hft",
          tableId: COMMAND_OUTCOMES,
          rowId,
          data: {
            ...descriptor,
            resourceId,
            completedAt: String(now),
          },
          transactionId: tx.id,
        });
      });
    } catch (error) {
      // A lost commit response or a concurrent identical submission is resolved
      // from the outcome written atomically with the Personal mutation.
      if (await checkOutcome()) return;
      throw error;
    }
  }

  private async getRow(tableId: string, rowId: string, transactionId?: string) {
    try {
      return await this.tables.getRow({ databaseId: "hft", tableId, rowId, ...(transactionId ? { transactionId } : {}) }) as Record<string, unknown>;
    } catch (error) {
      if (Number((error as { code?: unknown })?.code) === 404) return undefined;
      throw error;
    }
  }

  private async listPrivateRows(queries: string[]) {
    const rows: Record<string, unknown>[] = [];
    let cursor: string | undefined;
    do {
      const pageQueries = [...queries, Query.orderDesc("expenseDate"), Query.orderDesc("createdAt"), Query.orderDesc("$id"), Query.limit(PAGE_SIZE)];
      const page = await this.tables.listRows({
        databaseId: "hft",
        tableId: PERSONAL_EXPENSES,
        queries: cursor ? [...pageQueries, Query.cursorAfter(cursor)] : pageQueries,
      });
      rows.push(...page.rows as Record<string, unknown>[]);
      cursor = page.rows.length === PAGE_SIZE ? String(page.rows.at(-1)?.$id) : undefined;
      if (rows.length > MAX_PRIVATE_ROWS) {
        throw new ApplicationError("PERSISTENCE_FAILURE", "Personal expense history exceeded its safe page limit.");
      }
    } while (cursor);
    return rows;
  }
}
