import { expiredAuthWindow, receiptGuardTarget, retainedExpenseDateCutoff, retainedReceiptCutoff } from "../functions/maintenance/src/main.js";
import { guardRowId } from "../src/infrastructure/appwrite/ids";
import type { Snapshot, SnapshotRow } from "./snapshot-integrity";

const entityTables = new Map(Object.entries({
  expense: "expenses", receipt: "receipt_metadata", settlement: "settlements",
  household: "households", membership: "profiles", "join-request": "join_requests",
}));
const outcomeTargets = new Map<string, string>();
for (const [table, types] of Object.entries({
  expenses: ["create-expense", "edit-expense", "delete-expense"],
  expense_comments: ["create-expense-comment"],
  receipt_metadata: ["upload-receipt", "remove-receipt"],
  settlements: ["create-pending-settlement", "confirm-settlement", "reject-settlement", "cancel-settlement"],
  personal_salaries: ["save-personal-salary"],
  personal_expenses: ["create-personal-expense", "edit-personal-expense", "remove-personal-expense"],
  profiles: ["update-profile-display-name", "replace-profile-avatar", "remove-profile-avatar"],
  households: ["create-household", "rename-household", "delete-household", "leave-household", "remove-member", "transfer-leadership"],
  join_requests: ["send-join-request", "accept-join-request", "reject-join-request", "cancel-join-request"],
})) for (const type of types) outcomeTargets.set(type, table);

// No repair is implied by a missing reference. In particular never infer that
// a settlement can be deleted from an absent notification or command.
export function retentionInventory(snapshot: Snapshot, fileIds: ReadonlySet<string>, now: Date) {
  const date = retainedExpenseDateCutoff(now);
  const instant = retainedReceiptCutoff(now);
  const old = (value: unknown) => Date.parse(String(value)) < Date.parse(instant);
  const rows = (table: string) => snapshot[table].rows;
  const ids = new Map(Object.entries(snapshot).map(([key, table]) => [key, new Set(table.rows.map(r => r.$id))]));
  const has = (table: string, id: unknown) => ids.get(table)?.has(id);
  const absent = (kind: unknown, id: unknown) => {
    const table = entityTables.get(String(kind));
    return table && !has(table, id);
  };
  const dangling = {
    notifications: rows("notifications").filter(r => absent(r.entityType, r.entityId)),
    audit_events: rows("audit_events").filter(r => absent(r.aggregateType, r.aggregateId)),
    command_outcomes: rows("command_outcomes").filter(r => {
      const table = outcomeTargets.get(String(r.commandType));
      return table && !has(table, r.resourceId);
    }),
  };
  const guards = rows("coordination_guards");
  const marker = guards.find(r => r.logicalKey === "maintenance:cursor:expense-cutoff");
  const receipts = rows("receipt_metadata");
  const reservations = rows("receipt_reservations");
  const pending = guards.filter(g => String(g.logicalKey).startsWith("receipt-cleanup:"));
  const files = [
    ...receipts.filter(r => r.contentState === "available").map(r => String(r.storageFileId)),
    ...rows("profiles").filter(r => r.avatarFileId).map(r => String(r.avatarFileId)),
  ];
  const expectedFiles = new Set(files);
  const detached = (row: SnapshotRow) => !has("expenses", row.expenseId);
  const auth = guards.filter(r => expiredAuthWindow(r, now.getTime()));
  const counters: SnapshotRow[] = [];
  const commands: SnapshotRow[] = [];
  for (const row of guards) {
    const target = receiptGuardTarget(row, instant);
    if (!target) continue;
    if (target.expenseId) {
      if (!has("expenses", target.expenseId) &&
          ![...receipts, ...reservations].some(r => r.expenseId === target.expenseId)) counters.push(row);
    } else if (!has("command_outcomes", target.outcome) &&
        !target.receipts!.some(id => has("receipt_metadata", id) || has("coordination_guards", guardRowId("receipt-cleanup:" + id))) &&
        !target.reservations!.some(id => has("receipt_reservations", id)) &&
        !target.files!.some(id => fileIds.has(id) || receipts.some(r => r.storageFileId === id))) commands.push(row);
  }
  const issues = {
    expiredHousehold: rows("expenses").filter(r => String(r.expenseDate) < date).length,
    expiredPersonal: rows("personal_expenses").filter(r => String(r.expenseDate) < date).length,
    expiredSalaries: rows("personal_salaries").filter(r => String(r.month) < date.slice(0, 7)).length,
    expiredComments: rows("expense_comments").filter(r => old(r.createdAt)).length,
    expiredReceipts: receipts.filter(r => old(r.createdAt)).length,
    expiredNotifications: rows("notifications").filter(r => old(r.createdAt)).length,
    missingExpense: [...receipts, ...rows("expense_comments")].filter(detached).length +
      rows("expense_card_private_details").filter(r => !has("expenses", r.$id)).length,
    orphanNotifications: dangling.notifications.length, orphanAudits: dangling.audit_events.length,
    orphanOutcomes: dangling.command_outcomes.length,
    missingFiles: files.filter(id => !fileIds.has(id)).length, duplicatePointers: files.length - expectedFiles.size,
    unreferencedFiles: [...fileIds].filter(id => !expectedFiles.has(id)).length,
    pendingCleanup: pending.length, expiredAuth: auth.length, staleCounters: counters.length, staleCommands: commands.length,
    staleReservations: reservations.filter(r => r.state === "reserved" ? Date.parse(String(r.expiresAt)) < now.getTime()
      : Date.parse(String(r.createdAt)) <= now.getTime() - 86_400_000).length,
  };
  const complete = marker?.ownerValue === date && Object.values(issues).every(count => count === 0);
  return { issues, complete, dangling, auth, counters, commands };
}
