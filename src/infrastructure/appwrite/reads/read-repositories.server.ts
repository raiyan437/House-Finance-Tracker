import "server-only";
import { Query } from "node-appwrite";
import { ApplicationError } from "@/application/errors/application-error";
import type {
  AuditEventRepository,
  CardRepository,
  CommandOutcomeRepository,
  ExpenseRepository,
  ExpenseCommentRepository,
  HouseholdRepository,
  JoinRequestRepository,
  MembershipRepository,
  ReceiptRepository,
  SettlementRepository,
  UserProfileRepository,
  NotificationRepository,
} from "@/application/repositories";
import type { Notification } from "@/domain/notifications/notification-types";
import type { CarriedExpenseBalance } from "@/domain/balances/balance-types";
import { expenseDateWindowAt } from "@/domain/dates/business-calendar";
import { toBalanceExpense } from "@/domain/records/domain-records";
import { assertCommandOutcome, type CommandOutcome } from "@/application/idempotency/command-idempotency";
import { commandOutcomeRowId, guardRowId } from "../ids";
import type { CardRemovalAction } from "@/domain/cards/card-lifecycle";
import type { UserId, CardId, ExpenseId, HouseholdId, JoinRequestId, ReceiptId, SettlementId, NotificationId } from "@/domain/shared/identifiers";
import { compareUserIds, userId, commandId } from "@/domain/shared/identifiers";
import { isoInstant, type IsoInstant } from "@/domain/shared/instant";
import {
  mapAuditEvent,
  mapCard,
  mapCurrentProfile,
  mapExpense,
  mapExpenseComment,
  mapHousehold,
  mapJoinRequest,
  mapMembership,
  mapPrivateExpenseCard,
  mapProfileDisplay,
  mapReceiptMetadata,
  mapSettlement,
  mapNotification,
} from "./mappers.server";
import { createTablesReader, type AppwriteRow, type TablesReader } from "./tables.server";

const TABLE = {
  profiles: "profiles",
  households: "households",
  memberships: "memberships",
  joinRequests: "join_requests",
  expenses: "expenses",
  carriedExpenseBalances: "carried_expense_balances",
  expenseCardPrivateDetails: "expense_card_private_details",
  settlements: "settlements",
  cards: "cards",
  receiptMetadata: "receipt_metadata",
  auditEvents: "audit_events",
  commandOutcomes: "command_outcomes",
  expenseComments: "expense_comments",
  notifications: "notifications",
  guards: "coordination_guards",
} as const;

/**
 * Authoritative pair identity for unordered Pending-settlement uniqueness.
 * The future command writer (R3) must persist exactly this derivation so the
 * read-side `findPendingForPair` keeps matching provider rows.
 */
export function settlementPairKey(householdIdValue: HouseholdId, first: UserId, second: UserId): string {
  const [lower, upper] = compareUserIds(first, second) <= 0 ? [first, second] : [second, first];
  return JSON.stringify([householdIdValue, lower, upper]);
}

class AppwriteUserProfileRepository implements UserProfileRepository {
  constructor(private readonly tables: TablesReader, private readonly actorId: UserId, private readonly actorEmail: string) {}
  /**
   * Full profile resolution is reserved for the authenticated actor: Appwrite
   * Auth owns every email, so no other member's contact-bearing profile exists
   * to return. Other members resolve exclusively through getByIds.
   */
  async getById(id: UserId) {
    if (id !== this.actorId) return undefined;
    const row = await this.tables.getRow(TABLE.profiles, id);
    return row ? mapCurrentProfile(row, this.actorEmail) : undefined;
  }
  async getByIds(ids: readonly UserId[]) {
    const uniqueIds = [...new Set(ids)];
    const rows = await Promise.all(uniqueIds.map(async (id) => ({ id, row: await this.tables.getRow(TABLE.profiles, id) })));
    return rows
      .filter((entry): entry is typeof entry & { row: AppwriteRow } => entry.row !== undefined)
      .map(({ row }) => {
        const display = mapProfileDisplay(row);
        return Object.freeze({ userId: display.userId, displayName: display.displayName });
      });
  }
  async create(): Promise<void> {
    throw new Error("Profile creation belongs to the idempotent authentication bootstrap, not the read plane.");
  }
}

class AppwriteHouseholdRepository implements HouseholdRepository {
  constructor(private readonly tables: TablesReader) {}
  async getById(id: HouseholdId) {
    const row = await this.tables.getRow(TABLE.households, id);
    if (!row || row.deletedAt) return undefined;
    return mapHousehold(row);
  }
  async findByCode(code: string) {
    const rows = await this.tables.listRows(TABLE.households, [Query.equal("code", code), Query.limit(2)]);
    const row = rows.find((candidate) => !candidate.deletedAt);
    return row ? mapHousehold(row) : undefined;
  }
  async create(): Promise<void> { throw new Error("Household writes are not part of the R1 read plane."); }
  async markDeleted(): Promise<void> { throw new Error("Household writes are not part of the R1 read plane."); }
}

class AppwriteMembershipRepository implements MembershipRepository {
  constructor(private readonly tables: TablesReader) {}
  async get(householdIdValue: HouseholdId, userIdValue: UserId) {
    const rows = await this.tables.listRows(TABLE.memberships, [Query.equal("householdId", householdIdValue), Query.equal("userId", userIdValue), Query.limit(2)]);
    const row = rows[0];
    return row ? mapMembership(row) : undefined;
  }
  async findActiveByUser(userIdValue: UserId) {
    const rows = await this.tables.listRows(TABLE.memberships, [Query.equal("userId", userIdValue), Query.equal("status", "active"), Query.limit(2)]);
    const row = rows[0];
    return row ? mapMembership(row) : undefined;
  }
  async listByHousehold(householdIdValue: HouseholdId) {
    const rows = await this.tables.listRows(TABLE.memberships, [Query.equal("householdId", householdIdValue)]);
    return rows.map(mapMembership);
  }
  async create(): Promise<void> { throw new Error("Membership writes are not part of the R1 read plane."); }
  async replace(): Promise<void> { throw new Error("Membership writes are not part of the R1 read plane."); }
}

class AppwriteJoinRequestRepository implements JoinRequestRepository {
  constructor(private readonly tables: TablesReader) {}
  async getById(id: JoinRequestId) {
    const row = await this.tables.getRow(TABLE.joinRequests, id);
    return row ? mapJoinRequest(row) : undefined;
  }
  async findPendingByUser(userIdValue: UserId) {
    const rows = await this.tables.listRows(TABLE.joinRequests, [Query.equal("userId", userIdValue), Query.equal("status", "pending"), Query.limit(2)]);
    const row = rows[0];
    return row ? mapJoinRequest(row) : undefined;
  }
  async listByHousehold(householdIdValue: HouseholdId) {
    const rows = await this.tables.listRows(TABLE.joinRequests, [Query.equal("householdId", householdIdValue)]);
    return rows.map(mapJoinRequest);
  }
  async create(): Promise<void> { throw new Error("Join-request writes are not part of the R1 read plane."); }
  async transition(): Promise<void> { throw new Error("Join-request writes are not part of the R1 read plane."); }
}

class AppwriteExpenseRepository implements ExpenseRepository {
  constructor(
    private readonly tables: TablesReader,
    private readonly now: () => IsoInstant,
  ) {}

  private window() {
    return expenseDateWindowAt(this.now());
  }

  private expenseQueries(householdIdValue: HouseholdId) {
    const window = this.window();
    return [
      Query.equal("householdId", String(householdIdValue)),
      Query.greaterThanEqual("expenseDate", window.earliestAllowedDate),
      Query.lessThanEqual("expenseDate", window.latestAllowedDate),
    ];
  }

  async getById(id: ExpenseId) {
    const row = await this.tables.getRow(TABLE.expenses, id);
    if (!row) return undefined;
    const window = this.window();
    if (String(row.expenseDate) < window.earliestAllowedDate || String(row.expenseDate) > window.latestAllowedDate) return undefined;
    return mapExpense(row);
  }
  async listHouseholdHistory(householdIdValue: HouseholdId) {
    const rows = await this.tables.listRows(TABLE.expenses, this.expenseQueries(householdIdValue));
    return rows
      .map(mapExpense)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }
  async listHouseholdDateRange(householdIdValue: HouseholdId, earliest: import("@/domain/dates/expense-date").ExpenseDate, latest: import("@/domain/dates/expense-date").ExpenseDate) {
    const window = this.window();
    const from = earliest > window.earliestAllowedDate ? earliest : window.earliestAllowedDate;
    const through = latest < window.latestAllowedDate ? latest : window.latestAllowedDate;
    if (from > through) return [];
    const rows = await this.tables.listRows(TABLE.expenses, [
      Query.equal("householdId", String(householdIdValue)),
      Query.greaterThanEqual("expenseDate", from),
      Query.lessThanEqual("expenseDate", through),
    ]);
    return rows.map(mapExpense).sort((left, right) => left.expenseDate.localeCompare(right.expenseDate));
  }
  async readHouseholdLedger(householdIdValue: HouseholdId) {
    const window = this.window();
    const scope = [Query.equal("householdId", String(householdIdValue))];
    const guardId = guardRowId(`financial:${householdIdValue}`);
    // Appwrite stages writes atomically. Separate read requests can straddle
    // that commit, so verify the guard version enclosing both table reads.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const before = await this.tables.getRow(TABLE.guards, guardId);
      const [expenseRows, carriedRows] = await Promise.all([
        this.tables.listRows(TABLE.expenses, scope),
        this.tables.listRows(TABLE.carriedExpenseBalances, scope),
      ]);
      const after = await this.tables.getRow(TABLE.guards, guardId);
      if (before?.version !== after?.version) continue;
      const carried: CarriedExpenseBalance[] = carriedRows.map((row) => {
        const raw = row.amountPoisha;
        if ((typeof raw !== "string" && typeof raw !== "number") || !/^-?\d+$/.test(String(raw))) {
          throw new ApplicationError("MALFORMED_PERSISTED_DATA", "Stored carried balances are invalid.", { store: TABLE.carriedExpenseBalances });
        }
        return { memberId: userId(String(row.memberId)), amount: BigInt(String(raw)) };
      });
      const ledger = expenseRows.map(mapExpense);
      return {
        expenses: ledger.filter(({ expenseDate }) => expenseDate >= window.earliestAllowedDate && expenseDate <= window.latestAllowedDate),
        balanceExpenses: ledger.map(toBalanceExpense),
        carried,
      };
    }
    throw new ApplicationError("PERSISTENCE_FAILURE", "Household balances changed while loading. Please try again.");
  }
  async listActiveForBalances(householdIdValue: HouseholdId) {
    const rows = await this.tables.listRows(TABLE.expenses, [Query.equal("householdId", String(householdIdValue))]);
    return rows.map(mapExpense).filter((expense) => !expense.deletedAt);
  }
  /** Owner-private by construction: a non-owner receives `undefined`, never row contents. */
  async getPrivateCardSnapshot(expenseIdValue: ExpenseId, ownerId: UserId) {
    const row = await this.tables.getRow(TABLE.expenseCardPrivateDetails, expenseIdValue);
    if (!row || row.ownerId !== ownerId) return undefined;
    return mapPrivateExpenseCard(row);
  }
}

class AppwriteExpenseCommentRepository implements ExpenseCommentRepository {
  constructor(private readonly tables: TablesReader) {}
  async listForExpense(id: ExpenseId) {
    const rows = await this.tables.listRows(TABLE.expenseComments, [Query.equal("expenseId", id), Query.orderAsc("createdAt"), Query.orderAsc("$id")]);
    return rows.map(mapExpenseComment);
  }
  async countForExpenses(_household: HouseholdId, ids: readonly ExpenseId[]) {
    const counts = new Map<ExpenseId, number>(ids.map((id) => [id, 0]));
    if (ids.length === 0) return counts;
    const rows = await this.tables.listRows(TABLE.expenseComments, [Query.equal("expenseId", ids.map(String))]);
    for (const row of rows) {
      const comment = mapExpenseComment(row);
      if (counts.has(comment.expenseId)) counts.set(comment.expenseId, (counts.get(comment.expenseId) ?? 0) + 1);
    }
    return counts;
  }
}

class AppwriteSettlementRepository implements SettlementRepository {
  constructor(private readonly tables: TablesReader) {}
  async getById(id: SettlementId) {
    const row = await this.tables.getRow(TABLE.settlements, id);
    return row ? mapSettlement(row) : undefined;
  }
  async listByHousehold(householdIdValue: HouseholdId) {
    const rows = await this.tables.listRows(TABLE.settlements, [Query.equal("householdId", householdIdValue)]);
    return rows
      .map(mapSettlement)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }
  async findPendingForPair(householdIdValue: HouseholdId, first: UserId, second: UserId) {
    const key = settlementPairKey(householdIdValue, first, second);
    const rows = await this.tables.listRows(TABLE.settlements, [Query.equal("householdId", householdIdValue), Query.equal("pairKey", key), Query.equal("status", "pending"), Query.limit(2)]);
    const row = rows[0];
    return row ? mapSettlement(row) : undefined;
  }
  async createPending(): Promise<void> { throw new Error("Settlement writes are not part of the R1 read plane."); }
  async transitionPending(): Promise<void> { throw new Error("Settlement writes are not part of the R1 read plane."); }
}

class AppwriteCardRepository implements CardRepository {
  constructor(private readonly tables: TablesReader) {}
  /** Owner-keyed: another user's card ID resolves to `undefined`, never to data. */
  async getOwned(cardIdValue: CardId, ownerId: UserId) {
    const row = await this.tables.getRow(TABLE.cards, cardIdValue);
    if (!row || row.ownerId !== ownerId) return undefined;
    return mapCard(row);
  }
  async listOwned(ownerId: UserId, includeArchived = false) {
    const rows = await this.tables.listRows(TABLE.cards, [Query.equal("ownerId", ownerId)]);
    return rows.map(mapCard).filter((card) => includeArchived || !card.archivedAt);
  }
  async getOwnedRemovalAction(cardIdValue: CardId, ownerId: UserId): Promise<CardRemovalAction | undefined> {
    const owned = await this.getOwned(cardIdValue, ownerId);
    if (!owned || owned.archivedAt) return undefined;
    const snapshots = await this.tables.listRows(TABLE.expenseCardPrivateDetails, [Query.equal("ownerId", ownerId)]);
    const referenced = snapshots.some((row) => row.cardId === cardIdValue);
    return referenced ? "archive" : "delete";
  }
  async create(): Promise<void> { throw new Error("Card writes are not part of the R1 read plane."); }
  async updateDetails(): Promise<void> { throw new Error("Card writes are not part of the R1 read plane."); }
  async archive(): Promise<void> { throw new Error("Card writes are not part of the R1 read plane."); }
  async deleteUnreferenced(): Promise<void> { throw new Error("Card writes are not part of the R1 read plane."); }
}

class AppwriteReceiptRepository implements ReceiptRepository {
  constructor(private readonly tables: TablesReader) {}
  async listForExpense(expenseIdValue: ExpenseId) {
    const rows = await this.tables.listRows(TABLE.receiptMetadata, [Query.equal("expenseId", expenseIdValue)]);
    return rows.map(mapReceiptMetadata);
  }
  async availableBytesByUploader(userIdValue: UserId) {
    const rows = await this.tables.listRows(TABLE.receiptMetadata, [Query.equal("uploaderId", userIdValue), Query.equal("contentState", "available")]);
    return rows.reduce((total, row) => total + mapReceiptMetadata(row).sizeBytes, 0);
  }
  async getMetadata(receiptIdValue: ReceiptId) {
    const row = await this.tables.getRow(TABLE.receiptMetadata, receiptIdValue);
    return row ? mapReceiptMetadata(row) : undefined;
  }
  async readContent(): Promise<never> {
    // Binary content intentionally does not exist in the R1 read plane; the
    // Storage proxy arrives with the R4 upload saga.
    throw new Error("Receipt binary reads arrive with the production storage slice.");
  }
  async create(): Promise<void> { throw new Error("Receipt writes are not part of the R1 read plane."); }
  async deleteContentAndMarkUserDeleted(): Promise<void> { throw new Error("Receipt writes are not part of the R1 read plane."); }
}

class AppwriteAuditEventRepository implements AuditEventRepository {
  constructor(private readonly tables: TablesReader) {}
  async append(): Promise<void> { throw new Error("Audit writes are not part of the R1 read plane."); }
  async listByHousehold(householdIdValue: HouseholdId) {
    const rows = await this.tables.listRows(TABLE.auditEvents, [Query.equal("householdId", householdIdValue)]);
    return rows.map(mapAuditEvent).sort((left, right) => left.occurredAt.localeCompare(right.occurredAt));
  }
}

class AppwriteCommandOutcomeRepository implements CommandOutcomeRepository {
  constructor(private readonly tables: TablesReader) {}
  /** Replay lookup by derived deterministic row id; digest verification is upstream. */
  async get(descriptor: Parameters<CommandOutcomeRepository["get"]>[0]): Promise<CommandOutcome | undefined> {
    const rowId = commandOutcomeRowId({
      actorId: String(descriptor.actorId),
      commandType: descriptor.commandType,
      commandId: String(descriptor.commandId),
    });
    const row = await this.tables.getRow(TABLE.commandOutcomes, rowId);
    if (!row) return undefined;
    const outcome = {
      actorId: userId(String(row.actorId)),
      commandType: row.commandType as Parameters<CommandOutcomeRepository["get"]>[0]["commandType"],
      commandId: commandId(String(row.commandId)),
      intentDigest: String(row.intentDigest),
      resourceId: String(row.resourceId),
      completedAt: isoInstant(String(row.completedAt)),
    } satisfies CommandOutcome;
    assertCommandOutcome(outcome);
    return Object.freeze(outcome);
  }
}

class AppwriteNotificationRepository implements NotificationRepository {
  constructor(private readonly tables: TablesReader, private readonly actorId: UserId) {}

  private async rows(cutoff: string, offset: number, limit: number): Promise<readonly Notification[]> {
    const rows = await this.tables.listRowsBounded(TABLE.notifications, [
      Query.equal("recipientUserId", String(this.actorId)),
      Query.greaterThanEqual("createdAt", cutoff),
      Query.orderDesc("createdAt"),
      Query.orderDesc("$id"),
      Query.offset(offset),
    ], limit);
    return rows.map(mapNotification);
  }

  async listLatestForRecipient(input: Parameters<NotificationRepository["listLatestForRecipient"]>[0]) {
    if (input.recipientUserId !== this.actorId) return [];
    return this.rows(input.cutoff, 0, input.limit);
  }

  async listPageForRecipient(input: Parameters<NotificationRepository["listPageForRecipient"]>[0]) {
    if (input.recipientUserId !== this.actorId) return [];
    return this.rows(input.cutoff, input.offset, input.limit);
  }

  async listUnreadForRecipient(input: Parameters<NotificationRepository["listUnreadForRecipient"]>[0]) {
    if (input.recipientUserId !== this.actorId) return [];
    const rows = await this.tables.listRowsBounded(TABLE.notifications, [
      Query.equal("recipientUserId", String(this.actorId)),
      Query.isNull("readAt"),
      Query.greaterThanEqual("createdAt", input.cutoff),
      Query.offset(input.offset ?? 0),
    ], input.limit ?? 5_000);
    return rows.map(mapNotification);
  }

  async getForRecipient(id: NotificationId, recipientUserId: UserId) {
    if (recipientUserId !== this.actorId) return undefined;
    const row = await this.tables.getRow(TABLE.notifications, String(id));
    if (!row || row.recipientUserId !== this.actorId) return undefined;
    return mapNotification(row);
  }
}
export interface AppwriteReadRepositories {
  readonly profiles: UserProfileRepository;
  readonly commandOutcomes: CommandOutcomeRepository;
  readonly households: HouseholdRepository;
  readonly memberships: MembershipRepository;
  readonly joinRequests: JoinRequestRepository;
  readonly expenses: ExpenseRepository;
  readonly expenseComments: ExpenseCommentRepository;
  readonly settlements: SettlementRepository;
  readonly cards: CardRepository;
  readonly receipts: ReceiptRepository;
  readonly auditEvents: AuditEventRepository;
  readonly notifications: NotificationRepository;
}

export interface AppwriteReadRepositoryOptions {
  readonly now?: () => IsoInstant;
}

export function createAppwriteReadRepositories(
  tables: TablesReader,
  actorId: UserId,
  actorEmail: string,
  options: AppwriteReadRepositoryOptions = {},
): AppwriteReadRepositories {
  const now = options.now ?? (() => isoInstant(new Date().toISOString()));
  return Object.freeze({
    commandOutcomes: new AppwriteCommandOutcomeRepository(tables),
    profiles: new AppwriteUserProfileRepository(tables, actorId, actorEmail),
    households: new AppwriteHouseholdRepository(tables),
    memberships: new AppwriteMembershipRepository(tables),
    joinRequests: new AppwriteJoinRequestRepository(tables),
    expenses: new AppwriteExpenseRepository(tables, now),
    expenseComments: new AppwriteExpenseCommentRepository(tables),
    settlements: new AppwriteSettlementRepository(tables),
    cards: new AppwriteCardRepository(tables),
    receipts: new AppwriteReceiptRepository(tables),
    auditEvents: new AppwriteAuditEventRepository(tables),
    notifications: new AppwriteNotificationRepository(tables, actorId),
  });
}

export { createTablesReader };
