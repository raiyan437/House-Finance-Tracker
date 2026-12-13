import { createHash, randomUUID } from "node:crypto";
import { Client, Query, Storage, TablesDB } from "node-appwrite";

const DATABASE_ID = "hft";
const BUCKET_ID = "receipts";
const PAGE_SIZE = 25;
const WORK_BUDGET_MS = 240_000;
const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;
const LEASE_MS = 5 * 60 * 1000;
const WARNING_BYTES = 800_000_000;
const RECEIPT_STORAGE_PREFIX = "receipt_";
const AVATAR_STORAGE_PREFIX = "avatar_";
const TABLE = {
  profiles: "profiles",
  memberships: "memberships",
  expenses: "expenses",
  personalExpenses: "personal_expenses",
  salaries: "personal_salaries",
  carriedExpenseBalances: "carried_expense_balances",
  comments: "expense_comments",
  privateCardDetails: "expense_card_private_details",
  audits: "audit_events",
  outcomes: "command_outcomes",
  receipts: "receipt_metadata",
  reservations: "receipt_reservations",
  guards: "coordination_guards",
  notifications: "notifications",
};
const MAX_SAFE_POISHA = BigInt(Number.MAX_SAFE_INTEGER);

function derivedId(prefix, logicalKey) {
  return `${prefix}${createHash("sha256").update(logicalKey).digest("hex").slice(0, 34)}`;
}

function guardId(logicalKey) {
  return derivedId("g_", logicalKey);
}

function storageIdFromReservation(reservationId) {
  if (/^q_[a-f0-9]{34}$/.test(reservationId)) return `f_${reservationId.slice(2)}`;
  return reservationId.startsWith("q_") ? `${RECEIPT_STORAGE_PREFIX}${reservationId.slice(2)}` : undefined;
}

function metadataIdFromStorage(fileId) {
  return fileId.startsWith(RECEIPT_STORAGE_PREFIX) ? `r_${fileId.slice(RECEIPT_STORAGE_PREFIX.length)}` : undefined;
}

function reservationIdFromStorage(fileId) {
  return fileId.startsWith(RECEIPT_STORAGE_PREFIX) ? `q_${fileId.slice(RECEIPT_STORAGE_PREFIX.length)}` : undefined;
}

function isReceiptStorageId(fileId) {
  return fileId.startsWith(RECEIPT_STORAGE_PREFIX) && fileId.length > RECEIPT_STORAGE_PREFIX.length;
}

function receiptFileId(metadata) {
  const fileId = String(metadata.storageFileId);
  // Before avatars were introduced, receipt files and metadata had the same
  // 34-character command digest under f_ and r_ prefixes.
  if ((isReceiptStorageId(fileId) && metadataIdFromStorage(fileId) === metadata.$id) ||
      (/^f_[a-f0-9]{34}$/.test(fileId) && metadata.$id === `r_${fileId.slice(2)}`)) {
    return fileId;
  }
  throw new Error("Receipt metadata references an unsupported Storage identifier.");
}

function isAvatarStorageId(fileId) {
  return fileId.startsWith(AVATAR_STORAGE_PREFIX) && fileId.length > AVATAR_STORAGE_PREFIX.length;
}

function retainedCalendarCutoff(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const retainedMonthIndex = year * 12 + (month - 1) - 2;
  const cutoffYear = Math.floor(retainedMonthIndex / 12);
  const cutoffMonth = retainedMonthIndex % 12;
  // Dhaka is UTC+06 year-round, so local midnight is 18:00Z on the prior day.
  return new Date(Date.UTC(cutoffYear, cutoffMonth, 1, -6)).toISOString();
}

export function retainedExpenseDateCutoff(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const retainedMonthIndex = year * 12 + (month - 1) - 2;
  const cutoffYear = Math.floor(retainedMonthIndex / 12);
  const cutoffMonth = retainedMonthIndex % 12;
  return `${cutoffYear}-${String(cutoffMonth + 1).padStart(2, "0")}-01`;
}

function isNotFound(error) {
  return Number(error?.code) === 404;
}

async function optional(run) {
  try {
    return await run();
  } catch (error) {
    if (isNotFound(error) && ["row_not_found", "document_not_found"].includes(error.type)) return undefined;
    throw error;
  }
}

async function transaction(tables, work) {
  const created = await tables.createTransaction({ ttl: 60 });
  try {
    const value = await work(String(created.$id));
    await tables.updateTransaction({ transactionId: String(created.$id), commit: true });
    return value;
  } catch (error) {
    await tables.updateTransaction({ transactionId: String(created.$id), rollback: true }).catch(() => undefined);
    throw error;
  }
}

async function acquireLease(tables, nowMs, runId) {
  const logicalKey = "maintenance:lease";
  const rowId = guardId(logicalKey);
  return transaction(tables, async (transactionId) => {
    const row = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId, transactionId }));
    if (row && Number(row.counter) > nowMs) return false;
    const data = row
      ? { ownerValue: runId, counter: nowMs + LEASE_MS, version: Number(row.version) + 1 }
      : { logicalKey, ownerValue: runId, counter: nowMs + LEASE_MS, version: 1, createdAt: new Date(nowMs).toISOString() };
    if (row) await tables.updateRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId, data, transactionId });
    else await tables.createRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId, data, transactionId });
    return true;
  });
}

async function releaseLease(tables, runId) {
  const logicalKey = "maintenance:lease";
  const rowId = guardId(logicalKey);
  await transaction(tables, async (transactionId) => {
    const row = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId, transactionId }));
    if (!row || row.ownerValue !== runId) return;
    await tables.updateRow({
      databaseId: DATABASE_ID,
      tableId: TABLE.guards,
      rowId,
      data: { ownerValue: null, counter: 0, version: Number(row.version) + 1 },
      transactionId,
    });
  });
}

async function cursor(tables, stage) {
  const row = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId: guardId(`maintenance:cursor:${stage}`) }));
  return typeof row?.ownerValue === "string" && row.ownerValue ? row.ownerValue : undefined;
}

async function saveCursor(tables, stage, value, now) {
  const logicalKey = `maintenance:cursor:${stage}`;
  const rowId = guardId(logicalKey);
  const row = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId }));
  if ((row?.ownerValue ?? null) === (value ?? null)) return;
  const data = row
    ? { ownerValue: value ?? null, version: Number(row.version) + 1 }
    : { logicalKey, ownerValue: value ?? null, counter: 0, version: 1, createdAt: now };
  if (row) await tables.updateRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId, data });
  else await tables.createRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId, data });
}

function afterRowId(queries, previous) {
  // Compare the ID value directly so the checkpoint survives deletion of its row.
  return previous ? [...queries, Query.greaterThan("$id", previous)] : queries;
}

async function resumeScan(read, queries, previous) {
  if (!previous) return { page: await read(queries), previous };
  try {
    return { page: await read([...queries, Query.cursorAfter(previous)]), previous };
  } catch (error) {
    if (error?.type !== "general_cursor_not_found") throw error;
    return { page: await read(queries), previous: undefined };
  }
}

async function counterValue(tables, transactionId, logicalKey) {
  const rowId = guardId(logicalKey);
  const row = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId, transactionId }));
  if (row && (row.logicalKey !== logicalKey || !Number.isSafeInteger(row.counter) || row.counter < 0 ||
      !Number.isSafeInteger(row.version) || row.version < 0)) throw new Error("Invalid receipt counter.");
  return { row, rowId, value: row ? Number(row.counter) : 0 };
}

async function writeCounter(tables, transactionId, logicalKey, value, now) {
  const current = await counterValue(tables, transactionId, logicalKey);
  if (!Number.isSafeInteger(value)) throw new Error("Invalid receipt usage.");
  const safe = Math.max(0, value);
  if (current.row) {
    await tables.updateRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId: current.rowId, data: { counter: safe, version: Number(current.row.version) + 1 }, transactionId });
  } else {
    await tables.createRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId: current.rowId, data: { logicalKey, ownerValue: null, counter: safe, version: 1, createdAt: now }, transactionId });
  }
}

async function releaseReceiptCapacity(tables, transactionId, receipt, now) {
  const keys = [
    `receipt-count:${receipt.expenseId}`,
    `receipt-uploader-bytes:${receipt.uploaderId}`,
    "receipt-project-bytes",
  ];
  const deltas = [1, Number(receipt.sizeBytes), Number(receipt.sizeBytes)];
  for (let index = 0; index < keys.length; index += 1) {
    const current = await counterValue(tables, transactionId, keys[index]);
    await writeCounter(tables, transactionId, keys[index], current.value - deltas[index], now);
  }
}

async function stageCleanup(tables, transactionId, receipt, now) {
  const logicalKey = `receipt-cleanup:${receipt.$id}`;
  const rowId = guardId(logicalKey);
  const fileId = receiptFileId(receipt);
  await tables.createRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId, transactionId,
    data: { logicalKey, ownerValue: fileId, counter: receipt.sizeBytes, version: 1, createdAt: now } });
}

async function finishCleanup(tables, storage, receiptId) {
  const logicalKey = `receipt-cleanup:${receiptId}`;
  const rowId = guardId(logicalKey);
  const key = { databaseId: DATABASE_ID, tableId: TABLE.guards, rowId };
  const marker = await optional(() => tables.getRow(key));
  if (!marker) return;
  const fileId = receiptFileId({ $id: receiptId, storageFileId: marker.ownerValue });
  if (marker.logicalKey !== logicalKey || (isReceiptStorageId(fileId) && metadataIdFromStorage(fileId) !== receiptId)) {
    throw new Error("Invalid receipt cleanup identity.");
  }
  await storage.deleteFile({ bucketId: BUCKET_ID, fileId }).catch(error => {
    if (!isNotFound(error) || error.type !== "storage_file_not_found") throw error;
  });
  await transaction(tables, async transactionId => {
    const current = await optional(() => tables.getRow({ ...key, transactionId }));
    if (current?.logicalKey === logicalKey && current.ownerValue === fileId) await tables.deleteRow({ ...key, transactionId });
  });
}

async function resumeCleanup(tables, storage, withinBudget) {
  const pending = await tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.guards,
    queries: [Query.startsWith("logicalKey", "receipt-cleanup:"), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)] });
  for (const marker of pending.rows) {
    if (!withinBudget()) break;
    await finishCleanup(tables, storage, marker.logicalKey.slice("receipt-cleanup:".length));
  }
}

async function retentionStage({ tables, storage, now, cutoff, withinBudget }) {
  const previous = await cursor(tables, "retention");
  const queries = [Query.equal("contentState", "available"), Query.lessThan("createdAt", cutoff), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)];
  const page = await tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.receipts, queries: afterRowId(queries, previous) });
  let processed = 0;
  let lastCursor = previous;
  let completedPage = true;
  for (const candidate of page.rows) {
    if (!withinBudget()) {
      completedPage = false;
      break;
    }
    const current = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.receipts, rowId: candidate.$id }));
    if (current && current.contentState === "available" && Date.parse(current.createdAt) < Date.parse(cutoff)) {
      await transaction(tables, async (transactionId) => {
        const locked = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.receipts, rowId: current.$id, transactionId }));
        if (!locked || locked.contentState !== "available" || Date.parse(locked.createdAt) >= Date.parse(cutoff)) return;
        await tables.updateRow({ databaseId: DATABASE_ID, tableId: TABLE.receipts, rowId: current.$id, data: { contentState: "retention-expired", contentRemovedAt: now, contentRemovedByUserId: null }, transactionId });
        await releaseReceiptCapacity(tables, transactionId, locked, now);
        await stageCleanup(tables, transactionId, locked, now);
      });
      await finishCleanup(tables, storage, current.$id);
      processed += 1;
    }
    lastCursor = String(candidate.$id);
  }
  const next = completedPage && page.rows.length < PAGE_SIZE ? undefined : lastCursor;
  await saveCursor(tables, "retention", next, now);
  return processed;
}

async function notificationRetentionStage({ tables, now, cutoff, withinBudget }) {
  const previous = await cursor(tables, "notifications");
  const queries = [Query.lessThan("createdAt", cutoff), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)];
  const page = await tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.notifications, queries: afterRowId(queries, previous) });
  let removed = 0;
  let lastCursor = previous;
  let completedPage = true;
  for (const candidate of page.rows) {
    if (!withinBudget()) {
      completedPage = false;
      break;
    }
    const didRemove = await transaction(tables, async (transactionId) => {
      const current = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.notifications, rowId: candidate.$id, transactionId }));
      if (!current || Date.parse(current.createdAt) >= Date.parse(cutoff)) return false;
      await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE.notifications, rowId: candidate.$id, transactionId });
      return true;
    });
    if (didRemove) removed += 1;
    lastCursor = String(candidate.$id);
  }
  const next = completedPage && page.rows.length < PAGE_SIZE ? undefined : lastCursor;
  await saveCursor(tables, "notifications", next, now);
  return removed;
}

function parsePoisha(value, { positive = false } = {}) {
  if ((typeof value !== "string" && typeof value !== "number" && typeof value !== "bigint") ||
      (typeof value === "number" && !Number.isSafeInteger(value)) || !/^-?\d+$/.test(String(value))) {
    throw new Error("An expired Expense contains invalid poisha data; retention stopped safely.");
  }
  const parsed = BigInt(String(value));
  if (parsed < -MAX_SAFE_POISHA || parsed > MAX_SAFE_POISHA || (positive && parsed <= 0n)) {
    throw new Error("An expired Expense contains out-of-range poisha data; retention stopped safely.");
  }
  return parsed;
}

function expenseContribution(expense) {
  const amount = parsePoisha(expense.amountPoisha, { positive: true });
  let allocations;
  try {
    allocations = JSON.parse(String(expense.allocationsJson));
  } catch {
    throw new Error("An expired Expense allocation cannot be read; retention stopped safely.");
  }
  if (!Array.isArray(allocations) || allocations.length === 0) {
    throw new Error("An expired Expense allocation is empty; retention stopped safely.");
  }
  const contribution = new Map([[String(expense.payerId), amount]]);
  const seen = new Set();
  let allocated = 0n;
  for (const item of allocations) {
    if (!item || typeof item.participantId !== "string" || !item.participantId || seen.has(item.participantId)) {
      throw new Error("An expired Expense allocation is malformed; retention stopped safely.");
    }
    const share = parsePoisha(item.sharePoisha);
    if (share < 0n) throw new Error("An expired Expense has a negative member allocation; retention stopped safely.");
    seen.add(item.participantId);
    allocated += share;
    contribution.set(item.participantId, (contribution.get(item.participantId) ?? 0n) - share);
  }
  if (allocated !== amount) throw new Error("An expired Expense allocation does not match its amount; retention stopped safely.");
  return contribution;
}

function assertZeroSum(values, message) {
  let total = 0n;
  for (const value of values.values()) {
    if (value < -MAX_SAFE_POISHA || value > MAX_SAFE_POISHA) throw new Error("A carried balance exceeds the safe poisha range; retention stopped safely.");
    total += value;
  }
  if (total !== 0n) throw new Error(message);
}

function sameAmounts(left, right) {
  const memberIds = new Set([...left.keys(), ...right.keys()]);
  for (const memberId of memberIds) if ((left.get(memberId) ?? 0n) !== (right.get(memberId) ?? 0n)) return false;
  return true;
}

function membershipRowId(householdId, memberId) {
  return derivedId("m_", JSON.stringify([householdId, memberId]));
}

function carriedRowId(householdId, memberId) {
  return derivedId("b_", JSON.stringify([householdId, memberId]));
}

async function touchFinancialGuard(tables, transactionId, householdId, now) {
  const logicalKey = `financial:${householdId}`;
  const rowId = guardId(logicalKey);
  const row = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.guards, rowId, transactionId }));
  if (!row) {
    await tables.createRow({
      databaseId: DATABASE_ID, tableId: TABLE.guards, rowId,
      data: { logicalKey, ownerValue: null, counter: 1, version: 1, createdAt: now }, transactionId,
    });
    return;
  }
  if (row.logicalKey !== logicalKey || !Number.isSafeInteger(Number(row.version)) || !Number.isSafeInteger(Number(row.counter))) {
    throw new Error("The Household financial guard is invalid; retention stopped safely.");
  }
  await tables.updateRow({
    databaseId: DATABASE_ID, tableId: TABLE.guards, rowId,
    data: { counter: Number(row.counter) + 1, version: Number(row.version) + 1 }, transactionId,
  });
}

async function expiredExpenseInTransaction(tables, transactionId, expenseId, cutoffDate, householdId) {
  const row = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.expenses, rowId: expenseId, transactionId }));
  if (!row || String(row.expenseDate) >= cutoffDate || (householdId && String(row.householdId) !== householdId)) return undefined;
  return row;
}

async function deleteLinkedRows({ tables, expenseId, householdId, cutoffDate, tableId, queries, matches, withinBudget, now, pageSize = PAGE_SIZE, deferOnEmpty = false }) {
  for (;;) {
    if (!withinBudget()) return "budget";
    const page = await tables.listRows({
      databaseId: DATABASE_ID,
      tableId,
      queries: [...queries, Query.orderAsc("$id"), Query.limit(pageSize)],
    });
    if (page.rows.length === 0) return "complete";
    const didDelete = await transaction(tables, async (transactionId) => {
      const expense = await expiredExpenseInTransaction(tables, transactionId, expenseId, cutoffDate, householdId);
      if (!expense) return false;
      await touchFinancialGuard(tables, transactionId, householdId, now);
      let removed = 0;
      for (const candidate of page.rows) {
        const current = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId, rowId: String(candidate.$id), transactionId }));
        if (!current || !matches(current)) continue;
        await tables.deleteRow({ databaseId: DATABASE_ID, tableId, rowId: String(current.$id), transactionId });
        removed += 1;
      }
      return removed;
    });
    if (didDelete === false) return "stale";
    if (didDelete === 0) {
      if (deferOnEmpty) return "deferred";
      throw new Error(`Linked ${tableId} rows could not be safely removed for an expired Expense.`);
    }
  }
}

async function deleteOneLinkedRow({ tables, expenseId, householdId, cutoffDate, tableId, rowId, withinBudget, now }) {
  if (!withinBudget()) return "budget";
  return transaction(tables, async (transactionId) => {
    const expense = await expiredExpenseInTransaction(tables, transactionId, expenseId, cutoffDate, householdId);
    if (!expense) return "stale";
    await touchFinancialGuard(tables, transactionId, householdId, now);
    const row = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId, rowId, transactionId }));
    if (!row) return "complete";
    await tables.deleteRow({ databaseId: DATABASE_ID, tableId, rowId, transactionId });
    return "complete";
  });
}

async function receiptDependents({ tables, expenseId, householdId, receiptId, cutoffDate, withinBudget, now }) {
  const related = [
    { tableId: TABLE.audits, queries: [Query.equal("aggregateType", "receipt"), Query.equal("aggregateId", receiptId)], matches: (row) => row.aggregateType === "receipt" && String(row.aggregateId) === receiptId },
    { tableId: TABLE.notifications, queries: [Query.equal("entityType", "receipt"), Query.equal("entityId", receiptId)], matches: (row) => row.entityType === "receipt" && String(row.entityId) === receiptId },
    { tableId: TABLE.outcomes, queries: [Query.equal("resourceId", receiptId)], matches: (row) => String(row.resourceId) === receiptId },
  ];
  for (const item of related) {
    const result = await deleteLinkedRows({ tables, expenseId, householdId, cutoffDate, ...item, withinBudget, now });
    if (result !== "complete") return result;
  }
  return "complete";
}

async function deleteReceiptRowsForExpense({ tables, storage, expenseId, householdId, cutoffDate, now, withinBudget }) {
  for (;;) {
    if (!withinBudget()) return "budget";
    const page = await tables.listRows({
      databaseId: DATABASE_ID, tableId: TABLE.receipts,
      queries: [Query.equal("expenseId", expenseId), Query.orderAsc("$id"), Query.limit(10)],
    });
    if (page.rows.length === 0) return "complete";
    for (const candidate of page.rows) {
      if (!withinBudget()) return "budget";
      const receiptId = String(candidate.$id);
      const metadata = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.receipts, rowId: receiptId }));
      if (!metadata || String(metadata.expenseId) !== expenseId) continue;
      await finishCleanup(tables, storage, receiptId);
      const dependents = await receiptDependents({ tables, expenseId, householdId, receiptId, cutoffDate, withinBudget, now });
      if (dependents !== "complete") return dependents;
      const stillExpired = await transaction(tables, async (transactionId) => {
        const expense = await expiredExpenseInTransaction(tables, transactionId, expenseId, cutoffDate, householdId);
        if (!expense) return false;
        await touchFinancialGuard(tables, transactionId, householdId, now);
        const current = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.receipts, rowId: receiptId, transactionId }));
        if (!current || String(current.expenseId) !== expenseId) return true;
        if (current.contentState === "available") {
          await releaseReceiptCapacity(tables, transactionId, current, now);
          await stageCleanup(tables, transactionId, current, now);
        }
        await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE.receipts, rowId: receiptId, transactionId });
        return true;
      });
      if (!stillExpired) return "stale";
      await finishCleanup(tables, storage, receiptId);
    }
  }
}

async function hasReservedReceiptUpload(tables, expenseId) {
  const rows = await tables.listRows({
    databaseId: DATABASE_ID, tableId: TABLE.reservations,
    queries: [Query.equal("expenseId", expenseId), Query.equal("state", "reserved"), Query.limit(10)],
  });
  return rows.rows.length > 0;
}

async function deleteCommentRowsForExpense({ tables, expenseId, householdId, cutoffDate, now, withinBudget }) {
  for (;;) {
    if (!withinBudget()) return "budget";
    const page = await tables.listRows({
      databaseId: DATABASE_ID, tableId: TABLE.comments,
      queries: [Query.equal("expenseId", expenseId), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)],
    });
    if (page.rows.length === 0) return "complete";
    for (const comment of page.rows) {
      const outcomes = await deleteLinkedRows({
        tables, expenseId, householdId, cutoffDate, tableId: TABLE.outcomes,
        queries: [Query.equal("resourceId", String(comment.$id))],
        matches: (row) => String(row.resourceId) === String(comment.$id), withinBudget, now,
      });
      if (outcomes !== "complete") return outcomes;
    }
    const removed = await transaction(tables, async (transactionId) => {
      const expense = await expiredExpenseInTransaction(tables, transactionId, expenseId, cutoffDate, householdId);
      if (!expense) return false;
      await touchFinancialGuard(tables, transactionId, householdId, now);
      let count = 0;
      for (const candidate of page.rows) {
        const current = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.comments, rowId: String(candidate.$id), transactionId }));
        if (!current || String(current.expenseId) !== expenseId) continue;
        await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE.comments, rowId: String(current.$id), transactionId });
        count += 1;
      }
      return count;
    });
    if (removed === false) return "stale";
    if (removed === 0) throw new Error("Linked Expense comments could not be safely removed.");
  }
}

async function cleanupExpenseDependents({ tables, storage, expenseId, householdId, cutoffDate, now, withinBudget }) {
  if (await hasReservedReceiptUpload(tables, expenseId)) return "deferred";
  const commentRows = await deleteCommentRowsForExpense({ tables, expenseId, householdId, cutoffDate, now, withinBudget });
  if (commentRows !== "complete") return commentRows;

  const receipts = await deleteReceiptRowsForExpense({ tables, storage, expenseId, householdId, cutoffDate, now, withinBudget });
  if (receipts !== "complete") return receipts;

  const reservations = await deleteLinkedRows({
    tables, expenseId, householdId, cutoffDate, tableId: TABLE.reservations,
    queries: [Query.equal("expenseId", expenseId)],
    matches: (row) => String(row.expenseId) === expenseId && row.state !== "reserved", withinBudget, now, deferOnEmpty: true,
  });
  if (reservations !== "complete") return reservations === "stale" || reservations === "deferred" ? "deferred" : reservations;

  const card = await deleteOneLinkedRow({ tables, expenseId, householdId, cutoffDate, tableId: TABLE.privateCardDetails, rowId: expenseId, withinBudget, now });
  if (card !== "complete") return card;

  const linked = [
    { tableId: TABLE.audits, queries: [Query.equal("aggregateType", "expense"), Query.equal("aggregateId", expenseId)], matches: (row) => row.aggregateType === "expense" && String(row.aggregateId) === expenseId },
    { tableId: TABLE.outcomes, queries: [Query.equal("resourceId", expenseId)], matches: (row) => String(row.resourceId) === expenseId },
    { tableId: TABLE.notifications, queries: [Query.equal("entityType", "expense"), Query.equal("entityId", expenseId)], matches: (row) => row.entityType === "expense" && String(row.entityId) === expenseId },
  ];
  for (const item of linked) {
    const result = await deleteLinkedRows({ tables, expenseId, householdId, cutoffDate, ...item, withinBudget, now });
    if (result !== "complete") return result;
  }
  return "complete";
}

async function verifyHistoricalMembers(tables, householdId, members, transactionId) {
  for (const memberId of members) {
    const rowId = membershipRowId(householdId, memberId);
    const row = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.memberships, rowId, transactionId }));
    if (!row || row.householdId !== householdId || row.userId !== memberId || !["active", "former"].includes(row.status)) {
      throw new Error("An expired Expense or carry row references an unknown Household member; retention stopped safely.");
    }
  }
}

async function compactExpiredExpense({ tables, expenseId, cutoffDate, now }) {
  return transaction(tables, async (transactionId) => {
    const expense = await expiredExpenseInTransaction(tables, transactionId, expenseId, cutoffDate);
    if (!expense) return false;
    const householdId = String(expense.householdId);
    if (!householdId) throw new Error("An expired Expense has no Household identity; retention stopped safely.");
    await touchFinancialGuard(tables, transactionId, householdId, now);

    const carryRows = await tables.listRows({
      databaseId: DATABASE_ID,
      tableId: TABLE.carriedExpenseBalances,
      queries: [Query.equal("householdId", householdId), Query.orderAsc("$id"), Query.limit(40)],
      transactionId,
    });
    if (carryRows.rows.length === 40) throw new Error("A Household has more than 39 carried rows; retention stopped safely.");
    const prior = new Map();
    const rowByMember = new Map();
    for (const row of carryRows.rows) {
      const memberId = String(row.memberId);
      if (String(row.householdId) !== householdId || prior.has(memberId)) throw new Error("Carried Household balances are malformed; retention stopped safely.");
      prior.set(memberId, parsePoisha(row.amountPoisha));
      rowByMember.set(memberId, row);
    }
    assertZeroSum(prior, "Carried Household balances do not sum to zero; retention stopped safely.");

    const delta = expense.deletedAt ? new Map() : expenseContribution(expense);
    const knownMembers = new Set([...prior.keys(), ...delta.keys()]);
    await verifyHistoricalMembers(tables, householdId, knownMembers, transactionId);

    // Before compaction the balance contribution is existing carry plus this
    // expense. After compaction the carry must equal that exact vector.
    const next = new Map(prior);
    for (const [memberId, amount] of delta) next.set(memberId, (next.get(memberId) ?? 0n) + amount);
    assertZeroSum(next, "The new Household carry does not sum to zero; retention stopped safely.");

    for (const memberId of new Set([...rowByMember.keys(), ...next.keys()])) {
      const amount = next.get(memberId) ?? 0n;
      const current = rowByMember.get(memberId);
      if (amount === 0n) {
        if (current) await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE.carriedExpenseBalances, rowId: String(current.$id), transactionId });
      } else if (current) {
        if (parsePoisha(current.amountPoisha) !== amount) {
          await tables.updateRow({ databaseId: DATABASE_ID, tableId: TABLE.carriedExpenseBalances, rowId: String(current.$id), data: { amountPoisha: String(amount), updatedAt: now }, transactionId });
        }
      } else {
        await tables.createRow({
          databaseId: DATABASE_ID, tableId: TABLE.carriedExpenseBalances, rowId: carriedRowId(householdId, memberId),
          data: { householdId, memberId, amountPoisha: String(amount), updatedAt: now }, transactionId,
        });
      }
    }

    const leftovers = await Promise.all([
      tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.comments, queries: [Query.equal("expenseId", expenseId), Query.limit(1)], transactionId }),
      tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.receipts, queries: [Query.equal("expenseId", expenseId), Query.limit(1)], transactionId }),
      tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.reservations, queries: [Query.equal("expenseId", expenseId), Query.limit(1)], transactionId }),
      tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.audits, queries: [Query.equal("aggregateType", "expense"), Query.equal("aggregateId", expenseId), Query.limit(1)], transactionId }),
      tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.outcomes, queries: [Query.equal("resourceId", expenseId), Query.limit(1)], transactionId }),
      tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.notifications, queries: [Query.equal("entityType", "expense"), Query.equal("entityId", expenseId), Query.limit(1)], transactionId }),
      optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.privateCardDetails, rowId: expenseId, transactionId })),
    ]);
    if (leftovers.some((result) => Array.isArray(result?.rows) ? result.rows.length > 0 : Boolean(result))) {
      throw new Error("An expired Expense still has linked records; retention stopped safely.");
    }
    await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE.expenses, rowId: expenseId, transactionId });

    // Compare the actual staged rows with each member's paid-minus-share position.
    // Do not use the write-side contribution map as the reference.
    const [readback, remaining] = await Promise.all([
      tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.carriedExpenseBalances,
        queries: [Query.equal("householdId", householdId), Query.orderAsc("$id"), Query.limit(40)], transactionId }),
      tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.expenses,
        queries: [Query.equal("$id", expenseId), Query.limit(1)], transactionId }),
    ]);
    if (remaining.rows.length || readback.rows.length >= 40) throw new Error("Compaction readback is incomplete.");
    const actual = new Map();
    for (const row of readback.rows) {
      if (row.householdId !== householdId || actual.has(row.memberId) || !knownMembers.has(row.memberId)) {
        throw new Error("Unexpected staged carry identity.");
      }
      actual.set(row.memberId, parsePoisha(row.amountPoisha));
    }
    const expected = new Map(prior);
    if (!expense.deletedAt) {
      const shares = JSON.parse(expense.allocationsJson);
      const members = new Set([expense.payerId, ...shares.map(item => item.participantId)]);
      for (const id of members) {
        const paid = id === expense.payerId ? parsePoisha(expense.amountPoisha) : 0n;
        const share = shares.find(item => item.participantId === id);
        expected.set(id, (prior.get(id) ?? 0n) + paid - (share ? parsePoisha(share.sharePoisha) : 0n));
      }
    }
    if (!sameAmounts(expected, actual)) throw new Error("Household balance parity failed while compacting an Expense.");
    return true;
  });
}

async function householdExpenseRetentionStage({ tables, storage, now, cutoffDate, withinBudget }) {
  const previous = await cursor(tables, "household-expenses");
  const queries = [Query.lessThan("expenseDate", cutoffDate), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)];
  const page = await tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.expenses, queries: afterRowId(queries, previous) });
  let removed = 0;
  let lastCursor = previous;
  let completedPage = true;
  for (const candidate of page.rows) {
    if (!withinBudget()) { completedPage = false; break; }
    const expenseId = String(candidate.$id);
    const current = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.expenses, rowId: expenseId }));
    if (current && String(current.expenseDate) < cutoffDate) {
      const householdId = String(current.householdId);
      if (!current.deletedAt) await verifyHistoricalMembers(tables, householdId, expenseContribution(current).keys());
      const dependents = await cleanupExpenseDependents({ tables, storage, expenseId, householdId, cutoffDate, now, withinBudget });
      if (dependents === "budget") { completedPage = false; break; }
      if (dependents === "complete") {
        if (await compactExpiredExpense({ tables, expenseId, cutoffDate, now })) removed += 1;
      }
    }
    lastCursor = expenseId;
  }
  const next = completedPage && page.rows.length < PAGE_SIZE ? undefined : lastCursor;
  await saveCursor(tables, "household-expenses", next, now);
  return removed;
}

async function expirePersonalExpense(tables, candidate, cutoffDate, withinBudget) {
  const expenseId = String(candidate.$id);
  const ownerId = String(candidate.ownerId);
  while (withinBudget()) {
    const queries = [Query.equal("resourceId", expenseId), Query.orderAsc("$id"), Query.limit(99)];
    // A committed batch removes every matching row in it. The next batch is
    // the first page of the remaining outcomes.
    const page = await tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.outcomes, queries });
    const finalPage = page.rows.length < 99;
    const removed = await transaction(tables, async (transactionId) => {
      const expense = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.personalExpenses, rowId: expenseId, transactionId }));
      if (!expense || String(expense.ownerId) !== ownerId || String(expense.expenseDate) >= cutoffDate) return false;
      for (const row of page.rows) {
        const current = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.outcomes, rowId: String(row.$id), transactionId }));
        if (!current || String(current.resourceId) !== expenseId) continue;
        await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE.outcomes, rowId: String(current.$id), transactionId });
      }
      if (finalPage) await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE.personalExpenses, rowId: expenseId, transactionId });
      return true;
    });
    if (!removed || finalPage) return removed;
  }
  return "budget";
}

async function personalExpenseRetentionStage({ tables, now, cutoffDate, withinBudget }) {
  const previous = await cursor(tables, "personal-expenses");
  const queries = [Query.lessThan("expenseDate", cutoffDate), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)];
  const page = await tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.personalExpenses, queries: afterRowId(queries, previous) });
  let removed = 0;
  let lastCursor = previous;
  let completedPage = true;
  for (const candidate of page.rows) {
    if (!withinBudget()) { completedPage = false; break; }
    const outcome = await expirePersonalExpense(tables, candidate, cutoffDate, withinBudget);
    if (outcome === "budget") { completedPage = false; break; }
    if (outcome) removed += 1;
    lastCursor = String(candidate.$id);
  }
  const next = completedPage && page.rows.length < PAGE_SIZE ? undefined : lastCursor;
  await saveCursor(tables, "personal-expenses", next, now);
  return removed;
}

async function staleReservationStage({ tables, storage, now, withinBudget }) {
  const previous = await cursor(tables, "reservations");
  const queries = [Query.equal("state", ["reserved", "abandoned"]), Query.lessThan("expiresAt", now), Query.orderAsc("expiresAt"), Query.limit(PAGE_SIZE)];
  const resumed = await resumeScan((pageQueries) => tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.reservations, queries: pageQueries }), queries, previous);
  const page = resumed.page;
  let processed = 0;
  let lastCursor = resumed.previous;
  let completedPage = true;
  for (const candidate of page.rows) {
    if (!withinBudget()) {
      completedPage = false;
      break;
    }
    const claimed = candidate.state === "abandoned" || await transaction(tables, async (transactionId) => {
      const locked = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.reservations, rowId: candidate.$id, transactionId }));
      if (!locked || locked.state !== "reserved" || String(locked.expiresAt) >= now) return false;
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: TABLE.reservations, rowId: candidate.$id, data: { state: "abandoned" }, transactionId });
      await releaseReceiptCapacity(tables, transactionId, { ...locked, sizeBytes: locked.bytes }, now);
      return true;
    });
    if (!claimed) {
      lastCursor = String(candidate.$id);
      continue;
    }
    const fileId = storageIdFromReservation(String(candidate.$id));
    const receiptId = fileId ? metadataIdFromStorage(fileId) : undefined;
    const metadata = receiptId ? await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.receipts, rowId: receiptId })) : undefined;
    if (metadata?.contentState === "available") {
      await transaction(tables, async (transactionId) => {
        const locked = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.reservations, rowId: candidate.$id, transactionId }));
        if (locked?.state === "abandoned") {
          await tables.updateRow({ databaseId: DATABASE_ID, tableId: TABLE.reservations, rowId: candidate.$id, data: { state: "finalized" }, transactionId });
        }
      });
      processed += 1;
      lastCursor = String(candidate.$id);
      continue;
    }
    if (fileId) {
      await storage.deleteFile({ bucketId: BUCKET_ID, fileId }).catch((error) => {
        if (!isNotFound(error) || error.type !== "storage_file_not_found") throw error;
      });
    }
    await transaction(tables, async (transactionId) => {
      const locked = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.reservations, rowId: candidate.$id, transactionId }));
      if (!locked || locked.state !== "abandoned") return;
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: TABLE.reservations, rowId: candidate.$id, data: { state: "released" }, transactionId });
    });
    processed += 1;
    lastCursor = String(candidate.$id);
  }
  const next = completedPage && page.rows.length < PAGE_SIZE ? undefined : lastCursor;
  await saveCursor(tables, "reservations", next, now);
  return processed;
}

async function orphanStage({ tables, storage, nowMs, now, withinBudget }) {
  const previous = await cursor(tables, "orphans");
  const queries = [Query.orderAsc("$createdAt"), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)];
  const resumed = await resumeScan((pageQueries) => storage.listFiles({ bucketId: BUCKET_ID, queries: pageQueries }), queries, previous);
  const page = resumed.page;
  let processed = 0;
  let lastCursor = resumed.previous;
  let completedPage = true;
  for (const file of page.files) {
    if (!withinBudget()) {
      completedPage = false;
      break;
    }
    if (!isReceiptStorageId(String(file.$id))) {
      lastCursor = String(file.$id);
      continue;
    }
    const receiptId = metadataIdFromStorage(file.$id);
    const reservationId = reservationIdFromStorage(file.$id);
    const [metadata, reservation] = await Promise.all([
      receiptId ? optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.receipts, rowId: receiptId })) : undefined,
      reservationId ? optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.reservations, rowId: reservationId })) : undefined,
    ]);
    const terminal = metadata && metadata.contentState !== "available";
    const untrackedAndOld = !metadata && !reservation && Date.parse(file.$createdAt) <= nowMs - ORPHAN_GRACE_MS;
    if (terminal || untrackedAndOld) {
      await storage.deleteFile({ bucketId: BUCKET_ID, fileId: file.$id }).catch((error) => {
        if (!isNotFound(error) || error.type !== "storage_file_not_found") throw error;
      });
      processed += 1;
    }
    lastCursor = String(file.$id);
  }
  const next = completedPage && page.files.length < PAGE_SIZE ? undefined : lastCursor;
  await saveCursor(tables, "orphans", next, now);
  return processed;
}

export function retainedReceiptCutoff(now = new Date()) {
  return retainedCalendarCutoff(now);
}

export function retainedNotificationCutoff(now = new Date()) {
  return retainedCalendarCutoff(now);
}

async function avatarOrphanStage({ tables, storage, nowMs, now, withinBudget }) {
  const previous = await cursor(tables, "avatar-orphans");
  const queries = [Query.orderAsc("$createdAt"), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)];
  const [resumed, profiles] = await Promise.all([
    resumeScan((pageQueries) => storage.listFiles({ bucketId: BUCKET_ID, queries: pageQueries }), queries, previous),
    tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.profiles, queries: [Query.limit(5000)] }),
  ]);
  const page = resumed.page;
  const authoritative = new Set(profiles.rows.map((profile) => profile.avatarFileId).filter((value) => typeof value === "string" && isAvatarStorageId(value)));
  let processed = 0;
  let lastCursor = resumed.previous;
  let completedPage = true;
  for (const file of page.files) {
    if (!withinBudget()) {
      completedPage = false;
      break;
    }
    const fileId = String(file.$id);
    if (isAvatarStorageId(fileId) && !authoritative.has(fileId) && Date.parse(file.$createdAt) <= nowMs - ORPHAN_GRACE_MS) {
      await storage.deleteFile({ bucketId: BUCKET_ID, fileId }).catch((error) => {
        if (!isNotFound(error) || error.type !== "storage_file_not_found") throw error;
      });
      processed += 1;
    }
    lastCursor = fileId;
  }
  const next = completedPage && page.files.length < PAGE_SIZE ? undefined : lastCursor;
  await saveCursor(tables, "avatar-orphans", next, now);
  return processed;
}

async function quotaRows(tables, tableId, filters, withinBudget) {
  const rows = [];
  for (;;) {
    if (!withinBudget()) throw new Error("Quota scan exceeded the work budget.");
    const queries = afterRowId([...filters, Query.orderAsc("$id"), Query.limit(100)], rows.at(-1)?.$id);
    const page = await tables.listRows({ databaseId: DATABASE_ID, tableId, queries });
    if (rows.length && page.rows[0]?.$id === rows.at(-1).$id) throw new Error("Quota scan stalled.");
    rows.push(...page.rows);
    if (page.rows.length < 100) return rows;
  }
}

async function quotaStage({ tables, now, withinBudget }, retries = 1) {
  const revision = await counterValue(tables, undefined, "receipt-project-bytes");
  const [receipts, reservations, guards] = await Promise.all([
    quotaRows(tables, TABLE.receipts, [Query.equal("contentState", "available")], withinBudget),
    quotaRows(tables, TABLE.reservations, [Query.equal("state", "reserved")], withinBudget),
    quotaRows(tables, TABLE.guards, [Query.startsWith("logicalKey", "receipt-")], withinBudget),
  ]);
  const desired = new Map([["receipt-project-bytes", 0]]);
  for (const row of receipts) {
    desired.set(`receipt-count:${row.expenseId}`, (desired.get(`receipt-count:${row.expenseId}`) ?? 0) + 1);
    desired.set(`receipt-uploader-bytes:${row.uploaderId}`, (desired.get(`receipt-uploader-bytes:${row.uploaderId}`) ?? 0) + Number(row.sizeBytes));
    desired.set("receipt-project-bytes", (desired.get("receipt-project-bytes") ?? 0) + Number(row.sizeBytes));
  }
  for (const row of reservations) {
    desired.set(`receipt-count:${row.expenseId}`, (desired.get(`receipt-count:${row.expenseId}`) ?? 0) + 1);
    desired.set(`receipt-uploader-bytes:${row.uploaderId}`, (desired.get(`receipt-uploader-bytes:${row.uploaderId}`) ?? 0) + Number(row.bytes));
    desired.set("receipt-project-bytes", (desired.get("receipt-project-bytes") ?? 0) + Number(row.bytes));
  }
  for (const row of guards) {
    const key = String(row.logicalKey ?? "");
    if (key.startsWith("receipt-count:") || key.startsWith("receipt-uploader-bytes:")) {
      if (!desired.has(key)) desired.set(key, 0);
    }
  }
  const actual = new Map(guards.map(row => [row.logicalKey, Number(row.counter)]));
  const changes = [...desired].filter(([key, value]) => actual.get(key) !== value);
  const projectBytes = desired.get("receipt-project-bytes");
  if (!changes.length) return { repaired: 0, projectBytes };
  const page = changes.filter(([key]) => key !== "receipt-project-bytes").slice(0, PAGE_SIZE);
  try {
    await transaction(tables, async transactionId => {
      const locked = await counterValue(tables, transactionId, "receipt-project-bytes");
      if (locked.row?.version !== revision.row?.version || locked.value !== revision.value) {
        throw Object.assign(new Error("Receipt usage changed during reconciliation."), { code: 409 });
      }
      // Every usage transition touches this guard, including finalize and abandonment.
      await writeCounter(tables, transactionId, "receipt-project-bytes", projectBytes, now);
      for (const [key, value] of page) await writeCounter(tables, transactionId, key, value, now);
    });
  } catch (error) {
    if (error.code === 409 && retries && withinBudget()) return quotaStage({ tables, now, withinBudget }, retries - 1);
    throw error;
  }
  return { repaired: page.length + Number(actual.get("receipt-project-bytes") !== projectBytes), projectBytes };
}

const authWindows = new Map([
  ["auth-login", 900], ["auth-signup", 86400], ["auth-verification-email", 3600],
  ["auth-verification-confirm", 900], ["auth-recovery", 3600], ["auth-reset", 900], ["house-code", 3600],
]);

export function expiredAuthWindow(row, nowMs) {
  const match = /^auth-rate:([a-z-]+):[a-f0-9]{64}:(\d+)$/.exec(row?.logicalKey);
  if (!match || guardId(row.logicalKey) !== row.$id) return false;
  const seconds = authWindows.get(match[1]);
  const end = (Number(match[2]) + 1) * seconds * 1000;
  const cutoff = nowMs - ORPHAN_GRACE_MS;
  return Number.isSafeInteger(end) && end < cutoff && Date.parse(row.createdAt) < cutoff;
}

async function authWindowStage(tables, nowMs, now, withinBudget) {
  const previous = await cursor(tables, "auth-windows");
  const queries = afterRowId([Query.startsWith("logicalKey", "auth-rate:"), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)], previous);
  const { rows } = await tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.guards, queries });
  let last = previous;
  let removed = 0;
  for (const row of rows) {
    if (!withinBudget()) break;
    if (expiredAuthWindow(row, nowMs)) {
      const deleted = await transaction(tables, async transactionId => {
        const key = { databaseId: DATABASE_ID, tableId: TABLE.guards, rowId: row.$id, transactionId };
        const current = await optional(() => tables.getRow(key));
        if (!expiredAuthWindow(current, nowMs) || current.version !== row.version ||
            current.counter !== row.counter || current.$updatedAt !== row.$updatedAt) return false;
        await tables.deleteRow(key);
        return true;
      });
      if (deleted) removed++;
    }
    last = row.$id;
  }
  const complete = rows.length < PAGE_SIZE && (!rows.length || last === rows.at(-1).$id);
  await saveCursor(tables, "auth-windows", complete ? undefined : last, now);
  return removed;
}

// Age each detail independently. A date correction to the parent must never
// extend the lifetime of an upload, comment or private salary.
async function ageDetails({ tables, storage, tableId, cutoff, withinBudget }) {
  const salary = tableId === TABLE.salaries;
  const receipt = tableId === TABLE.receipts;
  const field = salary ? "month" : "createdAt";
  const eligible = row => salary
    ? /^\d{4}-(0[1-9]|1[012])$/.test(row.month) && row.month < cutoff
    : Date.parse(row.createdAt) < Date.parse(cutoff);
  const page = await tables.listRows({ databaseId: DATABASE_ID, tableId,
    queries: [Query.lessThan(field, cutoff), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)] });
  let removed = 0;
  for (const candidate of page.rows) {
    if (!withinBudget()) break;
    const rowId = candidate.$id;
    if (!eligible(candidate)) throw new Error("Invalid expiration candidate.");
    if (receipt) {
      // The content stage commits logical expiry and a durable file cleanup first.
      if (candidate.contentState === "available") continue;
      await finishCleanup(tables, storage, rowId);
    }
    const deleted = await transaction(tables, async transactionId => {
      const scope = { databaseId: DATABASE_ID, transactionId };
      const current = await optional(() => tables.getRow({ ...scope, tableId, rowId }));
      if (!current || !eligible(current) || current[field] !== candidate[field] ||
          current.ownerId !== candidate.ownerId || current.expenseId !== candidate.expenseId ||
          current.householdId !== candidate.householdId) return false;
      if (salary && rowId !== "ps_" + createHash("sha256").update(current.ownerId + ":" + current.month).digest("hex").slice(0, 32)) {
        throw new Error("Unexpected salary identity.");
      }
      if (receipt) {
        if (!["user-deleted", "retention-expired"].includes(current.contentState) ||
            receiptFileId(current) !== receiptFileId(candidate)) return false;
        const marker = await optional(() => tables.getRow({ ...scope, tableId: TABLE.guards, rowId: guardId("receipt-cleanup:" + rowId) }));
        if (marker) return false;
      }
      const linked = [
        [TABLE.outcomes, [Query.equal("resourceId", rowId)]],
        ...(receipt ? [
          [TABLE.audits, [Query.equal("aggregateType", "receipt"), Query.equal("aggregateId", rowId)]],
          [TABLE.notifications, [Query.equal("entityType", "receipt"), Query.equal("entityId", rowId)]],
        ] : []),
      ];
      const allowed = salary ? ["save-personal-salary"] : receipt ? ["upload-receipt", "remove-receipt"] : ["create-expense-comment"];
      for (const [childTable, queries] of linked) {
        const children = await tables.listRows({ ...scope, tableId: childTable, queries: [...queries, Query.limit(PAGE_SIZE)] });
        for (const child of children.rows) {
          if ((childTable === TABLE.outcomes && (child.resourceId !== rowId || !allowed.includes(child.commandType) ||
                (salary && child.actorId !== current.ownerId))) ||
              (childTable !== TABLE.outcomes && child.householdId !== current.householdId)) {
            throw new Error("Unexpected reference to expiring detail.");
          }
          await tables.deleteRow({ ...scope, tableId: childTable, rowId: child.$id });
        }
        // Leave the source in place until the final batch has been drained.
        if (children.rows.length === PAGE_SIZE) return false;
      }
      await tables.deleteRow({ ...scope, tableId, rowId });
      return true;
    });
    if (deleted) removed++;
  }
  return removed;
}

// Only recognize known deterministic identities. Both pre-avatar and current
// uploads use the command's digest, with different prefix lengths.
export function receiptGuardTarget(row, cutoff) {
  if (!row || typeof row.logicalKey !== "string" || row.counter !== 0 ||
      guardId(row.logicalKey) !== row.$id || !(Date.parse(row.createdAt) < Date.parse(cutoff))) return;
  const count = /^receipt-count:([\w.-]{1,36})$/.exec(row.logicalKey);
  if (count && !row.ownerValue) return { expenseId: count[1] };
  const command = /^receipt-command:c_([a-f0-9]{34})$/.exec(row.logicalKey);
  if (!command || !/^[a-f0-9]{64}$/.test(row.ownerValue) || row.version !== 0) return;
  const full = command[1], short = full.slice(0, 28);
  return { outcome: "c_" + full, receipts: ["r_" + full, "r_" + short],
    reservations: ["q_" + full, "q_" + short], files: ["f_" + full, "receipt_" + short] };
}

async function receiptGuardStage({ tables, storage, now, cutoff, withinBudget }) {
  const previous = await cursor(tables, "receipt-guards");
  const queries = afterRowId([Query.startsWith("logicalKey", "receipt-"), Query.orderAsc("$id"), Query.limit(PAGE_SIZE)], previous);
  const { rows } = await tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.guards, queries });
  let last = previous;
  let removed = 0;
  for (const candidate of rows) {
    if (!withinBudget()) break;
    const target = receiptGuardTarget(candidate, cutoff);
    if (target) {
      const deleted = await transaction(tables, async transactionId => {
        const scope = { databaseId: DATABASE_ID, transactionId };
        const get = (tableId, rowId) => optional(() => tables.getRow({ ...scope, tableId, rowId }));
        const any = async (tableId, key, id) => (await tables.listRows({
          ...scope, tableId, queries: [Query.equal(key, id), Query.limit(1)],
        })).rows.length > 0;
        const row = await get(TABLE.guards, candidate.$id);
        if (!receiptGuardTarget(row, cutoff) || row.version !== candidate.version ||
            row.$updatedAt !== candidate.$updatedAt || row.ownerValue !== candidate.ownerValue) return false;
        if (target.expenseId) {
          if (await get(TABLE.expenses, target.expenseId) ||
              await any(TABLE.receipts, "expenseId", target.expenseId) ||
              await any(TABLE.reservations, "expenseId", target.expenseId)) return false;
        } else {
          if (await get(TABLE.outcomes, target.outcome)) return false;
          for (const id of target.receipts) {
            if (await get(TABLE.receipts, id) || await get(TABLE.guards, guardId("receipt-cleanup:" + id))) return false;
          }
          for (const id of target.reservations) if (await get(TABLE.reservations, id)) return false;
          for (const fileId of target.files) {
            try {
              await storage.getFile({ bucketId: BUCKET_ID, fileId });
              return false;
            } catch (error) {
              if (!isNotFound(error) || error.type !== "storage_file_not_found") throw error;
            }
          }
        }
        await tables.deleteRow({ ...scope, tableId: TABLE.guards, rowId: candidate.$id });
        return true;
      });
      if (deleted) removed++;
    }
    last = candidate.$id;
  }
  await saveCursor(tables, "receipt-guards", rows.length < PAGE_SIZE && (!rows.length || last === rows.at(-1).$id) ? undefined : last, now);
  return removed;
}

async function terminalReservationStage({ tables, nowMs, now }) {
  const previous = await cursor(tables, "terminal-reservations");
  const queries = [Query.orderAsc("$id"), Query.limit(PAGE_SIZE)];
  const page = await tables.listRows({ databaseId: DATABASE_ID, tableId: TABLE.reservations, queries: afterRowId(queries, previous) });
  let removed = 0;
  for (const row of page.rows) {
    if (row.state !== "reserved" && Date.parse(String(row.createdAt)) <= nowMs - ORPHAN_GRACE_MS) {
      const didRemove = await transaction(tables, async (transactionId) => {
        const locked = await optional(() => tables.getRow({ databaseId: DATABASE_ID, tableId: TABLE.reservations, rowId: row.$id, transactionId }));
        if (!locked || locked.state === "reserved" || Date.parse(String(locked.createdAt)) > nowMs - ORPHAN_GRACE_MS) return false;
        await tables.deleteRow({ databaseId: DATABASE_ID, tableId: TABLE.reservations, rowId: row.$id, transactionId });
        return true;
      });
      if (didRemove) removed += 1;
    }
  }
  await saveCursor(tables, "terminal-reservations", page.rows.length === PAGE_SIZE ? String(page.rows.at(-1)?.$id) : undefined, now);
  return removed;
}

async function verifyExpenseCutoff(tables, cutoffDate, now) {
  const queries = [Query.lessThan("expenseDate", cutoffDate), Query.select(["$id"]), Query.limit(1)];
  const pending = await Promise.all(
    [TABLE.expenses, TABLE.personalExpenses].map((tableId) =>
      tables.listRows({ databaseId: DATABASE_ID, tableId, queries, total: false })),
  );
  const complete = pending.every((page) => page.rows.length === 0);
  await saveCursor(tables, "expense-cutoff", complete ? cutoffDate : undefined, now);
  return complete;
}

export async function runMaintenance({ tables, storage, now = new Date(), log = () => undefined, budgetMs = WORK_BUDGET_MS }) {
  const startedAt = Date.now();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const runId = randomUUID();
  const boundedBudget = Math.max(1, Math.min(WORK_BUDGET_MS, Number(budgetMs) || WORK_BUDGET_MS));
  const withinBudget = () => Date.now() - startedAt < boundedBudget;
  if (!await acquireLease(tables, nowMs, runId)) return { status: "skipped-overlap" };
  try {
    const result = {};
    const expenseCutoff = retainedExpenseDateCutoff(now);
    await resumeCleanup(tables, storage, withinBudget);
    result.retention = await retentionStage({ tables, storage, now: nowIso, cutoff: retainedReceiptCutoff(now), withinBudget });
    if (withinBudget()) result.notifications = await notificationRetentionStage({ tables, now: nowIso, cutoff: retainedNotificationCutoff(now), withinBudget });
    if (withinBudget()) result.reservations = await staleReservationStage({ tables, storage, now: nowIso, withinBudget });
    if (withinBudget()) result.personalExpenses = await personalExpenseRetentionStage({ tables, now: nowIso, cutoffDate: expenseCutoff, withinBudget });
    if (withinBudget()) result.householdExpenses = await householdExpenseRetentionStage({ tables, storage, now: nowIso, cutoffDate: expenseCutoff, withinBudget });
    if (withinBudget() && result.householdExpenses !== undefined) result.expenseCleanupComplete = await verifyExpenseCutoff(tables, expenseCutoff, nowIso);
    const detailScope = { tables, storage, withinBudget, cutoff: retainedReceiptCutoff(now) };
    if (withinBudget()) result.oldSalaries = await ageDetails({ ...detailScope, tableId: TABLE.salaries, cutoff: expenseCutoff.slice(0, 7) });
    if (withinBudget()) result.oldComments = await ageDetails({ ...detailScope, tableId: TABLE.comments });
    if (withinBudget()) result.oldReceiptDetails = await ageDetails({ ...detailScope, tableId: TABLE.receipts });
    if (withinBudget()) result.orphans = await orphanStage({ tables, storage, nowMs, now: nowIso, withinBudget });
    if (withinBudget()) result.avatarOrphans = await avatarOrphanStage({ tables, storage, nowMs, now: nowIso, withinBudget });
    if (withinBudget()) result.quota = await quotaStage({ tables, now: nowIso, withinBudget });
    if (withinBudget()) result.expiredAuthWindows = await authWindowStage(tables, nowMs, nowIso, withinBudget);
    if (withinBudget()) result.obsoleteReceiptGuards = await receiptGuardStage({ ...detailScope, now: nowIso });
    if (withinBudget()) result.terminalReservations = await terminalReservationStage({ tables, nowMs, now: nowIso });
    if (result.quota?.projectBytes >= WARNING_BYTES) log(`Receipt project usage warning: ${result.quota.projectBytes} bytes.`);
    return { status: "completed", cutoff: retainedNotificationCutoff(now), expenseCutoff, elapsedMs: Date.now() - startedAt, ...result };
  } finally {
    await releaseLease(tables, runId);
  }
}

async function maintenanceEntrypoint({ req, res, log, error }) {
  try {
    const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT;
    const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID;
    const apiKey = req.headers["x-appwrite-key"];
    if (!endpoint || !projectId || !apiKey) throw new Error("The maintenance runtime is missing its injected Appwrite identity.");
    const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
    const result = await runMaintenance({ tables: new TablesDB(client), storage: new Storage(client), log });
    return res.json(result);
  } catch (failure) {
    error(failure instanceof Error ? failure.message : "Maintenance failed.");
    return res.json({ status: "failed" }, 500);
  }
}

export default maintenanceEntrypoint;
