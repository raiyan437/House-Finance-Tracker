// Run under the react-server condition so this CLI uses the production row validators.
import { readFileSync } from "node:fs";
import { calculateHouseholdBalances } from "../src/domain/balances/calculate-household-balances";
import { toBalanceExpense } from "../src/domain/records/domain-records";
import { householdId, userId } from "../src/domain/shared/identifiers";
import { mapExpense, mapMembership, mapSettlement } from "../src/infrastructure/appwrite/reads/mappers.server";
import { avatarStorageFileId } from "../src/infrastructure/appwrite/ids";
import { digest, type Snapshot } from "./snapshot-integrity";

const tables: Snapshot = JSON.parse(readFileSync(0, "utf8"));
const ids = new Set(tables.households.rows.map(row => row.$id));
for (const name of ["memberships", "expenses", "settlements", "carried_expense_balances"]) {
  if (tables[name].rows.some(row => !ids.has(row.householdId))) throw new Error("Orphan household ledger entry.");
}
const owners = new Set(tables.profiles.rows.map(row => row.$id));
for (const table of ["personal_salaries", "personal_expenses", "cards"]) {
  if (tables[table].rows.some(row => !owners.has(row.ownerId))) throw new Error("Unresolved private record owner.");
}
const expenses = new Map(tables.expenses.rows.map(row => [row.$id, row]));
for (const table of ["expense_comments", "receipt_metadata"]) {
  for (const row of tables[table].rows) {
    const expense = expenses.get(row.expenseId);
    if (!expense || expense.householdId !== row.householdId) throw new Error("Unresolved expense dependency.");
  }
}
for (const row of tables.expense_card_private_details.rows) {
  const expense = expenses.get(row.$id);
  if (!expense || expense.paymentMethod !== "card" || expense.createdBy !== row.ownerId) {
    throw new Error("Unresolved private expense Card reference.");
  }
}
const avatarOwners = new Map(tables.command_outcomes.rows
  .filter(row => row.commandType === "replace-profile-avatar")
  .map(row => [avatarStorageFileId(String(row.actorId), String(row.commandId)), row.actorId]));
for (const profile of tables.profiles.rows) {
  if (profile.avatarFileId && avatarOwners.get(String(profile.avatarFileId)) !== profile.$id) {
    throw new Error("Unresolved avatar owner.");
  }
}
const balances = tables.households.rows.filter(row => !row.deletedAt).map(({ $id }) => {
  const rows = (table: string) => tables[table].rows.filter(row => row.householdId === $id);
  const sheet = calculateHouseholdBalances(
    householdId(String($id)), rows("memberships").map(mapMembership),
    rows("expenses").map(mapExpense).map(toBalanceExpense), rows("settlements").map(mapSettlement),
    rows("carried_expense_balances").map(row => ({ memberId: userId(String(row.memberId)), amount: BigInt(String(row.amountPoisha)) })),
  );
  return [$id, sheet.balances.map(({ memberId, balance }) => [memberId, balance])];
});
process.stdout.write(digest(balances));
