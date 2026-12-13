import type { NextRequest } from "next/server";
import { z } from "zod";
import { renameHousehold } from "@/infrastructure/appwrite/runtime/product-commands.server";
import { runTrustedCommand } from "@/infrastructure/appwrite/runtime/read-route.server";

import { runHouseholdCommand, commandIdentifierInput, householdNameInput } from "@/infrastructure/appwrite/runtime/household-command-input.server";

export const dynamic = "force-dynamic";

const schema = z.object({ expectedHouseholdId: commandIdentifierInput.optional(), name: householdNameInput, commandId: commandIdentifierInput });

export async function POST(request: NextRequest) {
  return runTrustedCommand(request, schema, async (context, input) => {
    const intentSeed = { expectedHouseholdId: input.expectedHouseholdId, name: String(input.name) };
    return runHouseholdCommand(context, { commandType: "rename-household", commandId: String(input.commandId), intentSeed }, () =>
      renameHousehold(context, String(input.name)));
  });
}
