import { ApplicationError } from "@/application/errors/application-error";
import type { CarriedExpenseBalance } from "@/domain/balances/balance-types";
import { userId } from "@/domain/shared/identifiers";
import type { CarriedExpenseBalanceRecord } from "./records";

export function fromCarriedExpenseBalances(record: CarriedExpenseBalanceRecord | undefined): readonly CarriedExpenseBalance[] {
  if (!record) return [];
  return record.balances.map(({ memberId, amount }) => {
    if (typeof amount !== "string" || !/^-?\d+$/.test(amount)) {
      throw new ApplicationError("MALFORMED_PERSISTED_DATA", "Stored carried balances are invalid.");
    }
    return { memberId: userId(memberId), amount: BigInt(amount) };
  });
}
