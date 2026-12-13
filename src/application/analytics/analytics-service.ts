import { ApplicationError } from "@/application/errors/application-error";
import { readHouseholdExpenseLedger, type ApplicationRepositories, type CurrentSession } from "@/application/repositories";
import { calculateHouseholdBalances } from "@/domain/balances/calculate-household-balances";
import { generateSettlementRecommendations } from "@/domain/balances/settlement-recommendations";
import { toBalanceExpense } from "@/domain/records/domain-records";
import type { HouseholdId, UserId } from "@/domain/shared/identifiers";
import type { IsoInstant } from "@/domain/shared/instant";
import { expenseDateWindowAt, retainedInstantAt } from "@/domain/dates/business-calendar";
import { calendarMonth, localCalendarMonthFromInstant, type CalendarMonth } from "./calendar-month";
import {
  buildDashboardPageView,
  buildMonthlyReportPageView,
  type AnalyticsSourceSnapshot,
  type DashboardPageView,
  type MonthlyReportPageView,
} from "./analytics-page";

export class HouseholdAnalyticsApplicationService {
  constructor(
    private readonly repositories: ApplicationRepositories,
    private readonly session: CurrentSession,
    private readonly now: () => IsoInstant,
  ) {}

  private async source(householdId: HouseholdId): Promise<AnalyticsSourceSnapshot> {
    const actorId = await this.session.getCurrentUserId();
    const [household, membership, memberships, { expenses, balanceExpenses, carried }, settlements] = await Promise.all([
      this.repositories.households.getById(householdId),
      this.repositories.memberships.get(householdId, actorId),
      this.repositories.memberships.listByHousehold(householdId),
      readHouseholdExpenseLedger(this.repositories.expenses, householdId),
      this.repositories.settlements.listByHousehold(householdId),
    ]);
    if (!household || household.deletedAt || !membership || membership.status !== "active") {
      throw new ApplicationError("NOT_FOUND", "Active household membership not found.");
    }
    const identityIds = new Set<UserId>(memberships.map((item) => item.userId));
    for (const expense of expenses) {
      identityIds.add(expense.payerId);
      expense.allocations.forEach((allocation) => identityIds.add(allocation.participantId));
    }
    const profiles = await this.repositories.profiles.getByIds([...identityIds]);
    const sheet = calculateHouseholdBalances(
      householdId,
      memberships,
      balanceExpenses ?? expenses.map(toBalanceExpense),
      settlements,
      carried,
    );
    return Object.freeze({
      householdId,
      actorId,
      memberships,
      profiles,
      expenses,
      settlements,
      sheet,
      recommendations: generateSettlementRecommendations(sheet),
    });
  }

  async getDashboard(householdId: HouseholdId, selectedMonth: CalendarMonth, monthOfInstant = localCalendarMonthFromInstant): Promise<DashboardPageView> {
    const now = this.now();
    const window = expenseDateWindowAt(now);
    const earliest = calendarMonth(window.earliestAllowedDate.slice(0, 7));
    const latest = calendarMonth(window.latestAllowedDate.slice(0, 7));
    const current = monthOfInstant(now);
    const month = current < earliest || current > latest ? latest : current;
    const selected = selectedMonth < earliest || selectedMonth > latest ? month : selectedMonth;
    return buildDashboardPageView(await this.source(householdId), selected, month, earliest);
  }

  async getMonthlyReport(
    householdId: HouseholdId,
    selectedMonth: CalendarMonth,
    localMonthOfInstant: (instant: IsoInstant) => CalendarMonth,
  ): Promise<MonthlyReportPageView> {
    const now = this.now();
    const earliest = calendarMonth(expenseDateWindowAt(now).earliestAllowedDate.slice(0, 7));
    return buildMonthlyReportPageView(await this.source(householdId), selectedMonth, localMonthOfInstant, localMonthOfInstant(now), earliest, retainedInstantAt(now));
  }
}
