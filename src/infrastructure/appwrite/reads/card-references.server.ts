import "server-only";

import { Query } from "node-appwrite";
import type { CardId, UserId } from "@/domain/shared/identifiers";
import type { TablesReader } from "./tables.server";

export async function hasExpenseCardReference(tables: TablesReader, ownerId: UserId, cardId: CardId): Promise<boolean> {
  const snapshots = await tables.listRows("expense_card_private_details", [Query.equal("ownerId", ownerId)]);
  if (snapshots.some((row) => row.ownerId === ownerId && row.cardId === cardId)) return true;
  const [personal] = await tables.listRowsBounded("personal_expenses", [
    Query.equal("ownerId", ownerId), Query.equal("cardId", cardId), Query.select(["ownerId", "cardId"]),
  ], 1);
  return personal?.ownerId === ownerId && personal.cardId === cardId;
}
