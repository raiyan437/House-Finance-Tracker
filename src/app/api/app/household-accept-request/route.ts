import type { NextRequest } from "next/server";
import { z } from "zod";
import { acceptJoinRequest } from "@/infrastructure/appwrite/runtime/product-commands.server";
import { runTrustedCommand } from "@/infrastructure/appwrite/runtime/read-route.server";
import { runHouseholdCommand } from "@/infrastructure/appwrite/runtime/household-command-input.server";

export const dynamic = "force-dynamic";

const schema = z.object({ joinRequestId: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9._:-]+$/, "A valid identifier is required."), commandId: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9._:-]+$/, "A valid identifier is required.") });

export async function POST(request: NextRequest) {
  return runTrustedCommand(request, schema, async (context, input) => {
    const intentSeed = { joinRequestId: String(input.joinRequestId) };
    return runHouseholdCommand(context, { commandType: "accept-join-request", commandId: String(input.commandId), intentSeed }, () =>
      acceptJoinRequest(context, String(input.joinRequestId)));
  });
}
