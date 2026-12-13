import { describe, expect, it, vi } from "vitest";
import { createHouseholdSchema } from "@/application/validation/household-onboarding.schema";
import { canonicalIntentDigest } from "@/application/idempotency/command-idempotency";
import type { ProductRequestContext } from "./context.server";
import { householdNameInput, runHouseholdCommand } from "./household-command-input.server";

describe("Household acknowledgement recovery", () => {
  it.each(["leave-household", "delete-household", "accept-join-request", "reject-join-request", "cancel-join-request"] as const)(
    "replays %s even when its original business preconditions no longer hold", async commandType => {
      const intentSeed = commandType.includes("join-request") ? { joinRequestId: "j1" } : { expectedHouseholdId: "h1" };
      const envelope = { commandType, commandId: "cmd_1", intentSeed };
      const get = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValue({ intentDigest: canonicalIntentDigest(intentSeed) });
      const context = { actor: { userId: "u1" }, repositories: { commandOutcomes: { get } } } as unknown as ProductRequestContext;
      const work = vi.fn(async () => { throw new Error("Response lost after commit"); });
      await runHouseholdCommand(context, envelope, work);
      await runHouseholdCommand(context, envelope, work);
      await expect(runHouseholdCommand(context, { ...envelope, intentSeed: { expectedHouseholdId: "h2" } }, work))
        .rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
      expect(work).toHaveBeenCalledTimes(1);
      expect(get).toHaveBeenCalledWith(expect.objectContaining({ actorId: "u1", commandType, commandId: "cmd_1" }));
    });
});

describe("production Household name input", () => {
  it.each(["", "   ", "\t\r\n"])("rejects empty-after-trim input %j", (value) => {
    expect(householdNameInput.safeParse(value).success).toBe(false);
  });

  it.each([
    "Our House",
    "x".repeat(64),
    "x".repeat(65),
    "A".repeat(4_096),
  ])("accepts non-empty text without a product maximum", (value) => {
    expect(householdNameInput.parse(`  ${value}  `)).toBe(value);
  });

  it.each(["", "   ", "Normal House", "x".repeat(64), "x".repeat(65), "x".repeat(4_096)])(
    "matches the local Create validation result for %j",
    (value) => {
      const production = householdNameInput.safeParse(value);
      const local = createHouseholdSchema.safeParse({ name: value, code: "000000001" });
      expect(production.success).toBe(local.success);
      if (production.success && local.success) expect(production.data).toBe(local.data.name);
    },
  );
});
