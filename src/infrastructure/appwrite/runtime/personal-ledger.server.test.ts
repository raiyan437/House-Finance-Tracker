import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TablesDB } from "node-appwrite";
import { GET as getPersonal } from "@/app/api/app/personal/route";
import { POST as postPersonalExpense } from "@/app/api/app/personal-expense-create/route";
import { POST as postPersonalExpenseEdit } from "@/app/api/app/personal-expense-edit/route";
import { parseWithBigInt } from "@/application/transport/json-bigint";
import { commandId, userId } from "@/domain/shared/identifiers";
import { calendarMonth } from "@/application/analytics/calendar-month";
import { personalActionsForOwner, type PersonalMonthView } from "@/application/personal/personal-ledger";
import { expenseDate } from "@/domain/dates/expense-date";
import { positivePoisha } from "@/domain/money/poisha";
import { isoInstant } from "@/domain/shared/instant";
import { createInMemoryTablesDB, InMemoryTablesReader } from "../reads/in-memory-tables-reader.helper";
import { createAppwriteReadRepositories, createTablesReader } from "../reads/read-repositories.server";
import { AppwritePersonalLedger } from "./personal-ledger.server";
import * as productContext from "./context.server";
import { createPersonalExpense, editPersonalExpense } from "./product-commands.server";
import { personalExpenseCreateInput, personalExpenseEditInput } from "./personal-command-input.server";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "fixture-session" }) }) }));

const OWNER = userId("u_personal_owner");
const NOW = isoInstant("2026-12-06T06:00:00.000Z");

let reader: InMemoryTablesReader;
let tables: TablesDB;

function ledger(actor = OWNER): AppwritePersonalLedger {
  const memberships = { findActiveByUser: async () => undefined };
  return new AppwritePersonalLedger(tables, actor, memberships as never, {} as never, {} as never, () => NOW);
}

beforeEach(() => {
  reader = new InMemoryTablesReader();
  tables = createInMemoryTablesDB(reader).tablesDB as unknown as TablesDB;
  reader.seed("personal_salaries", []);
  reader.seed("personal_expenses", []);
  reader.seed("command_outcomes", []);
});

describe("Appwrite Personal ledger", () => {
  it("rejects a local-only Card ID at the Appwrite command boundary", () => {
    const payload = {
      name: "Lunch", date: "2026-12-05", amount: "12.50", commandId: "local-card-id",
      selectedCardId: "card-0c48e757-ae10-4dc1-b1c1-2ef2c962005e",
    };
    expect(personalExpenseCreateInput.safeParse(payload).success).toBe(false);
    expect(personalExpenseEditInput.safeParse({ ...payload, id: "pe_lunch", revision: 1 }).success).toBe(false);
  });

  it("projects trusted command fields, validates Card ownership, and preserves the historical snapshot", async () => {
    const peer = userId("u_peer");
    const row = { $id: "c_owner", ownerId: OWNER, name: "Private transit card", design: "red", type: "credit", status: "active", version: 1, createdAt: NOW, updatedAt: NOW };
    reader.seed("cards", [
      row,
      { ...row, $id: "c_peer", ownerId: peer, name: "Peer card" },
      { ...row, $id: "c_archived", status: "archived", archivedAt: NOW },
    ]);
    const actions = personalActionsForOwner(ledger(), OWNER, () => NOW);
    const context = { personalActions: actions } as Parameters<typeof createPersonalExpense>[0];
    const form = { name: "Lunch", date: "2026-12-05", amount: "12.50" };
    const submit = (selectedCardId: string, commandId: string) =>
      createPersonalExpense(context, personalExpenseCreateInput.parse({ ...form, selectedCardId, commandId }));
    await expect(submit("c_peer", "foreign")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(submit("c_archived", "archived")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await submit("c_owner", "personal-card-create");
    await submit("c_owner", "personal-card-create");
    await expect(submit("c_peer", "personal-card-create")).rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
    const month = calendarMonth("2026-12");
    const [entry] = (await actions.getMonth(month)).personalExpenses;
    expect(entry.card).toMatchObject({ name: row.name, cardId: row.$id, type: row.type });
    reader.seed("cards", [{ ...row, name: "Renamed", status: "archived", archivedAt: NOW }]);
    await editPersonalExpense(context, personalExpenseEditInput.parse({
      ...form, id: entry.id, revision: 1, name: "Updated lunch", commandId: "legacy-personal-edit",
    }));
    const [revised] = (await actions.getMonth(month)).personalExpenses;
    expect(revised).toMatchObject({ name: "Updated lunch", card: { name: row.name }, revision: 2 });
    await expect(ledger(peer).readMonth(peer, month, expenseDate("2026-12-06"))).resolves.toMatchObject({ personalExpenses: [] });
    await editPersonalExpense(context, personalExpenseEditInput.parse({
      ...form, id: entry.id, revision: 2, selectedCardId: null, commandId: "personal-card-clear",
    }));
    expect((await actions.getMonth(month)).personalExpenses[0]?.card).toBeUndefined();
    expect(reader.table("expenses")).toEqual([]);
  });

  it("replays an identical private expense create and rejects a reused key with changed intent", async () => {
    const service = ledger();
    const command = commandId("personal-create-one");
    const entry = { name: "Lunch", date: expenseDate("2026-12-05"), amount: positivePoisha(1250) };

    await service.createExpense(OWNER, entry, NOW, command);
    await service.createExpense(OWNER, entry, NOW, command);

    expect(reader.table("personal_expenses")).toHaveLength(1);
    expect(reader.table("command_outcomes")).toHaveLength(1);
    await expect(service.createExpense(OWNER, { ...entry, amount: positivePoisha(1300) }, NOW, command))
      .rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
    expect(reader.table("personal_expenses")).toHaveLength(1);
  });

  it("records an outcome when a salary save is a no-op so a retry does not fail revision checks", async () => {
    const service = ledger();
    const command = commandId("personal-salary-no-op");
    const month = calendarMonth("2026-12");
    await service.saveSalary(OWNER, month, null, 0, NOW, command);
    await service.saveSalary(OWNER, month, null, 0, NOW, command);

    expect(reader.table("personal_salaries")).toHaveLength(0);
    expect(reader.table("command_outcomes")).toHaveLength(1);
    expect(reader.table("command_outcomes")[0]).toMatchObject({
      actorId: OWNER,
      commandType: "save-personal-salary",
      resourceId: expect.stringMatching(/^ps_/),
    });
  });

  it("keeps provider reads private and leaves stale rows for the hourly worker", async () => {
    const foreign = userId("u_personal_foreign");
    reader.seed("personal_expenses", [{
      $id: "private-old", ownerId: String(OWNER), expenseDate: "2026-09-30", name: "Old lunch",
      amountPoisha: "1000", revision: 1, createdAt: "2026-09-30T12:00:00.000Z",
      updatedAt: "2026-09-30T12:00:00.000Z", deletedAt: null,
    }]);
    const ownLedger = ledger();
    const month = calendarMonth("2026-12");
    const day = expenseDate("2026-12-06");
    await ownLedger.createExpense(OWNER, { name: "Private transit", date: day, amount: positivePoisha(1234) }, NOW, commandId("private-transit"));
    await ownLedger.saveSalary(OWNER, month, positivePoisha(100_001), 0, NOW, commandId("private-salary"));
    const owner = personalActionsForOwner(ownLedger, OWNER, () => NOW);
    await expect(owner.getMonth(month)).resolves.toMatchObject({
      salary: { amount: 100_001 }, personalExpenses: [{ name: "Private transit" }],
    });
    await expect(owner.getMonth(calendarMonth("2026-09"))).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(ledger(foreign).readMonth(foreign, month, day)).resolves.toMatchObject({
      salary: undefined, personalExpenses: [],
    });
    await expect(ledger(foreign).readMonth(OWNER, month, day)).rejects.toMatchObject({ code: "SESSION_UNAVAILABLE" });
    expect(await reader.getRow("personal_expenses", "private-old")).toBeDefined();
  });

  it("allows the new salary month as soon as it starts in Dhaka", async () => {
    const rollover = isoInstant("2026-11-30T18:00:00.000Z");
    const amount = positivePoisha(100_000);
    await ledger().saveSalary(OWNER, calendarMonth("2026-12"), amount, 0, rollover, commandId("salary-at-rollover"));
    expect(reader.table("personal_salaries")).toEqual([expect.objectContaining({ month: "2026-12", amountPoisha: "100000" })]);
    const future = ledger().saveSalary(OWNER, calendarMonth("2027-01"), amount, 0, rollover, commandId("future-salary"));
    await expect(future).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});

describe("Appwrite Personal expense routes", () => {
  const origin = "https://hft.test";
  const now = isoInstant("2026-12-07T06:00:00.000Z");
  const form = { name: "Private purchase", date: "2026-12-07", amount: "620" };

  function post(path: string, body: object) {
    return new NextRequest(`${origin}/api/app/${path}`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  beforeEach(() => {
    vi.stubEnv("HFT_APP_ORIGIN", origin);
    vi.stubEnv("HFT_APPWRITE_ENDPOINT", "https://provider.invalid/v1");
    vi.stubEnv("HFT_APPWRITE_PROJECT_ID", "test-project");
    vi.stubEnv("HFT_APPWRITE_RUNTIME_API_KEY", "fixture-runtime-key");
    vi.stubEnv("HFT_AUTH_HMAC_SECRET", "fixture-hmac-key");
    vi.spyOn(productContext, "resolveTrustedActor").mockResolvedValue({
      status: "authenticated", userId: OWNER, email: "owner@example.test",
    });
    vi.spyOn(productContext, "buildProductRequestContext").mockReturnValue({
      personalActions: personalActionsForOwner(ledger(), OWNER, () => now),
    } as productContext.ProductRequestContext);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each(["2026-12-07T06:00:00.000+00:00", "2026-12-07T12:00:00.000123+06:00"])(
    "loads Cardless and Card-linked expenses with an Appwrite timestamp of %s",
    async (createdAt) => {
      reader.seed("households", [{ $id: "h_home", name: "Home", code: "123456789", version: 1, createdAt, updatedAt: createdAt }]);
      reader.seed("memberships", [{ $id: "m_owner", userId: OWNER, householdId: "h_home", role: "leader", status: "active", version: 1, joinedAt: createdAt, statusChangedAt: createdAt }]);
      reader.seed("expenses", [{
        $id: "e_groceries", householdId: "h_home", name: "Groceries", expenseDate: form.date,
        createdBy: OWNER, payerId: OWNER, amountPoisha: "2400", splitMethod: "equal",
        allocationsJson: JSON.stringify([{ participantId: OWNER, sharePoisha: "2400" }]),
        paymentMethod: "cash", paymentRefJson: "{}", revision: 1, createdAt, updatedAt: createdAt,
      }]);
      reader.seed("personal_expenses", [{
        $id: "pe_existing", ownerId: OWNER, expenseDate: form.date, name: form.name,
        amountPoisha: "62000", revision: 1, createdAt, updatedAt: createdAt,
        cardId: "", cardSnapshotJson: null,
      }, {
        $id: "pe_other", ownerId: OWNER, expenseDate: form.date, name: "Transit",
        amountPoisha: "1750", revision: 1, createdAt, updatedAt: createdAt,
        cardId: "c_transit", cardSnapshotJson: JSON.stringify({ name: "Transit Card", type: "debit", colorId: "blue" }),
      }]);
      const clock = () => now;
      const { memberships, households, expenses } = createAppwriteReadRepositories(createTablesReader(tables), OWNER, "owner@example.test", { now: clock });
      const service = new AppwritePersonalLedger(tables, OWNER, memberships, households, expenses, clock);
      vi.mocked(productContext.buildProductRequestContext).mockReturnValue({
        personalActions: personalActionsForOwner(service, OWNER, clock),
      } as productContext.ProductRequestContext);

      const response = await getPersonal(new NextRequest(`${origin}/api/app/personal?month=2026-12`));
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const { data } = parseWithBigInt<{ data: PersonalMonthView }>(await response.text());
      expect(data).toMatchObject({
        hasHousehold: true,
        personalExpenses: [
          { name: form.name, amount: 62_000, createdAt: now },
          { name: "Transit", amount: 1750, createdAt: now, card: { cardId: "c_transit", name: "Transit Card" } },
        ],
        personalTotal: BigInt(63_750),
        householdExpenses: [{ name: "Groceries", share: 2400, paid: 2400, createdAt: now }],
        householdShareTotal: BigInt(2400),
      });
      expect(data.personalExpenses[0]).not.toHaveProperty("card");
    },
  );

  it.each([
    { cardId: "", cardSnapshotJson: JSON.stringify({ name: "Transit Card", type: "debit", colorId: "blue" }) },
    { cardId: "c_transit", cardSnapshotJson: null },
  ])("rejects an incomplete stored Card reference", async (cardColumns) => {
    reader.seed("personal_expenses", [{
      $id: "pe_existing", ownerId: OWNER, expenseDate: form.date, name: form.name,
      amountPoisha: "62000", revision: 1, createdAt: now, updatedAt: now, ...cardColumns,
    }]);
    await expect(ledger().readMonth(OWNER, calendarMonth("2026-12"), expenseDate(form.date)))
      .rejects.toMatchObject({ code: "MALFORMED_PERSISTED_DATA" });
  });

  it("saves a cardless expense from the submitted form and counts it once on retry", async () => {
    const payload = { ...form, commandId: "personal-route-create" };
    expect((await postPersonalExpense(post("personal-expense-create", payload))).status).toBe(200);
    expect((await postPersonalExpense(post("personal-expense-create", { ...payload, selectedCardId: null }))).status).toBe(200);

    const response = await getPersonal(new NextRequest(`${origin}/api/app/personal?month=2026-12`));
    expect(response.status).toBe(200);
    expect(parseWithBigInt(await response.text())).toMatchObject({
      data: {
        personalExpenses: [{ name: form.name, date: form.date, amount: 62_000, revision: 1 }],
        personalTotal: BigInt(62_000),
      },
    });
    expect(reader.table("command_outcomes")).toHaveLength(1);
  });

  it("edits an existing Cardless expense with an empty provider Card ID", async () => {
    const id = "pe_existing";
    reader.seed("personal_expenses", [{
      $id: id, ownerId: OWNER, expenseDate: form.date, name: "Previous name",
      amountPoisha: "58000", revision: 1, createdAt: now, updatedAt: now, cardId: "", cardSnapshotJson: null,
    }]);

    const request = post("personal-expense-edit", { ...form, id, revision: 1, selectedCardId: null, commandId: "personal-route-edit" });
    expect((await postPersonalExpenseEdit(request)).status).toBe(200);
    expect(reader.table("personal_expenses")).toEqual([
      expect.objectContaining({ $id: id, ownerId: OWNER, name: form.name, amountPoisha: "62000", revision: 2, cardId: null, cardSnapshotJson: null }),
    ]);
  });
});
