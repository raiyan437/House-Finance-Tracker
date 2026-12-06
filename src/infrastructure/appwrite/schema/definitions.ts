import { MAX_AVATAR_BYTES } from "@/domain/profile/avatar-policy";

export type ColumnKind = "string" | "mediumtext" | "bigint" | "integer" | "datetime" | "boolean" | "enum";

export interface ColumnDefinition {
  readonly key: string;
  readonly kind: ColumnKind;
  readonly size?: number;
  readonly elements?: readonly string[];
  readonly required: boolean;
  readonly default?: string | number | boolean;
}

export interface IndexDefinition {
  readonly key: string;
  readonly type: "unique" | "key";
  readonly columns: readonly string[];
}

export interface TableDefinition {
  readonly id: string;
  readonly name: string;
  readonly columns: readonly ColumnDefinition[];
  readonly indexes: readonly IndexDefinition[];
}

export const DATABASE_ID = "hft";
export const DATABASE_NAME = "House Finance Tracker";

export const BUCKET_ID = "receipts";
export const RECEIPT_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const AVATAR_MAX_FILE_BYTES = MAX_AVATAR_BYTES;

export const MAINTENANCE_FUNCTION_ID = "maintenance";
export const MAINTENANCE_INTERVAL_MINUTES = 60;
export const MAINTENANCE_TIMEOUT_SECONDS = 300;
/**
 * V12 adds optional private Card data to Personal expenses. Older rows need
 * no backfill.
 */
export const SCHEMA_VERSION = 12;
export const SCHEMA_METADATA_ROW_ID = "active";
export const MANUAL_SOURCE_JSON_MAX_CHARACTERS = 4_194_303;
export const EXPENSE_ICON_CATEGORY_ELEMENTS = Object.freeze([
  "internet", "electricity", "gas", "groceries", "food", "entertainment",
  "cigarettes", "pets", "repairs", "housing", "loan", "others",
] as const);
export const SAFE_ENUM_ELEMENT_EXPANSIONS = Object.freeze([
  Object.freeze({
    tableId: "expenses",
    columnKey: "iconCategory",
    fromElements: Object.freeze(["internet", "gas", "groceries", "food", "entertainment", "cigarettes", "pets", "repairs", "housing", "others"]),
    toElements: EXPENSE_ICON_CATEGORY_ELEMENTS,
    schemaVersion: 9,
  }),
]);
export const SAFE_OPTIONAL_COLUMN_ADDITIONS = Object.freeze([
  Object.freeze({
    tableId: "expenses",
    columnKey: "manualSourceJson",
    kind: "mediumtext" as const,
    required: false as const,
    fromSchemaVersion: 9,
    toSchemaVersion: 10,
  }),
  Object.freeze({
    tableId: "personal_expenses",
    columnKey: "cardId",
    kind: "string" as const,
    required: false as const,
    fromSchemaVersion: 11,
    toSchemaVersion: 12,
  }),
  Object.freeze({
    tableId: "personal_expenses",
    columnKey: "cardSnapshotJson",
    kind: "mediumtext" as const,
    required: false as const,
    fromSchemaVersion: 11,
    toSchemaVersion: 12,
  }),
]);
export const PROFILE_DISPLAY_NAME_STORAGE_CAPACITY = 16_383;
export const HOUSEHOLD_NAME_STORAGE_CAPACITY = 16_383;
export const CARD_NAME_STORAGE_CAPACITY = 16_383;
export const EXPENSE_NAME_STORAGE_CAPACITY = 16_383;

/** Explicitly authorized non-destructive provider migrations only. */
export const SAFE_STRING_CAPACITY_INCREASES = Object.freeze([
  Object.freeze({
    tableId: "households",
    columnKey: "name",
    fromSize: 64,
    toSize: HOUSEHOLD_NAME_STORAGE_CAPACITY,
    schemaVersion: 3,
  }),
  Object.freeze({
    tableId: "cards",
    columnKey: "name",
    fromSize: 64,
    toSize: CARD_NAME_STORAGE_CAPACITY,
    schemaVersion: 4,
  }),
  Object.freeze({
    tableId: "expenses",
    columnKey: "name",
    fromSize: 64,
    toSize: EXPENSE_NAME_STORAGE_CAPACITY,
    schemaVersion: 4,
  }),
  Object.freeze({
    tableId: "profiles",
    columnKey: "displayName",
    fromSize: 64,
    toSize: PROFILE_DISPLAY_NAME_STORAGE_CAPACITY,
    schemaVersion: 5,
  }),
]);

function iso(key: string, required: boolean): ColumnDefinition {
  return { key, kind: "datetime", required };
}

function text(key: string, size: number, required: boolean): ColumnDefinition {
  return { key, kind: "string", size, required };
}

function enumeration(key: string, elements: readonly string[], required: boolean): ColumnDefinition {
  return { key, kind: "enum", elements, required };
}

function integer(key: string, required: boolean): ColumnDefinition {
  return { key, kind: "integer", required };
}

function bigInteger(key: string, required: boolean): ColumnDefinition {
  return { key, kind: "bigint", required };
}

const householdRef = text("householdId", 64, true);

export const TABLES: readonly TableDefinition[] = [
  {
    id: "profiles",
    name: "Profiles",
    columns: [
      text("displayName", PROFILE_DISPLAY_NAME_STORAGE_CAPACITY, true),
      text("avatarFileId", 64, false),
      iso("avatarUpdatedAt", false),
      integer("version", true),
      iso("createdAt", true),
      iso("updatedAt", true),
    ],
    indexes: [],
  },
  {
    id: "households",
    name: "Households",
    columns: [
      text("name", HOUSEHOLD_NAME_STORAGE_CAPACITY, true),
      text("code", 9, true),
      iso("deletedAt", false),
      text("deletedByUserId", 64, false),
      integer("version", true),
      iso("createdAt", true),
      iso("updatedAt", true),
    ],
    indexes: [{ key: "code_unique", type: "unique", columns: ["code"] }],
  },
  {
    id: "memberships",
    name: "Memberships",
    columns: [
      householdRef,
      text("userId", 64, true),
      enumeration("role", ["leader", "member"], true),
      enumeration("status", ["active", "former"], true),
      iso("joinedAt", true),
      iso("leftAt", false),
      iso("statusChangedAt", true),
      integer("version", true),
    ],
    indexes: [
      { key: "by_household_status", type: "key", columns: ["householdId", "status"] },
      { key: "by_user_status", type: "key", columns: ["userId", "status"] },
      { key: "by_household_user", type: "unique", columns: ["householdId", "userId"] },
    ],
  },
  {
    id: "join_requests",
    name: "Join Requests",
    columns: [
      householdRef,
      text("userId", 64, true),
      enumeration("status", ["pending", "accepted", "rejected", "cancelled", "household-closed"], true),
      text("requesterDisplayName", 64, false),
      iso("createdAt", true),
      iso("resolvedAt", false),
      text("resolvedByUserId", 64, false),
    ],
    indexes: [
      { key: "by_household_status", type: "key", columns: ["householdId", "status"] },
      { key: "by_user_status", type: "key", columns: ["userId", "status"] },
    ],
  },
  {
    id: "expenses",
    name: "Expenses",
    columns: [
      householdRef,
      text("expenseDate", 10, true),
      bigInteger("amountPoisha", true),
      text("payerId", 64, true),
      enumeration("splitMethod", ["equal", "amount", "percentage"], true),
      text("name", EXPENSE_NAME_STORAGE_CAPACITY, true),
      enumeration("iconCategory", EXPENSE_ICON_CATEGORY_ELEMENTS, false),
      enumeration("paymentMethod", ["cash", "card"], true),
      text("paymentRefJson", 512, true),
      text("allocationsJson", 1024, true),
      text("percentageEntriesJson", 1024, false),
      { key: "manualSourceJson", kind: "mediumtext", required: false },
      integer("revision", true),
      text("createdBy", 64, true),
      iso("createdAt", true),
      iso("updatedAt", true),
      iso("deletedAt", false),
      text("deletedByUserId", 64, false),
    ],
    indexes: [
      { key: "by_household_expense_date", type: "key", columns: ["householdId", "expenseDate"] },
      { key: "by_household_deleted", type: "key", columns: ["householdId", "deletedAt"] },
      { key: "retention_candidates", type: "key", columns: ["expenseDate"] },
    ],
  },
  {
    id: "personal_salaries",
    name: "Personal Salaries",
    columns: [
      text("ownerId", 64, true),
      text("month", 7, true),
      bigInteger("amountPoisha", false),
      integer("revision", true),
      iso("updatedAt", true),
    ],
    indexes: [{ key: "owner_month_unique", type: "unique", columns: ["ownerId", "month"] }],
  },
  {
    id: "personal_expenses",
    name: "Personal Expenses",
    columns: [
      text("ownerId", 64, true),
      text("expenseDate", 10, true),
      text("name", 120, true),
      bigInteger("amountPoisha", true),
      integer("revision", true),
      iso("createdAt", true),
      iso("updatedAt", true),
      iso("deletedAt", false),
      text("cardId", 36, false),
      { key: "cardSnapshotJson", kind: "mediumtext", required: false },
    ],
    indexes: [
      { key: "by_owner_date", type: "key", columns: ["ownerId", "expenseDate"] },
      { key: "by_owner_month_date", type: "key", columns: ["ownerId", "expenseDate", "deletedAt"] },
      { key: "retention_candidates", type: "key", columns: ["expenseDate"] },
      { key: "by_owner_card", type: "key", columns: ["ownerId", "cardId"] },
    ],
  },
  {
    id: "carried_expense_balances",
    name: "Carried Expense Balances",
    columns: [
      householdRef,
      text("memberId", 64, true),
      bigInteger("amountPoisha", true),
      iso("updatedAt", true),
    ],
    indexes: [
      { key: "household_member_unique", type: "unique", columns: ["householdId", "memberId"] },
      { key: "by_household", type: "key", columns: ["householdId"] },
    ],
  },
  {
    id: "expense_comments",
    name: "Expense Comments",
    columns: [
      householdRef,
      text("expenseId", 64, true),
      text("authorUserId", 64, true),
      text("body", 1000, true),
      iso("createdAt", true),
    ],
    indexes: [{ key: "by_expense_created", type: "key", columns: ["expenseId", "createdAt"] }],
  },
  {
    id: "expense_card_private_details",
    name: "Expense Card Private Details",
    columns: [
      text("ownerId", 64, true),
      text("cardId", 64, true),
      text("cardName", CARD_NAME_STORAGE_CAPACITY, false),
      text("snapshotJson", 2048, true),
      iso("createdAt", true),
    ],
    indexes: [{ key: "by_owner", type: "key", columns: ["ownerId"] }],
  },
  {
    id: "settlements",
    name: "Settlements",
    columns: [
      householdRef,
      text("senderId", 64, true),
      text("receiverId", 64, true),
      bigInteger("amountPoisha", true),
      bigInteger("originalAmountPoisha", true),
      enumeration("status", ["pending", "confirmed", "rejected", "cancelled"], true),
      text("pairKey", 140, true),
      text("recommendationDigest", 128, true),
      iso("resolvedAt", false),
      iso("createdAt", true),
    ],
    indexes: [
      { key: "by_household_status", type: "key", columns: ["householdId", "status"] },
      { key: "by_household_pair_status", type: "key", columns: ["householdId", "pairKey", "status"] },
    ],
  },
  {
    id: "cards",
    name: "Cards",
    columns: [
      text("ownerId", 64, true),
      text("name", CARD_NAME_STORAGE_CAPACITY, true),
      text("design", 32, true),
      enumeration("type", ["debit", "credit"], true),
      enumeration("status", ["active", "archived"], true),
      iso("archivedAt", false),
      integer("version", true),
      iso("createdAt", true),
      iso("updatedAt", true),
    ],
    indexes: [{ key: "by_owner_status", type: "key", columns: ["ownerId", "status"] }],
  },
  {
    id: "receipt_metadata",
    name: "Receipt Metadata",
    columns: [
      text("storageFileId", 64, true),
      text("uploaderId", 64, true),
      householdRef,
      text("expenseId", 64, true),
      enumeration("mimeType", ["image/jpeg", "image/png", "image/webp"], true),
      integer("sizeBytes", true),
      enumeration("contentState", ["available", "user-deleted", "retention-expired"], true),
      iso("contentRemovedAt", false),
      text("contentRemovedByUserId", 64, false),
      text("originalFilename", 200, false),
      text("checksum", 64, true),
      iso("createdAt", true),
    ],
    indexes: [
      { key: "by_expense_state", type: "key", columns: ["expenseId", "contentState"] },
      { key: "retention_candidates", type: "key", columns: ["contentState", "createdAt"] },
    ],
  },
  {
    id: "audit_events",
    name: "Audit Events",
    columns: [
      householdRef,
      text("aggregateType", 32, true),
      text("aggregateId", 64, true),
      text("actorId", 64, true),
      text("action", 48, true),
      text("changedFieldsJson", 512, true),
      iso("occurredAt", true),
    ],
    indexes: [
      { key: "by_household_occurred", type: "key", columns: ["householdId", "occurredAt"] },
      { key: "by_aggregate", type: "key", columns: ["aggregateType", "aggregateId"] },
    ],
  },
  {
    id: "command_outcomes",
    name: "Command Outcomes",
    columns: [
      text("actorId", 64, true),
      text("commandType", 32, true),
      text("commandId", 64, true),
      text("intentDigest", 80, true),
      text("resourceId", 64, true),
      iso("completedAt", true),
    ],
    indexes: [
      { key: "outcome_key_unique", type: "unique", columns: ["actorId", "commandType", "commandId"] },
      { key: "by_resource", type: "key", columns: ["resourceId"] },
    ],
  },
  {
    id: "notifications",
    name: "Notifications",
    columns: [
      text("recipientUserId", 64, true),
      text("householdId", 64, false),
      enumeration("scope", ["account", "household"], true),
      enumeration("type", ["join-request-received", "join-request-accepted", "join-request-rejected", "member-joined", "member-left-or-removed", "leadership-transferred", "household-renamed", "expense-created", "expense-materially-updated", "expense-deleted", "expense-comment-added", "receipt-added", "receipt-removed", "settlement-requested", "settlement-confirmed", "settlement-rejected", "settlement-cancelled"], true),
      text("title", 120, true),
      text("body", 240, true),
      text("entityType", 32, false),
      text("entityId", 64, false),
      iso("createdAt", true),
      iso("readAt", false),
    ],
    indexes: [
      { key: "by_recipient_created", type: "key", columns: ["recipientUserId", "createdAt"] },
      { key: "by_recipient_read", type: "key", columns: ["recipientUserId", "readAt"] },
      { key: "by_created", type: "key", columns: ["createdAt"] },
      { key: "by_entity", type: "key", columns: ["entityType", "entityId"] },
    ],
  },
  {
    id: "coordination_guards",
    name: "Coordination Guards",
    columns: [
      text("logicalKey", 160, true),
      text("ownerValue", 64, false),
      bigInteger("counter", true),
      integer("version", true),
      iso("createdAt", true),
    ],
    indexes: [{ key: "logical_key_unique", type: "unique", columns: ["logicalKey"] }],
  },
  {
    id: "receipt_reservations",
    name: "Receipt Reservations",
    columns: [
      text("uploaderId", 64, true),
      text("expenseId", 64, true),
      bigInteger("bytes", true),
      enumeration("state", ["reserved", "finalized", "released", "abandoned"], true),
      iso("expiresAt", true),
      iso("createdAt", true),
    ],
    indexes: [
      { key: "sweep_candidates", type: "key", columns: ["state", "expiresAt"] },
      { key: "by_uploader_state", type: "key", columns: ["uploaderId", "state"] },
      { key: "by_expense_state", type: "key", columns: ["expenseId", "state"] },
    ],
  },
  {
    id: "schema_metadata",
    name: "Schema Metadata",
    columns: [integer("version", true), iso("appliedAt", true)],
    indexes: [],
  },
];

export interface BucketDefinition {
  readonly id: string;
  readonly name: string;
  readonly fileSecurity: boolean;
  readonly allowedExtensions: readonly string[];
  readonly maxFileSizeBytes: number;
  readonly encryption: boolean;
  readonly antivirus: boolean;
}

export const BUCKET: BucketDefinition = {
  id: BUCKET_ID,
  name: "Receipt binaries",
  fileSecurity: true,
  allowedExtensions: ["jpg", "jpeg", "png", "webp"],
  maxFileSizeBytes: RECEIPT_MAX_FILE_BYTES,
  encryption: true,
  antivirus: false,
};

export interface FunctionDefinitionSkeleton {
  readonly id: string;
  readonly name: string;
  readonly runtime: string;
  readonly execute: readonly string[];
  readonly intervalMinutes: number;
  readonly timeoutSeconds: number;
  readonly logging: boolean;
}

export const MAINTENANCE_FUNCTION: FunctionDefinitionSkeleton = {
  id: MAINTENANCE_FUNCTION_ID,
  name: "Maintenance worker",
  runtime: "node-22",
  execute: [],
  intervalMinutes: MAINTENANCE_INTERVAL_MINUTES,
  timeoutSeconds: MAINTENANCE_TIMEOUT_SECONDS,
  logging: true,
};

export function tableById(id: string): TableDefinition | undefined {
  return TABLES.find((table) => table.id === id);
}
