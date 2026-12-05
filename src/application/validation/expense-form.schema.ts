import { z } from "zod";
import { EXPENSE_ICON_CATEGORIES } from "@/domain/expenses/expense-icon-category";

export const expenseFormSchema = z.object({
  name: z.string().trim().min(1, "Expense Name is required."),
  iconCategory: z.enum(EXPENSE_ICON_CATEGORIES),
  amountText: z.string(),
  expenseDateText: z.string(),
  manual: z.object({
    enabled: z.boolean(),
    sharedParticipantIds: z.array(z.string()),
    items: z.array(z.object({
      name: z.string(),
      amountText: z.string(),
      assigneeId: z.string().nullable(),
    })),
  }).optional(),
  paymentMethod: z.enum(["cash", "card"]),
  selectedCardId: z.string(),
  participantIds: z.array(z.string()),
  splitMethod: z.enum(["equal", "amount", "percentage"]),
  amountTextByParticipant: z.record(z.string(), z.string()),
  percentageTextByParticipant: z.record(z.string(), z.string()),
}).refine((values) => values.manual?.enabled || values.participantIds.length > 0, {
  path: ["participantIds"],
  message: "Select at least one participant.",
});

export type ExpenseFormValues = z.infer<typeof expenseFormSchema>;
