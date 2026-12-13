import "server-only";
import { assertCommandOutcome, type CommandOutcome } from "@/application/idempotency/command-idempotency";
import { ApplicationError } from "@/application/errors/application-error";
import { commandId, userId } from "@/domain/shared/identifiers";
import { providerInstant } from "./mappers.server";

/** Both repository replay and post-commit recovery must validate the same row. */
export function mapStoredOutcome(
  row: Record<string, unknown>,
  descriptor: { actorId: string; commandId: string; commandType: string },
): CommandOutcome {
  if (row.actorId !== descriptor.actorId || row.commandType !== descriptor.commandType ||
      row.commandId !== descriptor.commandId || typeof row.resourceId !== "string" || typeof row.intentDigest !== "string") {
    throw new ApplicationError("MALFORMED_PERSISTED_DATA", "Stored command outcome identity is invalid.");
  }
  const outcome = {
    actorId: userId(String(row.actorId)),
    commandType: row.commandType as CommandOutcome["commandType"],
    commandId: commandId(String(row.commandId)),
    intentDigest: String(row.intentDigest),
    resourceId: String(row.resourceId),
    completedAt: providerInstant(row.completedAt),
  } satisfies CommandOutcome;
  assertCommandOutcome(outcome);
  return Object.freeze(outcome);
}
