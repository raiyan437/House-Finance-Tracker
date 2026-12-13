import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { z } from "zod";

const routeMocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  resolveTrustedActor: vi.fn(),
  buildProductRequestContext: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: routeMocks.cookies }));
vi.mock("./context.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./context.server")>()),
  resolveTrustedActor: routeMocks.resolveTrustedActor,
  buildProductRequestContext: routeMocks.buildProductRequestContext,
}));

import { POST as create } from "@/app/api/app/expense-create/route";
import { POST as edit } from "@/app/api/app/expense-edit/route";
import { resolveReadContext, runTrustedCommand } from "./read-route.server";

describe("production read session envelope", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("HFT_APPWRITE_ENDPOINT", "https://appwrite.test/v1");
    vi.stubEnv("HFT_APPWRITE_PROJECT_ID", "hft-test");
    vi.stubEnv("HFT_APPWRITE_RUNTIME_API_KEY", "runtime-test-key");
    vi.stubEnv("HFT_AUTH_HMAC_SECRET", "test-secret");
    vi.stubEnv("HFT_APP_ORIGIN", "https://hft.test");
    routeMocks.cookies.mockResolvedValue({ get: () => ({ value: "revoked-session" }) });
    routeMocks.resolveTrustedActor.mockResolvedValue({ status: "anonymous" });
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each(["null", "123", "[]", "{}", "{", " "])("rejects a supplied body for a bodyless command (%s)", async body => {
    const handler = vi.fn();
    const request = new NextRequest("https://hft.test/api/app/notifications/mark-all-read", {
      method: "POST", headers: { origin: "https://hft.test" }, body,
    });
    expect((await runTrustedCommand(request, z.object({}).strict(), handler, "empty")).status).toBe(400);
    expect(handler).not.toHaveBeenCalled();
  });

  it("passes itemized create and edit through the real route schemas", async () => {
    const save = vi.fn().mockResolvedValue("expense");
    routeMocks.resolveTrustedActor.mockResolvedValue({ status: "authenticated", userId: "actor", email: "actor@example.test" });
    routeMocks.buildProductRequestContext.mockReturnValue({ application: { expenses: { createExpense: save, editExpense: save } } });
    const manualSource = { items: [{ name: "Rice", amount: 101, assigneeId: null }], sharedParticipantIds: ["actor"] };
    const common = { commandId: "test", name: "Shop", expenseDate: "2026-12-12", amount: 101, splitMethod: "amount",
      allocations: [{ participantId: "actor", share: 101 }], manualSource };
    for (const [post, extra] of [
      [create, { householdId: "house", payment: { method: "cash" } }],
      [edit, { expenseId: "expense", expectedRevision: 1, payment: { kind: "preserve" } }],
    ] as const) {
      const request = (source: unknown) => new NextRequest("https://hft.test/api/app/expense", {
        method: "POST", headers: { origin: "https://hft.test" }, body: JSON.stringify({ ...common, ...extra, manualSource: source }),
      });
      expect((await post(request(manualSource))).status).toBe(200);
      expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ manualSource }));
      expect((await post(request({ ...manualSource, items: [] }))).status).toBe(400);
    }
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("clears a presented cookie when Appwrite resolves the session as anonymous", async () => {
    const result = await resolveReadContext();
    expect(result.status).not.toBe("ok");
    if (result.status === "ok") throw new Error("Expected an anonymous response.");
    expect(result.status.status).toBe(401);
    expect(result.status.headers.get("set-cookie")).toBe(
      "hft_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure",
    );
  });

  it("rejects an anonymous authenticated command before invoking its handler", async () => {
    const handler = vi.fn();
    const response = await runTrustedCommand(
      new NextRequest("https://hft.test/api/app/profile-display-name", {
        method: "POST",
        headers: { origin: "https://hft.test", "content-type": "application/json" },
        body: JSON.stringify({ displayName: "Raiyan", expectedVersion: 1, commandId: "profile-command" }),
      }),
      z.object({ displayName: z.string(), expectedVersion: z.number(), commandId: z.string() }).strict(),
      handler,
    );
    expect(response.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });
});
