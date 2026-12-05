import type { allocateManualExpense } from "@/domain/expenses/manual-expense";
import { formatBdt } from "@/presentation/finance/format-bdt";

export function ManualExpenseBreakdown({ split, memberName }: {
  readonly split: ReturnType<typeof allocateManualExpense>;
  readonly memberName: (id: string) => string;
}) {
  return (
    <table className="w-full text-sm tabular-nums">
      <caption className="sr-only">Multiple Expense split by member</caption>
      <thead className="border-b text-xs text-text-secondary">
        <tr>
          <th scope="col" className="py-2 pr-1 text-left">Member</th>
          <th scope="col" className="py-2 pl-1 text-right">Shared</th>
          <th scope="col" className="py-2 pl-1 text-right">Personal</th>
          <th scope="col" className="py-2 pl-1 text-right">Total</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {split.members.map(({ participantId, shared, personal, total }) => (
          <tr key={participantId}>
            <th scope="row" className="break-words py-2 pr-1 text-left font-medium">{memberName(participantId)}</th>
            <td className="py-2 pl-1 text-right">{formatBdt(shared)}</td>
            <td className="py-2 pl-1 text-right">{formatBdt(personal)}</td>
            <td className="py-2 pl-1 text-right font-semibold">{formatBdt(total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
