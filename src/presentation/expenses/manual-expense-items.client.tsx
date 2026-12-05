"use client";

import { Check, Plus, Trash2, Users } from "lucide-react";
import { useFieldArray, type UseFormReturn } from "react-hook-form";
import type { ExpenseDraftPreview, ManualExpenseDraft } from "@/application/expenses/expense-form";
import type { ExpenseMemberView } from "@/application/services/application-services";
import type { ExpenseFormValues } from "@/application/validation/expense-form.schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MemberAvatar } from "@/presentation/components/member-avatar";
import { Surface } from "@/presentation/components/surface";

interface ManualExpenseItemsProps {
  readonly form: UseFormReturn<ExpenseFormValues>;
  readonly draft: ManualExpenseDraft;
  readonly members: readonly (Pick<ExpenseMemberView, "userId" | "displayName"> & { label: string })[];
  readonly locked: boolean;
  readonly showErrors: boolean;
  readonly issues: ExpenseDraftPreview["issues"];
}

export function ManualExpenseItems({ form, draft, members, locked, showErrors, issues }: ManualExpenseItemsProps) {
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "manual.items" });
  const targets = [
    {
      label: "Shared",
      value: "shared",
      assigneeId: null,
      icon: (
        <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft">
          <Users className="size-3.5" />
        </span>
      ),
    },
    ...members.map(({ label, userId, displayName }) => ({
      label: `${label} only`,
      value: `member:${userId}`,
      assigneeId: userId,
      icon: <MemberAvatar className="size-6 shrink-0 [&_[data-slot=avatar-fallback]]:text-[9px]" displayName={displayName} userId={userId} />,
    })),
  ];
  const hasSharedItems = draft.items.some((item) => item.assigneeId === null);
  return (
    <Surface padding="canonical" className="split-expense-panel order-2 min-w-0 space-y-3">
      <h2 className="panel-title">Split Expense</h2>
      <fieldset disabled={locked} id="expense-participants" className="space-y-2">
        <legend className="text-label font-medium">Shared participants</legend>
        {hasSharedItems ? (
          <div className="grid gap-2 sm:grid-cols-3">
            {members.map(({ userId, displayName, label }) => {
              const selected = draft.sharedParticipantIds.includes(userId);
              return (
                <label key={userId} className={`relative flex min-h-12 items-center gap-2 rounded-xl border px-3 focus-within:ring-3 focus-within:ring-ring/30 ${locked ? "" : "cursor-pointer"} ${selected ? "border-foreground bg-secondary" : "bg-card"}`}>
                  <input
                    className="absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                    type="checkbox"
                    checked={selected}
                    disabled={locked}
                    onChange={(event) => {
                      const current = form.getValues("manual.sharedParticipantIds") ?? [];
                      form.setValue("manual.sharedParticipantIds", event.target.checked
                        ? [...current, userId] : current.filter((id) => id !== userId), { shouldDirty: true });
                    }}
                  />
                  <MemberAvatar className="size-7 [&_[data-slot=avatar-fallback]]:text-[9px]" displayName={displayName} userId={userId} />
                  <span className="min-w-0 flex-1 truncate text-xs font-medium">{label}</span>
                  {selected ? <Check aria-hidden="true" className="size-4" /> : null}
                </label>
              );
            })}
          </div>
        ) : <p className="text-sm text-text-secondary">Shared participants apply when an item is assigned to Shared.</p>}
        {showErrors && issues.participants ? <p className="text-caption text-danger">{issues.participants}</p> : null}
      </fieldset>

      <fieldset disabled={locked} className="min-w-0 space-y-2">
        <legend className="text-label font-medium">Items</legend>
        {fields.map((field, index) => {
          const item = draft.items[index];
          const label = item?.name.trim() || `item ${index + 1}`;
          const errors = showErrors ? [issues[`item-name:${index}`], issues[`item-amount:${index}`], issues[`item-assignee:${index}`]] : [];
          const errorId = errors.some(Boolean) ? `expense-item-errors-${index}` : undefined;
          const value = item?.assigneeId === null ? "shared" : `member:${item?.assigneeId ?? ""}`;
          const selectedTarget = targets.find((target) => target.value === value);
          return (
            <div key={field.id} className="rounded-xl border p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(5rem,0.6fr)] items-end gap-2 xl:grid-cols-[minmax(0,1fr)_minmax(5rem,0.55fr)_minmax(10rem,1fr)]">
                <label className="grid min-w-0 gap-1.5 text-xs font-medium">
                  Item name
                  <Input aria-label={`Item ${index + 1} name`} aria-invalid={Boolean(errors[0])} aria-describedby={errors[0] ? errorId : undefined} {...form.register(`manual.items.${index}.name`)} />
                </label>
                <label className="grid min-w-0 gap-1.5 text-xs font-medium">
                  Price (BDT)
                  <Input aria-label={`Item ${index + 1} price (BDT)`} aria-invalid={Boolean(errors[1])} aria-describedby={errors[1] ? errorId : undefined} inputMode="decimal" {...form.register(`manual.items.${index}.amountText`)} />
                </label>
                <div className="col-span-2 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 xl:col-span-1">
                  <div className="grid min-w-0 gap-1.5">
                    <span className="text-xs font-medium">Assign to</span>
                    <Select
                      disabled={locked}
                      value={selectedTarget?.value ?? ""}
                      onValueChange={(value) => {
                        const target = targets.find((target) => target.value === value);
                        if (target) {
                          form.setValue(`manual.items.${index}.assigneeId`, target.assigneeId, { shouldDirty: true });
                        }
                      }}
                    >
                      <SelectTrigger
                        id={`expense-item-assignee-${index}`}
                        aria-label={`Assign to for item ${index + 1}`}
                        aria-invalid={Boolean(errors[2])}
                        aria-describedby={errors[2] ? errorId : undefined}
                        className="pr-4"
                      >
                        <SelectValue placeholder="Choose an assignment">{selectedTarget?.label}</SelectValue>
                      </SelectTrigger>
                      <SelectContent align="start">
                        {targets.map((target) => (
                          <SelectItem key={target.value} value={target.value} textValue={target.label}>
                            <span className="flex min-w-0 items-center gap-2">
                              {target.icon}
                              <span className="truncate">{target.label}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 text-danger" aria-label={`Delete ${label}`} onClick={() => remove(index)}>
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </div>
              </div>
              {errorId ? <p id={errorId} className="mt-2 text-caption text-danger">{errors.filter(Boolean).join(" ")}</p> : null}
            </div>
          );
        })}
        {showErrors && issues.split ? <p className="text-caption text-danger">{issues.split}</p> : null}
        {locked ? null : (
          <Button id="expense-add-item" type="button" variant="outline" onClick={() => append({ name: "", amountText: "", assigneeId: null })}>
            <Plus aria-hidden="true" className="size-4" /> Add item
          </Button>
        )}
      </fieldset>
    </Surface>
  );
}
