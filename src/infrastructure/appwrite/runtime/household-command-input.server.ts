import "server-only";
import { z } from "zod";
import { ApplicationError } from "@/application/errors/application-error";
import { assertIdempotentIntent, canonicalIntentDigest, type CommandType } from "@/application/idempotency/command-idempotency";
import { commandId } from "@/domain/shared/identifiers";
import { runWithCommandEnvelope } from "./command-envelope.server";
import type { ProductRequestContext } from "./context.server";

/** Replay the original acknowledgement before a successful transition invalidates its own preconditions. */
export async function runHouseholdCommand(
  context: ProductRequestContext,
  envelope: { commandType: CommandType; commandId: string; intentSeed: Record<string, unknown> },
  work: () => Promise<unknown>,
): Promise<void> {
  const descriptor = {
    actorId: context.actor.userId,
    commandId: commandId(envelope.commandId),
    commandType: envelope.commandType,
    intentDigest: canonicalIntentDigest(envelope.intentSeed),
  };
  const committed = async () => {
    const outcome = await context.repositories.commandOutcomes.get(descriptor);
    if (!outcome) return false;
    assertIdempotentIntent(outcome, descriptor);
    return true;
  };
  if (await committed()) return;
  if (!envelope.intentSeed.joinRequestId && !envelope.intentSeed.expectedHouseholdId) {
    throw new ApplicationError("HOUSEHOLD_STATE_CHANGED", "Refresh the household before trying again.");
  }
  try {
    await runWithCommandEnvelope(envelope, work);
  } catch (error) {
    if (!await committed()) throw error;
  }
}

/** Frozen product rule: trim Household names and reject only empty text. */
export const householdNameInput = z.string().trim().min(1);

export const commandIdentifierInput = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9._:-]+$/, "A valid identifier is required.");
