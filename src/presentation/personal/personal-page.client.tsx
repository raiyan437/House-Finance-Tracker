"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { calendarMonth, formatCalendarMonth, nextCalendarMonth, previousCalendarMonth, type CalendarMonth } from "@/application/analytics/calendar-month";
import type { CardPageView } from "@/application/cards/card-page";
import { EXPENSES_PER_PAGE } from "@/application/expenses/expense-query";
import { personalMonthInWindow, type PersonalActions, type PersonalExpense, type PersonalMonthView, type PersonalSalary } from "@/application/personal/personal-ledger";
import { Button } from "@/components/ui/button";
import type { ExpenseDateWindow } from "@/domain/dates/business-calendar";
import { ErrorState, LoadingState } from "@/presentation/components/async-state";
import { ConfirmDialog } from "@/presentation/components/confirm-dialog";
import { Surface } from "@/presentation/components/surface";
import { formatExpenseDate } from "@/presentation/expenses/expense-ui";
import { formatBdt } from "@/presentation/finance/format-bdt";
import { useApplicationRuntime } from "@/presentation/runtime/application-runtime-context";
import { PageContainer } from "@/presentation/shell/page-container";
import { PageHeader } from "@/presentation/shell/page-header";
import { personalCardLabel, personalMutationError, PersonalExpenseDialog, SalaryDialog } from "./personal-forms";

type DialogTarget = Readonly<{ trigger: HTMLElement }> & (
  | Readonly<{ kind: "salary"; salary: PersonalSalary | undefined }>
  | Readonly<{ kind: "expense"; expense?: PersonalExpense }>
);

function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / EXPENSES_PER_PAGE));
}

function expensePage<T>(entries: readonly T[], page: number): readonly T[] {
  return entries.slice((page - 1) * EXPENSES_PER_PAGE, page * EXPENSES_PER_PAGE);
}

function ExpensePagination({ label, total, page, onChange }: Readonly<{
  label: string;
  total: number;
  page: number;
  onChange: (page: number) => void;
}>) {
  const pages = pageCount(total);
  if (pages < 2) return null;

  return (
    <nav aria-label={`${label} pagination`} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <p aria-live="polite" className="text-caption text-text-secondary">Showing {(page - 1) * EXPENSES_PER_PAGE + 1}–{Math.min(page * EXPENSES_PER_PAGE, total)} of {total}</p>
      <div className="flex items-center gap-1">
        <Button aria-label="Previous expenses page" disabled={page === 1} onClick={() => onChange(page - 1)} size="icon" variant="outline"><ChevronLeft aria-hidden="true" /></Button>
        <span aria-current="page" className="financial-numerals min-w-8 text-center text-xs">{page} / {pages}</span>
        <Button aria-label="Next expenses page" disabled={page === pages} onClick={() => onChange(page + 1)} size="icon" variant="outline"><ChevronRight aria-hidden="true" /></Button>
      </div>
    </nav>
  );
}

function MonthlySummary({ view, onEditSalary }: Readonly<{
  view: PersonalMonthView;
  onEditSalary: (trigger: HTMLElement) => void;
}>) {
  const salary = view.salary?.amount;
  return (
    <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Monthly summary">
      <div className="min-w-0 rounded-2xl border bg-card p-3 sm:p-5">
        <dt className="text-caption font-medium text-text-secondary">Monthly salary</dt>
        <dd className="financial-numerals mt-1 break-words text-lg font-semibold sm:text-2xl">{salary == null ? "Not set" : formatBdt(salary)}</dd>
        <dd className="mt-2">
          <Button className="h-8 px-2" onClick={(event) => onEditSalary(event.currentTarget)} size="sm" variant="outline">
            {salary == null ? "Set salary" : "Edit salary"}
          </Button>
        </dd>
      </div>
      <div className="min-w-0 rounded-2xl border bg-card p-3 sm:p-5">
        <dt className="text-caption font-medium text-text-secondary">Household share</dt>
        <dd className="financial-numerals mt-1 break-words text-lg font-semibold sm:text-2xl">{formatBdt(view.householdShareTotal)}</dd>
      </div>
      <div className="min-w-0 rounded-2xl border bg-card p-3 sm:p-5">
        <dt className="text-caption font-medium text-text-secondary">Personal expenses</dt>
        <dd className="financial-numerals mt-1 break-words text-lg font-semibold sm:text-2xl">{formatBdt(view.personalTotal)}</dd>
      </div>
      <div className="min-w-0 rounded-2xl border bg-brand-soft p-3 sm:p-5">
        <dt className="text-caption font-medium text-text-secondary">Left after spending</dt>
        <dd className="financial-numerals mt-1 break-words text-lg font-semibold sm:text-2xl">{view.remaining === undefined ? "—" : formatBdt(view.remaining)}</dd>
        <dd className="mt-2 text-caption text-text-secondary">{view.remaining === undefined ? "Set your salary to see what’s left." : "Salary less your household share and personal expenses."}</dd>
      </div>
    </dl>
  );
}

function MonthEntries({ actions, month, dateWindow, getMyCards }: Readonly<{ actions: PersonalActions; month: CalendarMonth; dateWindow: ExpenseDateWindow; getMyCards: () => Promise<CardPageView> }>) {
  const [view, setView] = useState<PersonalMonthView | null>();
  const [readRevision, setReadRevision] = useState(0);
  const [dialog, setDialog] = useState<DialogTarget>();
  const [privatePage, setPrivatePage] = useState(1);
  const [householdPage, setHouseholdPage] = useState(1);
  const monthLabel = formatCalendarMonth(month);

  useEffect(() => {
    let active = true;
    void actions.getMonth(month).then(
      (nextView) => {
        if (!active) return;
        setView(nextView);
        setPrivatePage((page) => Math.min(page, pageCount(nextView.personalExpenses.length)));
        setHouseholdPage((page) => Math.min(page, pageCount(nextView.householdExpenses.length)));
      },
      () => { if (active) setView(null); },
    );
    return () => { active = false; };
  }, [actions, month, readRevision, dateWindow.latestAllowedDate]);

  function refresh() { setReadRevision((revision) => revision + 1); }
  function closeDialog() { setDialog(undefined); }
  function saved(message: string) {
    refresh();
    toast.success(message);
  }

  if (view === undefined) return <LoadingState label="Loading personal finances" />;

  const defaultDate = dateWindow.latestAllowedDate.startsWith(`${month}-`) ? dateWindow.latestAllowedDate : `${month}-01`;

  return (
    <>
      {view === null ? <ErrorState title="Personal could not be loaded" description="Try reading this month's entries again." onRetry={refresh} /> : (
        <>
          <MonthlySummary view={view} onEditSalary={(trigger) => setDialog({ kind: "salary", trigger, salary: view.salary })} />
          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
            <Surface aria-labelledby="private-expenses-heading" className="min-w-0" padding="compact">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="panel-title" id="private-expenses-heading">Personal expenses</h2>
                <Button onClick={(event) => setDialog({ kind: "expense", trigger: event.currentTarget })}>
                  <Plus aria-hidden="true" /> Add expense
                </Button>
              </div>
              {view.personalExpenses.length === 0 ? <p className="mt-5 text-sm text-text-secondary">No personal expenses for this month.</p> : (
                <ul className="mt-3 divide-y">
                  {expensePage(view.personalExpenses, privatePage).map((entry) => (
                    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3" key={entry.id}>
                      <div className="min-w-24 flex-1">
                        <p className="break-words font-medium">{entry.name}</p>
                        <time className="text-caption text-text-secondary" dateTime={entry.date}>{formatExpenseDate(entry.date)}</time>
                        {entry.card ? <p className="break-words text-caption text-text-secondary">{personalCardLabel(entry.card)}</p> : null}
                      </div>
                      <p className="financial-numerals text-sm font-semibold">{formatBdt(entry.amount)}</p>
                      <div className="ml-auto flex shrink-0 gap-1">
                        <Button aria-label={`Edit ${entry.name}`} onClick={(event) => setDialog({ kind: "expense", expense: entry, trigger: event.currentTarget })} size="icon" variant="ghost">
                          <Pencil aria-hidden="true" />
                        </Button>
                        <ConfirmDialog
                          confirmLabel="Remove expense"
                          description={<>Remove <strong>{entry.name}</strong> from your personal expenses?</>}
                          destructive
                          errorMessage={personalMutationError}
                          onConfirm={async () => {
                            try {
                              await actions.removeExpense(entry);
                            } catch (cause) {
                              refresh();
                              throw cause;
                            }
                            saved("Personal expense removed");
                          }}
                          title="Remove personal expense?"
                          trigger={<Button aria-label={`Remove ${entry.name}`} size="icon" variant="ghost"><Trash2 aria-hidden="true" /></Button>}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <ExpensePagination label="Personal expenses" total={view.personalExpenses.length} page={privatePage} onChange={setPrivatePage} />
            </Surface>
            <Surface aria-labelledby="household-expenses-heading" className="min-w-0" padding="compact">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 className="panel-title" id="household-expenses-heading">Household expenses</h2>
                {view.hasHousehold ? <p className="text-caption text-text-secondary">You paid upfront <span className="financial-numerals font-semibold text-foreground">{formatBdt(view.paidUpfrontTotal)}</span></p> : null}
              </div>
              {view.householdExpenses.length === 0 ? (
                <p className="mt-5 text-sm text-text-secondary">{view.hasHousehold ? "No household expenses involving you this month." : "Your household expenses will appear here after you join a household."}</p>
              ) : (
                <ul className="mt-3 divide-y">
                  {expensePage(view.householdExpenses, householdPage).map((entry) => (
                    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 py-3" key={entry.expenseId}>
                      <div className="min-w-24 flex-1">
                        <Link className="break-words font-medium hover:underline focus-visible:underline" href={`/expenses/${encodeURIComponent(entry.expenseId)}`} prefetch={false}>{entry.name}</Link>
                        <div><time className="text-caption text-text-secondary" dateTime={entry.date}>{formatExpenseDate(entry.date)}</time></div>
                      </div>
                      <div className="text-right text-caption text-text-secondary">
                        {entry.share !== undefined ? <p>Your share <span className="financial-numerals font-semibold text-foreground">{formatBdt(entry.share)}</span></p> : null}
                        {entry.paid !== undefined ? <p>You paid <span className="financial-numerals">{formatBdt(entry.paid)}</span></p> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <ExpensePagination label="Household expenses" total={view.householdExpenses.length} page={householdPage} onChange={setHouseholdPage} />
            </Surface>
          </div>
        </>
      )}
      {dialog?.kind === "salary" ? (
        <SalaryDialog amount={dialog.salary?.amount} monthLabel={monthLabel} onClose={closeDialog} onConflict={refresh} trigger={dialog.trigger} onSave={async (values) => {
          await actions.saveSalary(month, values, dialog.salary?.revision ?? 0);
          saved(values.amount === "" ? "Salary cleared" : "Salary saved");
        }} />
      ) : null}
      {dialog?.kind === "expense" ? (
        <PersonalExpenseDialog date={defaultDate} dateWindow={dateWindow} entry={dialog.expense} getMyCards={getMyCards} onClose={closeDialog} onConflict={refresh} trigger={dialog.trigger} onSave={async (values) => {
          if (dialog.expense) await actions.editExpense(dialog.expense, values);
          else {
            await actions.addExpense(values);
            setPrivatePage(1);
          }
          const message = dialog.expense ? "Personal expense updated" : "Personal expense added";
          const entryMonth = calendarMonth(values.date.slice(0, 7));
          saved(entryMonth === month ? message : `${message} in ${formatCalendarMonth(entryMonth)}`);
        }} />
      ) : null}
    </>
  );
}

function PersonalTracker({ actions, getMyCards }: Readonly<{ actions: PersonalActions; getMyCards: () => Promise<CardPageView> }>) {
  const [dateWindow, setDateWindow] = useState(() => actions.getExpenseDateWindow());
  const [selectedMonth, setSelectedMonth] = useState<CalendarMonth>();
  const currentMonth = calendarMonth(dateWindow.latestAllowedDate.slice(0, 7));
  const earliestMonth = calendarMonth(dateWindow.earliestAllowedDate.slice(0, 7));
  const month = selectedMonth && personalMonthInWindow(selectedMonth, dateWindow) ? selectedMonth : currentMonth;

  useEffect(() => {
    const refreshDateWindow = () => {
      const next = actions.getExpenseDateWindow();
      setDateWindow((current) => current.latestAllowedDate === next.latestAllowedDate ? current : next);
    };
    refreshDateWindow();
    const timer = window.setInterval(refreshDateWindow, 60_000);
    window.addEventListener("focus", refreshDateWindow);
    window.addEventListener("pageshow", refreshDateWindow);
    document.addEventListener("visibilitychange", refreshDateWindow);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshDateWindow);
      window.removeEventListener("pageshow", refreshDateWindow);
      document.removeEventListener("visibilitychange", refreshDateWindow);
    };
  }, [actions]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div aria-label="Select month" className="flex items-center gap-2 rounded-xl border bg-card p-1" role="group">
          <Button aria-label="Previous month" disabled={month === earliestMonth} onClick={() => setSelectedMonth(previousCalendarMonth(month))} size="icon" variant="ghost"><ChevronLeft aria-hidden="true" /></Button>
          <h2 aria-live="polite" className="flex min-w-33 items-center justify-center gap-2 text-sm font-semibold">
            <CalendarDays aria-hidden="true" className="size-4 text-text-secondary" /> {formatCalendarMonth(month)}
          </h2>
          <Button aria-label="Next month" disabled={month === currentMonth} onClick={() => {
            const next = nextCalendarMonth(month);
            setSelectedMonth(next === currentMonth ? undefined : next);
          }} size="icon" variant="ghost"><ChevronRight aria-hidden="true" /></Button>
        </div>
        {month !== currentMonth ? <Button onClick={() => setSelectedMonth(undefined)} size="sm" variant="ghost">Current month</Button> : null}
      </div>
      <MonthEntries actions={actions} dateWindow={dateWindow} getMyCards={getMyCards} key={month} month={month} />
    </>
  );
}

export function PersonalPageClient() {
  const runtime = useApplicationRuntime();
  return (
    <PageContainer className="space-y-5">
      <PageHeader description="Track your salary, personal expenses, and share of household spending. Salary and expense details older than the current and previous two months are permanently deleted." title="Personal" />
      {runtime.status === "loading" ? <LoadingState label="Opening Personal" /> : null}
      {runtime.status === "error" ? <ErrorState title="Personal could not be opened" description={runtime.message} onRetry={runtime.retry} /> : null}
      {runtime.status === "ready" && runtime.personalActions ? (
        <PersonalTracker actions={runtime.personalActions} getMyCards={runtime.cardActions.getMyCards} key={runtime.session.userId} />
      ) : null}
    </PageContainer>
  );
}
