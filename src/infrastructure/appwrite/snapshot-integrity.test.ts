// @vitest-environment node
import { retentionInventory } from "../../../scripts/retention-inventory";
import { describe, expect, it } from "vitest";
import {
  assertInventory, businessDigest, dataOf, imageExtension, TABLE_IDS, writerRevision, type Snapshot,
} from "../../../scripts/snapshot-integrity";

const V12 = [
  "profiles", "households", "memberships", "join_requests", "expenses", "personal_salaries",
  "personal_expenses", "carried_expense_balances", "expense_comments", "expense_card_private_details",
  "settlements", "cards", "receipt_metadata", "audit_events", "command_outcomes", "notifications",
  "coordination_guards", "receipt_reservations", "schema_metadata",
];

function archive() {
  const snapshot: Snapshot = Object.fromEntries(V12.map(id => [id, { count: 0, rows: [] }]));
  snapshot.schema_metadata = { count: 1, rows: [{ $id: "active", version: 12, appliedAt: "2026-12-12T00:00:00.000Z" }] };
  return snapshot;
}

function check(snapshot: Snapshot) {
  assertInventory(snapshot, Object.fromEntries(Object.entries(snapshot).map(([id, value]) => [id, value.count])), 12);
}

describe("V12 recovery inventory", () => {
  it("refuses to call a marked expense window clean when references or files are missing", () => {
    const data = archive();
    data.coordination_guards.rows.push({ logicalKey: "maintenance:cursor:expense-cutoff", ownerValue: "2026-10-01" });
    const now = new Date("2026-12-01T00:00:00+06:00");
    expect(retentionInventory(data, new Set(), now).complete).toBe(true);
    data.notifications.rows.push({ entityType: "expense", entityId: "gone", createdAt: now.toISOString() });
    data.audit_events.rows.push({ aggregateType: "settlement", aggregateId: "gone" });
    data.command_outcomes.rows.push({ commandType: "confirm-settlement", resourceId: "gone" });
    data.profiles.rows.push({ avatarFileId: "avatar_missing" });
    data.personal_salaries.rows.push({ month: "2026-09" });
    expect(retentionInventory(data, new Set(["receipt_orphan"]), now)).toMatchObject({
      complete: false, issues: { orphanNotifications: 1, orphanAudits: 1, orphanOutcomes: 1,
        missingFiles: 1, unreferencedFiles: 1, expiredSalaries: 1 },
    });
  });

  it("requires every table even when both manifest and row file omit the same table", () => {
    expect(TABLE_IDS).toEqual(V12);
    check(archive());
    for (const id of V12) {
      const snapshot = archive();
      delete snapshot[id];
      expect(() => check(snapshot)).toThrow(/inventory/);
    }
    expect(() => check({ ...archive(), extra: { count: 0, rows: [] } })).toThrow(/inventory/);
  });

  it("rejects duplicate rows, unknown fields and same-count substitutions", () => {
    const snapshot = archive();
    const row = { $id: "salary", $sequence: 12, amountPoisha: "1" };
    const salary = { ...row, ownerId: "user1", month: "2026-12", revision: 1, updatedAt: "2026-12-01T00:00:00.000Z" };
    snapshot.personal_salaries = { count: 2, rows: [salary, salary] };
    expect(() => check(snapshot)).toThrow(/duplicate/);
    expect(dataOf("personal_salaries", row)).toEqual({ amountPoisha: "1" });
    expect(() => dataOf("personal_salaries", { ...row, unknown: "x" })).toThrow(/column/);
    snapshot.personal_salaries = { count: 1, rows: [row] };
    expect(() => check(snapshot)).toThrow(/required/);
    snapshot.personal_salaries.rows = [{ ...salary, $permissions: ["unexpected"] }];
    expect(() => check(snapshot)).toThrow(/access settings/);
    snapshot.personal_salaries.rows = [salary];
    const before = businessDigest(snapshot);
    salary.amountPoisha = "2";
    expect(businessDigest(snapshot)).not.toBe(before);
  });

  it("accepts a released provider lease and stops for pending maintenance or receipt work", () => {
    const snapshot = archive();
    const lease = { $id: "lease", logicalKey: "maintenance:lease", counter: 0, ownerValue: "", version: 1, createdAt: "2026-12-01T00:00:00.000Z" };
    snapshot.coordination_guards = { count: 1, rows: [lease] };
    check(snapshot);
    lease.counter = 1;
    expect(() => check(snapshot)).toThrow(/lease/);
    lease.logicalKey = "receipt-cleanup:r_example";
    expect(() => check(snapshot)).toThrow(/receipt/);
  });

  it("requires disabled and drained writers throughout a maintenance window", () => {
    const writer = { $id: "site", $updatedAt: "2026-12-12T00:00:00.000Z", timeout: 300, enabled: false };
    const now = Date.parse(writer.$updatedAt) + 360000;
    expect(() => writerRevision([{ ...writer, enabled: true }], now)).toThrow(/Pause/);
    expect(() => writerRevision([writer], now - 60000)).toThrow(/Pause/);
    expect(writerRevision([writer], now)).not.toBe(writerRevision([{ ...writer, timeout: 240 }], now));
  });

  it("uses allowlisted upload extensions for archived images", () => {
    expect(["image/jpeg", "image/png", "image/webp"].map(imageExtension)).toEqual(["jpg", "png", "webp"]);
    expect(() => imageExtension("application/octet-stream")).toThrow();
  });
});
