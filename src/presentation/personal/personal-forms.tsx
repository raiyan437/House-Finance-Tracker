"use client";

import { useRef, useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ApplicationError } from "@/application/errors/application-error";
import { personalExpenseForm, salaryForm, type PersonalExpense, type PersonalExpenseInput, type SalaryInput } from "@/application/personal/personal-ledger";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ExpenseDateWindow } from "@/domain/dates/business-calendar";
import { formatCanonicalBdt, type Poisha } from "@/domain/money/poisha";
import { DomainError } from "@/domain/shared/domain-error";
import { FormField } from "@/presentation/forms/form-field";

export function personalMutationError(cause: unknown): string {
  if (cause instanceof ApplicationError) {
    if (cause.code === "CONFLICT" || cause.code === "NOT_FOUND") return "This entry changed. Close the dialog and reopen it.";
    if (cause.code === "SESSION_UNAVAILABLE") return "The active account changed. Reload the page and try again.";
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

export function PersonalExpenseDialog({ entry, date, dateWindow, trigger, onClose, onConflict, onSave }: PersonalFormProps<PersonalExpenseInput> & Readonly<{
  entry?: PersonalExpense;
  date: string;
  dateWindow: ExpenseDateWindow;
}>) {
  const { error, submit } = usePersonalSubmit(onSave, onClose, onConflict);
  const { earliestAllowedDate, latestAllowedDate } = dateWindow;
  const schema = personalExpenseForm
    .refine((values) => values.date >= earliestAllowedDate, { path: ["date"], message: "Choose a date in the current month or the previous two months." })
    .refine((values) => values.date <= latestAllowedDate, { path: ["date"], message: "Choose today or an earlier date." });
  const form = useForm<PersonalExpenseInput>({
    resolver: zodResolver(schema),
    defaultValues: { name: entry?.name ?? "", date: entry?.date ?? date, amount: entry ? formatCanonicalBdt(entry.amount) : "" },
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
    </FormDialog>
  );
}
