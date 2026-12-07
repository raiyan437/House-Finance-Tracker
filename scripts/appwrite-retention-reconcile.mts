/** Read-only balance and expense-retention evidence. Prints counts and a digest, never row details. */
import { createHash } from "node:crypto";
import { Client, Query, TablesDB } from "node-appwrite";
import { calculateHouseholdBalances } from "../src/domain/balances/calculate-household-balances";
import { expenseDateWindowAt } from "../src/domain/dates/business-calendar";
import { toBalanceExpense } from "../src/domain/records/domain-records";
import { householdId, userId } from "../src/domain/shared/identifiers";
import { isoInstant } from "../src/domain/shared/instant";
import { guardRowId } from "../src/infrastructure/appwrite/ids";
import { mapExpense, mapMembership, mapSettlement } from "../src/infrastructure/appwrite/reads/mappers.server";
import { createTablesReader } from "../src/infrastructure/appwrite/reads/tables.server";
import { loadAppwriteCliEnv } from "./appwrite-cli-env";

async function main() {
  const env = loadAppwriteCliEnv();
  if (!env.bootstrapApiKey) throw new Error("A read credential is required.");
  const client = new Client().setEndpoint(env.endpoint).setProject(env.projectId).setKey(env.bootstrapApiKey);
  const tables = createTablesReader(new TablesDB(client));
  const cutoff = expenseDateWindowAt(isoInstant(new Date().toISOString())).earliestAllowedDate;
  const householdRows = await tables.listRows("households", [Query.isNull("deletedAt")]);
  const guards = async () => Promise.all(householdRows.map(async (row) => {
    const guard = await tables.getRow("coordination_guards", guardRowId(`financial:${row.$id}`));
    return [guard?.version ?? null, guard?.$updatedAt ?? null];
  }));
  const before = await guards();
  const ledgers = await Promise.all(householdRows.map(async ({ $id }) => {
    const scope = [Query.equal("householdId", $id)];
    const [memberships, expenses, settlements, carried] = await Promise.all([
      tables.listRows("memberships", scope),
      tables.listRows("expenses", scope),
      tables.listRows("settlements", scope),
      tables.listRows("carried_expense_balances", scope),
    ]);
    const sheet = calculateHouseholdBalances(
      householdId($id),
      memberships.map(mapMembership),
      expenses.map(mapExpense).map(toBalanceExpense),
      settlements.map(mapSettlement),
      carried.map((row) => ({ memberId: userId(String(row.memberId)), amount: BigInt(String(row.amountPoisha)) })),
    );
    return [$id, sheet.balances.map(({ memberId, balance }) => [memberId, balance])] as const;
  }));
  const [householdExpired, personalExpired, carryRows, marker] = await Promise.all([
    tables.listRows("expenses", [Query.lessThan("expenseDate", cutoff), Query.select(["$id"])]),
    tables.listRows("personal_expenses", [Query.lessThan("expenseDate", cutoff), Query.select(["$id"])]),
    tables.listRows("carried_expense_balances", [Query.select(["$id"])]),
    tables.getRow("coordination_guards", guardRowId("maintenance:cursor:expense-cutoff")),
  ]);
  const after = await guards();
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    throw new Error("Financial data changed during the read. Repeat the check outside a cleanup pass.");
  }
  const digest = createHash("sha256").update(JSON.stringify(ledgers.sort(([a], [b]) => a.localeCompare(b)))).digest("hex");
  const compareIndex = process.argv.indexOf("--expect-digest");
  const expected = compareIndex >= 0 ? process.argv[compareIndex + 1] : undefined;
  if (compareIndex >= 0 && (!expected || !/^[a-f0-9]{64}$/.test(expected))) {
    throw new Error("A SHA-256 digest is required after --expect-digest.");
  }
  const complete = householdExpired.length === 0 && personalExpired.length === 0 && marker?.ownerValue === cutoff;
  console.log(JSON.stringify({
    cutoff,
    households: householdRows.length,
    expiredHousehold: householdExpired.length,
    expiredPersonal: personalExpired.length,
    carriedRows: carryRows.length,
    complete,
    digest,
    ...(expected ? { balanceMatch: expected === digest } : {}),
  }, null, 2));
  if ((expected && expected !== digest) || (process.argv.includes("--expect-clean") && !complete)) process.exitCode = 1;
}

main().catch(() => {
  console.error("Read-only reconciliation could not establish a stable ledger. Check provider access, wait for in-flight work to finish, and retry.");
  process.exitCode = 1;
});
