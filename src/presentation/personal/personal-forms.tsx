"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { ApplicationError } from "@/application/errors/application-error";
import type { CardPageView, MyCardSummaryView } from "@/application/cards/card-page";
import { personalExpenseForm, salaryForm, type PersonalExpense, type PersonalExpenseInput, type SalaryInput } from "@/application/personal/personal-ledger";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ExpenseDateWindow } from "@/domain/dates/business-calendar";
import { formatCanonicalBdt, type Poisha } from "@/domain/money/poisha";
import { DomainError } from "@/domain/shared/domain-error";
import { FormField } from "@/presentation/forms/form-field";

export function personalMutationError(cause: unknown): string {
  if (cause instanceof ApplicationError) {
    if (cause.code === "CONFLICT" || cause.code === "NOT_FOUND") return "This entry changed. Close the dialog and reopen it.";
    if (cause.code === "SESSION_UNAVAILABLE") return "The active account changed. Reload the page and try again.";
    if (cause.code === "INVALID_INPUT" || cause.code === "COMMANDS_UNAVAILABLE") return cause.message;
  }
  if (cause instanceof DomainError && (cause.code === "EXPENSE_DATE_IN_FUTURE" || cause.code === "EXPENSE_DATE_OUTSIDE_ALLOWED_WINDOW")) {
    return cause.message;
  }
  return "The change could not be saved. Try again.";
}

interface FormDialogProps {
  readonly title: string;
  readonly description: string;
  readonly pending: boolean;
  readonly error?: string;
  readonly trigger: HTMLElement;
  readonly onClose: () => void;
  readonly onSubmit: React.FormEventHandler<HTMLFormElement>;
  readonly children: ReactNode;
}

function FormDialog({ title, description, pending, error, trigger, onClose, onSubmit, children }: FormDialogProps) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <DialogContent aria-busy={pending} onCloseAutoFocus={(event) => {
        if (!trigger.isConnected) return;
        event.preventDefault();
        trigger.focus();
      }}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={onSubmit}>
          {children}
          {error ? <p className="text-sm text-danger" role="alert">{error}</p> : null}
          <DialogFooter>
            <Button disabled={pending} onClick={onClose} type="button" variant="outline">Cancel</Button>
            <Button disabled={pending} type="submit">{pending ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function usePersonalSubmit<T>(onSave: (values: T) => Promise<void>, onClose: () => void, onConflict: () => void) {
  const [error, setError] = useState<string>();
  const saving = useRef(false);

  async function submit(values: T) {
    if (saving.current) return;
    saving.current = true;
    setError(undefined);
    try {
      await onSave(values);
      onClose();
    } catch (cause) {
      if (cause instanceof ApplicationError && (cause.code === "CONFLICT" || cause.code === "NOT_FOUND")) onConflict();
      setError(personalMutationError(cause));
    } finally {
      saving.current = false;
    }
  }

  return { error, submit };
}

interface PersonalFormProps<T> {
  readonly trigger: HTMLElement;
  readonly onClose: () => void;
  readonly onConflict: () => void;
  readonly onSave: (values: T) => Promise<void>;
}

export function SalaryDialog({ amount, monthLabel, trigger, onClose, onConflict, onSave }: PersonalFormProps<SalaryInput> & Readonly<{
  amount: Poisha | null | undefined;
  monthLabel: string;
}>) {
  const { error, submit } = usePersonalSubmit(onSave, onClose, onConflict);
  const form = useForm<SalaryInput>({
    resolver: zodResolver(salaryForm),
    defaultValues: { amount: amount == null ? "" : formatCanonicalBdt(amount) },
  });
  const { errors, isSubmitting } = form.formState;

  return (
    <FormDialog title="Monthly salary" description={`Salary for ${monthLabel}. Leave the amount blank to clear it.`}
      error={error} pending={isSubmitting} trigger={trigger} onClose={onClose} onSubmit={form.handleSubmit(submit)}>
      <FormField label="Salary (BDT)" error={errors.amount?.message}>
        <Input autoComplete="off" disabled={isSubmitting} inputMode="decimal" {...form.register("amount")} />
      </FormField>
    </FormDialog>
  );
}

export function personalCardLabel(card: MyCardSummaryView) {
  return `${card.name} · ${card.type === "credit" ? "Credit" : "Debit"}`;
}

export function PersonalExpenseDialog({ entry, date, dateWindow, getMyCards, trigger, onClose, onConflict, onSave }: PersonalFormProps<PersonalExpenseInput> & Readonly<{
  entry?: PersonalExpense;
  date: string;
  dateWindow: ExpenseDateWindow;
  getMyCards: () => Promise<CardPageView>;
}>) {
  const { error, submit } = usePersonalSubmit(onSave, onClose, onConflict);
  const cardControlId = useId();
  const [cards, setCards] = useState<CardPageView["cards"] | null>();
  const [cardRead, retryCards] = useState(0);
  useEffect(() => {
    let active = true;
    void getMyCards().then(
      ({ cards }) => { if (active) setCards(cards); },
      () => { if (active) setCards(null); },
    );
    return () => { active = false; };
  }, [getMyCards, cardRead]);
  const savedCard = entry?.card;
  const cardOptions = cards?.filter((card) => card.cardId !== savedCard?.cardId) ?? [];
  const { earliestAllowedDate, latestAllowedDate } = dateWindow;
  const schema = personalExpenseForm
    .refine((values) => values.date >= earliestAllowedDate, { path: ["date"], message: "Choose a date in the current month or the previous two months." })
    .refine((values) => values.date <= latestAllowedDate, { path: ["date"], message: "Choose today or an earlier date." });
  const form = useForm<PersonalExpenseInput>({
    resolver: zodResolver(schema),
    defaultValues: { name: entry?.name ?? "", date: entry?.date ?? date, amount: entry ? formatCanonicalBdt(entry.amount) : "", selectedCardId: savedCard?.cardId ?? null },
  });
  const { errors, isSubmitting } = form.formState;

  return (
    <FormDialog title={entry ? "Edit personal expense" : "Add personal expense"} description="This expense is private to your account."
      error={error} pending={isSubmitting} trigger={trigger} onClose={onClose} onSubmit={form.handleSubmit(submit)}>
      <FormField label="Expense name" error={errors.name?.message} required>
        <Input autoComplete="off" disabled={isSubmitting} maxLength={120} {...form.register("name")} />
      </FormField>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <FormField className="min-w-0" label="Expense date" error={errors.date?.message} required>
          <Input className="min-w-0" disabled={isSubmitting} min={earliestAllowedDate} max={latestAllowedDate} type="date" {...form.register("date")} />
        </FormField>
        <FormField label="Amount (BDT)" error={errors.amount?.message} required>
          <Input autoComplete="off" disabled={isSubmitting} inputMode="decimal" {...form.register("amount")} />
        </FormField>
      </div>
      <Controller control={form.control} name="selectedCardId" render={({ field }) => (
        <FormField htmlFor={cardControlId} label="Card used" error={errors.selectedCardId?.message}>
          <Select disabled={isSubmitting} value={field.value ? `card:${field.value}` : "none"} onValueChange={(value) => field.onChange(value === "none" ? null : value.slice("card:".length))}>
            <SelectTrigger id={cardControlId} onBlur={field.onBlur} ref={field.ref}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No card</SelectItem>
              {savedCard ? <SelectItem value={`card:${savedCard.cardId}`}>{personalCardLabel(savedCard)}</SelectItem> : null}
              {cardOptions.map((card) => <SelectItem key={card.cardId} value={`card:${card.cardId}`}>{personalCardLabel(card)}</SelectItem>)}
            </SelectContent>
          </Select>
        </FormField>
      )} />
      {cards === undefined ? <p className="text-caption text-text-secondary" role="status">Loading your cards…</p> : null}
      {cards === null ? (
        <div className="flex items-center justify-between gap-2 text-caption text-text-secondary" role="status">
          <span>Your cards could not be loaded.</span>
          <Button disabled={isSubmitting} onClick={() => { setCards(undefined); retryCards((value) => value + 1); }} size="sm" type="button" variant="outline">Retry cards</Button>
        </div>
      ) : null}
    </FormDialog>
  );
}
