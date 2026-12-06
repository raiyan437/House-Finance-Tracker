import { z } from "zod";
import { calendarMonth, type CalendarMonth } from "@/application/analytics/calendar-month";
import { projectMyCard, type MyCardSummaryView } from "@/application/cards/card-page";
import { ApplicationError } from "@/application/errors/application-error";
import { assertExpenseDateWithinEntryWindow, expenseDateWindowAt, type ExpenseDateWindow } from "@/domain/dates/business-calendar";
import { expenseDate, type ExpenseDate } from "@/domain/dates/expense-date";
import { parseBdtToPoisha, positivePoisha, type Poisha, type PositivePoisha } from "@/domain/money/poisha";
import type { Card, Expense } from "@/domain/records/domain-records";
import { cardId, type CardId, type CommandId, type ExpenseId, type UserId } from "@/domain/shared/identifiers";
import type { IsoInstant } from "@/domain/shared/instant";

function validInput(parse: () => unknown): boolean {
  try {
    parse();
    return true;
  } catch {
    return false;
  }
}

const expenseName = z.string().trim().min(1, "Enter an expense name.").max(120, "Use 120 characters or fewer.");
const validDate = z.string().refine((date) => validInput(() => expenseDate(date)), "Enter a valid date.");

export const personalExpenseForm = z.strictObject({
  name: expenseName,
  date: validDate,
  amount: z.string().trim().refine(
    (amount) => validInput(() => positivePoisha(parseBdtToPoisha(amount))),
    "Enter an amount above zero with up to two decimal places.",
  ),
  selectedCardId: z.string().refine((id) => validInput(() => cardId(id)), "Choose a valid card.").nullable().optional(),
});

export const salaryForm = z.strictObject({
  amount: z.string().trim().refine(
    (amount) => amount === "" || validInput(() => parseBdtToPoisha(amount)),
    "Enter a non-negative amount with up to two decimal places.",
  ),
});

export type PersonalExpenseInput = z.infer<typeof personalExpenseForm>;
export type SalaryInput = z.infer<typeof salaryForm>;

export interface PersonalExpenseFields {
  readonly name: string;
  readonly date: ExpenseDate;
  readonly amount: PositivePoisha;
}

export type PersonalExpenseWrite = PersonalExpenseFields & Readonly<{ selectedCardId?: CardId | null }>;

export interface PersonalExpense extends PersonalExpenseFields {
  readonly id: string;
  readonly createdAt: IsoInstant;
  readonly revision: number;
  readonly card?: MyCardSummaryView;
}

export async function resolvePersonalExpenseCard(
  ownerId: UserId,
  selectedCardId: CardId | null | undefined,
  saved: MyCardSummaryView | undefined,
  readCard: (id: CardId) => Promise<Card | undefined>,
): Promise<MyCardSummaryView | undefined> {
  if (selectedCardId === undefined || selectedCardId === saved?.cardId) return saved;
  if (selectedCardId === null) return undefined;
  const card = await readCard(selectedCardId);
  if (!card || card.ownerId !== ownerId || card.archivedAt) {
    throw new ApplicationError("INVALID_INPUT", "This card is unavailable. Choose another card or No card.");
  }
  return projectMyCard(card);
}

export interface PersonalSalary {
  readonly amount: Poisha | null;
  readonly revision: number;
}

interface HouseholdExpenseShare {
  readonly expenseId: ExpenseId;
  readonly name: string;
  readonly date: ExpenseDate;
  readonly createdAt: IsoInstant;
  readonly share: Poisha | undefined;
  readonly paid: PositivePoisha | undefined;
}

type HouseholdExpenseSource = Pick<Expense, "expenseId" | "name" | "expenseDate" | "createdAt" | "amount" | "payerId" | "allocations" | "deletedAt">;

export interface PersonalMonthSource {
  readonly salary: PersonalSalary | undefined;
  readonly personalExpenses: readonly PersonalExpense[];
  readonly householdExpenses: readonly HouseholdExpenseSource[];
  readonly hasHousehold: boolean;
}

export interface PersonalMonthView {
  readonly salary: PersonalSalary | undefined;
  readonly personalExpenses: readonly PersonalExpense[];
  readonly householdExpenses: readonly HouseholdExpenseShare[];
  readonly hasHousehold: boolean;
  readonly personalTotal: bigint;
  readonly householdShareTotal: bigint;
  readonly paidUpfrontTotal: bigint;
  readonly remaining: bigint | undefined;
}

export interface PersonalLedgerRepository {
  readMonth(ownerId: UserId, month: CalendarMonth, latest: ExpenseDate): Promise<PersonalMonthSource>;
  expireExpenses?(ownerId: UserId, cutoff: ExpenseDate): Promise<void>;
  saveSalary(ownerId: UserId, month: CalendarMonth, amount: Poisha | null, revision: number, now: IsoInstant, commandId?: CommandId): Promise<void>;
  createExpense(ownerId: UserId, entry: PersonalExpenseWrite, now: IsoInstant, commandId?: CommandId): Promise<void>;
  updateExpense(ownerId: UserId, target: PersonalExpenseTarget, entry: PersonalExpenseWrite, now: IsoInstant, commandId?: CommandId): Promise<void>;
  removeExpense(ownerId: UserId, target: PersonalExpenseTarget, now: IsoInstant, commandId?: CommandId): Promise<void>;
}

export type PersonalExpenseTarget = Pick<PersonalExpense, "id" | "revision">;

export function projectPersonalMonth(ownerId: UserId, month: CalendarMonth, source: PersonalMonthSource): PersonalMonthView {
  const householdExpenses = source.householdExpenses.flatMap((expense) => {
    if (expense.deletedAt || !expense.expenseDate.startsWith(`${month}-`)) return [];
    const share = expense.allocations.find((allocation) => allocation.participantId === ownerId)?.share;
    const paid = expense.payerId === ownerId ? expense.amount : undefined;
    if (share === undefined && paid === undefined) return [];
    return [{ expenseId: expense.expenseId, name: expense.name, date: expense.expenseDate, createdAt: expense.createdAt, share, paid }];
  }).sort((left, right) => compareNewest(left, right) || left.expenseId.localeCompare(right.expenseId));
  const personalExpenses = source.personalExpenses
    .filter((expense) => expense.date.startsWith(`${month}-`))
    .sort((left, right) => compareNewest(left, right) || left.id.localeCompare(right.id));
  // Multiple individually valid records can sum beyond the poisha storage range.
  const personalTotal = personalExpenses.reduce((total, expense) => total + BigInt(expense.amount), BigInt(0));
  const householdShareTotal = householdExpenses.reduce((total, expense) => total + BigInt(expense.share ?? 0), BigInt(0));
  const paidUpfrontTotal = householdExpenses.reduce((total, expense) => total + BigInt(expense.paid ?? 0), BigInt(0));
  const salaryAmount = source.salary?.amount;
  const remaining = salaryAmount == null ? undefined
    : BigInt(salaryAmount) - personalTotal - householdShareTotal;

  return { salary: source.salary, personalExpenses, householdExpenses, hasHousehold: source.hasHousehold, personalTotal, householdShareTotal, paidUpfrontTotal, remaining };
}

function compareNewest(left: Pick<PersonalExpense, "date" | "createdAt">, right: Pick<PersonalExpense, "date" | "createdAt">): number {
  return right.date.localeCompare(left.date) || right.createdAt.localeCompare(left.createdAt);
}

export function personalMonthInWindow(month: CalendarMonth, window: ExpenseDateWindow): boolean {
  return month >= window.earliestAllowedDate.slice(0, 7) && month <= window.latestAllowedDate.slice(0, 7);
}

function assertPersonalMonth(month: CalendarMonth, window: ExpenseDateWindow) {
  if (!personalMonthInWindow(calendarMonth(month), window)) {
    throw new ApplicationError("INVALID_INPUT", "Personal is available for the current month and the previous two months.");
  }
}

export interface PersonalActions {
  getExpenseDateWindow(): ExpenseDateWindow;
  getMonth(month: CalendarMonth): Promise<PersonalMonthView>;
  saveSalary(month: CalendarMonth, input: SalaryInput, revision: number, commandId?: CommandId): Promise<void>;
  addExpense(input: PersonalExpenseInput, commandId?: CommandId): Promise<void>;
  editExpense(target: PersonalExpenseTarget, input: PersonalExpenseInput, commandId?: CommandId): Promise<void>;
  removeExpense(target: PersonalExpenseTarget, commandId?: CommandId): Promise<void>;
}

function expenseFields(input: PersonalExpenseInput): PersonalExpenseWrite {
  const values = personalExpenseForm.parse(input);
  return {
    name: values.name,
    date: expenseDate(values.date),
    amount: positivePoisha(parseBdtToPoisha(values.amount)),
    selectedCardId: values.selectedCardId == null ? values.selectedCardId : cardId(values.selectedCardId),
  };
}

export function personalActionsForOwner(repository: PersonalLedgerRepository, ownerId: UserId, now: () => IsoInstant): PersonalActions {
  return {
    getExpenseDateWindow: () => expenseDateWindowAt(now()),
    async getMonth(month) {
      const instant = now();
      const window = expenseDateWindowAt(instant);
      assertPersonalMonth(month, window);
      await repository.expireExpenses?.(ownerId, window.earliestAllowedDate);
      return projectPersonalMonth(ownerId, month, await repository.readMonth(ownerId, month, window.latestAllowedDate));
    },
    async saveSalary(month, input, revision, commandIdValue) {
      const { amount } = salaryForm.parse(input);
      const instant = now();
      assertPersonalMonth(month, expenseDateWindowAt(instant));
      await repository.saveSalary(ownerId, month, amount === "" ? null : parseBdtToPoisha(amount), revision, instant, commandIdValue);
    },
    async addExpense(input, commandIdValue) {
      const instant = now();
      const fields = expenseFields(input);
      assertExpenseDateWithinEntryWindow(fields.date, instant);
      await repository.createExpense(ownerId, fields, instant, commandIdValue);
    },
    async editExpense(target, input, commandIdValue) {
      const instant = now();
      const fields = expenseFields(input);
      assertExpenseDateWithinEntryWindow(fields.date, instant);
      await repository.updateExpense(ownerId, target, fields, instant, commandIdValue);
    },
    async removeExpense(target, commandIdValue) { await repository.removeExpense(ownerId, target, now(), commandIdValue); },
  };
}
