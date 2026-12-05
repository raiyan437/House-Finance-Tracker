"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Banknote, ChevronLeft, ChevronRight, CreditCard, MessageCircle, Plus } from "lucide-react";

import { calendarMonth, previousCalendarMonth, tryCalendarMonth } from "@/application/analytics/calendar-month";
import { applyExpenseListQuery, defaultExpenseListQuery, EXPENSES_PER_PAGE, type ExpenseListQuery, type ExpenseListRow } from "@/application/expenses/expense-query";
import type { ExpenseMemberView, ExpenseView } from "@/application/services/application-services";
import { Button } from "@/components/ui/button";
import { businessDateAt, expenseDateWindowForBusinessDate } from "@/domain/dates/business-calendar";
import { isoInstant } from "@/domain/shared/instant";
import { MemberAvatar } from "@/presentation/components/member-avatar";
import { ErrorState, LoadingState } from "@/presentation/components/async-state";
import { Surface } from "@/presentation/components/surface";
import { formatBdt } from "@/presentation/finance/format-bdt";
import { useApplicationRuntime } from "@/presentation/runtime/application-runtime-context";
import { PageContainer } from "@/presentation/shell/page-container";
import { PageHeader } from "@/presentation/shell/page-header";
import { formatExpenseDate } from "./expense-ui";
import { ExpenseSemanticIcon } from "./expense-icon";
import { ExpenseSettlementStatusIndicator } from "./expense-settlement-status";
import { ExpenseFilters } from "./expense-filters";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

function expenseListTitle(month: ExpenseListQuery["month"]): string {
  if (month === "all") return "Recent Expenses";
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month} Expenses`;
}

function splitLabel(row: ExpenseListRow): string {
  const method = row.manual ? "Multiple Expense" : row.splitMethod === "equal" ? "Equal" : row.splitMethod === "percentage" ? "Percentage" : "Amounts";
  return `${method} · ${row.participantCount}`;
}

function expenseTileClass(expenseId: ExpenseListRow["expenseId"]): string {
  const palette = ["bg-brand-soft", "bg-info-soft", "bg-warning-soft", "bg-success-soft"] as const;
  const hash = [...expenseId].reduce((total, character) => total + character.charCodeAt(0), 0);
  return palette[hash % palette.length];
}

export function ExpensesPageClient() {
  const runtime = useApplicationRuntime();
  const searchParams = useSearchParams();
  const monthValues = searchParams.getAll("month");
  const [businessDate, setBusinessDate] = useState(() => businessDateAt(isoInstant(new Date().toISOString())));
  const currentMonth = calendarMonth(businessDate.slice(0, 7));
  const initialMonth = monthValues.length === 1 ? tryCalendarMonth(monthValues[0]) ?? currentMonth : currentMonth;
  const [expenses, setExpenses] = useState<readonly ExpenseView[]>([]);
  const [members, setMembers] = useState<readonly ExpenseMemberView[]>([]);
  const [query, setQuery] = useState<ExpenseListQuery>(() => defaultExpenseListQuery(initialMonth));
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [reloadTick, setReloadTick] = useState(0);

  const household = runtime.status === "ready" && (runtime.household.status === "active-member" || runtime.household.status === "active-leader") ? runtime.household.household : undefined;

  useEffect(() => {
    if (runtime.status !== "ready" || !household) return;
    let active = true;
    void Promise.all([
      runtime.expenseActions.listExpenses(household.householdId),
      runtime.expenseActions.listMembers(household.householdId),
      runtime.expenseActions.getCurrentBusinessDate(),
    ]).then(([nextExpenses, nextMembers, nextBusinessDate]) => {
      if (!active) return;
      setExpenses(nextExpenses);
      setMembers(nextMembers);
      setBusinessDate(nextBusinessDate);
      setStatus("ready");
    }).catch(() => active && setStatus("error"));
    return () => { active = false; };
  }, [household, reloadTick, runtime]);

  const memberById = useMemo(() => new Map(members.map((member) => [member.userId, member])), [members]);
  const { earliestAllowedDate, latestAllowedDate } = expenseDateWindowForBusinessDate(businessDate);
  const rows = useMemo<readonly ExpenseListRow[]>(() => expenses.filter(({ expense }) =>
    expense.expenseDate >= earliestAllowedDate && expense.expenseDate <= latestAllowedDate,
  ).map(({ expense, settlementStatus, commentCount }) => {
    const payer = memberById.get(expense.payerId);
    return {
      expenseId: expense.expenseId,
      name: expense.name,
      iconCategory: expense.iconCategory,
      commentCount: commentCount ?? 0,
      settlementStatus,
      amount: expense.amount,
      expenseDate: expense.expenseDate,
      createdAt: expense.createdAt,
      payer: { userId: expense.payerId, displayName: payer?.displayName ?? "Unknown member", former: payer?.status === "former" },
      paymentMethod: expense.payment.method,
      splitMethod: expense.splitMethod,
      manual: Boolean(expense.manualSource),
      participantCount: expense.allocations.length,
    };
  }), [earliestAllowedDate, expenses, latestAllowedDate, memberById]);
  const previousMonth = previousCalendarMonth(currentMonth);
  const months: readonly string[] = [currentMonth, previousMonth, previousCalendarMonth(previousMonth)];
  const selectedMonth = query.month === "all" || months.includes(query.month) ? query.month : currentMonth;
  const activeQuery = useMemo(() => ({ ...query, month: selectedMonth }), [query, selectedMonth]);
  const visibleRows = useMemo(() => applyExpenseListQuery(rows, activeQuery), [activeQuery, rows]);
  const pageCount = Math.max(1, Math.ceil(visibleRows.length / EXPENSES_PER_PAGE));
  const safePage = Math.min(page, pageCount);
  const pagedRows = useMemo(() => visibleRows.slice((safePage - 1) * EXPENSES_PER_PAGE, safePage * EXPENSES_PER_PAGE), [safePage, visibleRows]);
  const payers = useMemo(() => [...new Map(rows.map((row) => [row.payer.userId, row.payer])).values()].sort((a, b) => a.displayName.localeCompare(b.displayName)), [rows]);

  const updateQuery = (update: (current: ExpenseListQuery) => ExpenseListQuery) => {
    setQuery(update(activeQuery));
    setPage(1);
  };

  return (
    <PageContainer>
      <PageHeader
        action={<Button asChild className="h-[46px] w-full rounded-xl sm:w-44"><Link href="/expenses/new"><Plus /> Add Expense</Link></Button>}
        description="Review household spending for the current month and the previous two months."
        title="Expenses"
      />

      <ExpenseFilters query={activeQuery} months={months} payers={payers} updateQuery={updateQuery} />

      {status === "loading" ? <LoadingState className="mt-6" label="Loading expenses" /> : null}
      {status === "error" ? (
        <Surface className="mt-6">
          <ErrorState description="Your saved expenses were not changed." onRetry={() => { setStatus("loading"); setReloadTick((value) => value + 1); }} title="Expenses could not be loaded" />
        </Surface>
      ) : null}
      {status === "ready" && rows.length === 0 ? (
        <Surface className="mt-6 py-12 text-center">
          <h2 className="panel-title">No expenses yet</h2>
          <p className="mt-2 text-sm text-text-secondary">Record the first household expense to see it here.</p>
          <Button asChild className="mt-5 w-full sm:w-fit"><Link href="/expenses/new"><Plus /> Add Expense</Link></Button>
        </Surface>
      ) : null}
      {status === "ready" && rows.length > 0 && visibleRows.length === 0 ? (
        <Surface className="mt-6 py-12 text-center">
          <h2 className="panel-title">No matching expenses</h2>
          <p className="mt-2 text-sm text-text-secondary">No expenses match the current search and filters.</p>
          <Button className="mt-5 w-full rounded-xl sm:w-fit" variant="outline" onClick={() => updateQuery(() => defaultExpenseListQuery(currentMonth))}>Clear Filters</Button>
        </Surface>
      ) : null}

      {status === "ready" && visibleRows.length > 0 ? (
        <Surface className="mt-6 overflow-hidden shadow-none" padding="none">
          <div className="flex min-h-[62px] items-center justify-between gap-4 border-b px-5">
            <div><h2 aria-label="Monthly spending list" className="panel-title">{expenseListTitle(activeQuery.month)}</h2><p aria-live="polite" className="compact-caption mt-0.5 text-text-muted">{visibleRows.length} result{visibleRows.length === 1 ? "" : "s"}</p></div>
            <p className="hidden compact-caption text-text-muted sm:block">Sorted {query.sort === "newest" ? "newest first" : "oldest first"}</p>
          </div>
          <div>
            <div aria-hidden="true" className="journey-expense-columns table-label hidden h-11 items-center gap-3 border-b bg-secondary/60 px-5 text-text-secondary min-[900px]:grid"><span>Expense</span><span>Settlement</span><span>Comments</span><span>Date</span><span>Paid By</span><span>Payment</span><span>Split</span><span className="text-right">Amount</span></div>
            <ul className="divide-y">
              {pagedRows.map((row) => (
                <li className="journey-expense-row group relative min-h-[84px] transition-colors hover:bg-secondary/70 focus-within:rounded-xl focus-within:bg-secondary/70 min-[900px]:h-[72px] min-[900px]:min-h-0" key={row.expenseId}>
                  <Link aria-label={`Open ${row.name} expense details`} className="absolute inset-0 z-10 rounded-xl focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30" href={`/expenses/${row.expenseId}`} />
                  <div className="journey-expense-columns table-body grid h-full grid-cols-[36px_minmax(0,1fr)_auto] items-start gap-3 px-4 py-4 min-[900px]:items-center min-[900px]:px-5 min-[900px]:py-0">
                    <div className="contents min-[900px]:flex min-[900px]:min-w-0 min-[900px]:items-center min-[900px]:gap-3"><span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${expenseTileClass(row.expenseId)}`}><ExpenseSemanticIcon category={row.iconCategory} className="size-4" /></span><div className="min-w-0"><p className="truncate font-semibold text-foreground">{row.name}</p><p data-slot="expense-mobile-metadata" className="mt-1 flex min-w-0 items-center gap-1 text-xs text-text-muted min-[900px]:hidden"><ExpenseSettlementStatusIndicator status={row.settlementStatus} /><span className="inline-flex shrink-0 items-center gap-1"><MessageCircle aria-hidden="true" className="size-3" />{row.commentCount ?? 0}</span><span aria-hidden="true">·</span><time className="shrink-0" dateTime={row.expenseDate}>{formatExpenseDate(row.expenseDate)}</time><span aria-hidden="true">·</span><span className="truncate">{row.payer.displayName}</span></p><p className="mt-1 text-xs text-text-secondary min-[900px]:hidden">{row.paymentMethod === "cash" ? "Cash" : "Card"} · {splitLabel(row)}</p></div></div>
                    <div className="hidden items-center min-[900px]:flex"><ExpenseSettlementStatusIndicator status={row.settlementStatus} /></div>
                    <p className="hidden items-center gap-1 text-text-secondary min-[900px]:flex"><MessageCircle aria-hidden="true" className="size-4" /><span>{row.commentCount ?? 0}</span></p>
                    <p className="hidden text-text-secondary min-[900px]:block"><time dateTime={row.expenseDate}>{formatExpenseDate(row.expenseDate)}</time></p>
                    <div className="hidden min-w-0 items-center gap-2 min-[900px]:flex"><MemberAvatar className="size-7 shrink-0 [&_[data-slot=avatar-fallback]]:text-[9px]" displayName={row.payer.displayName} userId={row.payer.userId} /><p className="truncate text-text-secondary">{row.payer.displayName}{row.payer.former ? " · Former" : ""}</p></div>
                    <p className="hidden min-[900px]:block"><span className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium ${row.paymentMethod === "cash" ? "bg-secondary text-text-secondary" : "bg-brand-soft text-foreground"}`}>{row.paymentMethod === "cash" ? <Banknote aria-hidden="true" className="size-3.5" /> : <CreditCard aria-hidden="true" className="size-3.5" />}{row.paymentMethod === "cash" ? "Cash" : "Card"}</span></p>
                    <p className="hidden text-text-secondary min-[900px]:block">{splitLabel(row)}</p>
                    <p className="financial-numerals text-right text-[15px] font-semibold">{formatBdt(row.amount)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          {pageCount > 1 ? <nav aria-label="Expenses pagination" className="flex min-h-14 items-center justify-between gap-4 border-t px-5">
            <p className="compact-caption text-text-muted">Showing {(safePage - 1) * EXPENSES_PER_PAGE + 1}–{Math.min(safePage * EXPENSES_PER_PAGE, visibleRows.length)} of {visibleRows.length}</p>
            <div className="flex items-center gap-2">
              <Button aria-label="Previous expenses page" className="size-11 rounded-xl lg:size-9" disabled={safePage === 1} onClick={() => setPage(Math.max(1, safePage - 1))} size="icon" variant="outline"><ChevronLeft /></Button>
              <span aria-current="page" className="financial-numerals min-w-8 text-center text-xs">{safePage} / {pageCount}</span>
              <Button aria-label="Next expenses page" className="size-11 rounded-xl lg:size-9" disabled={safePage === pageCount} onClick={() => setPage(Math.min(pageCount, safePage + 1))} size="icon" variant="outline"><ChevronRight /></Button>
            </div>
          </nav> : null}
        </Surface>
      ) : null}
    </PageContainer>
  );
}
