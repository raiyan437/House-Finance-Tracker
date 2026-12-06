import "server-only";

import { z } from "zod";
import { personalExpenseForm, salaryForm } from "@/application/personal/personal-ledger";

const revision = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const commandId = z.string().trim().min(1).max(128);
const rowId = z.string().min(1).max(36).regex(/^[A-Za-z0-9._-]+$/);
const entryId = z.string().trim().pipe(rowId);

export const personalSalaryInput = z.strictObject({
  month: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/),
  amount: salaryForm.shape.amount,
  revision,
  commandId,
});

export const personalExpenseCreateInput = personalExpenseForm.extend({
  selectedCardId: rowId.nullable().optional(),
  commandId,
});

export const personalExpenseEditInput = personalExpenseCreateInput.extend({ id: entryId, revision });

export const personalExpenseRemoveInput = z.strictObject({ id: entryId, revision, commandId });
