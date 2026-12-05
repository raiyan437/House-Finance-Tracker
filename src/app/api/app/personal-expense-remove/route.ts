import type { NextRequest } from "next/server";
import { removePersonalExpense } from "@/infrastructure/appwrite/runtime/product-commands.server";
import { runTrustedCommand } from "@/infrastructure/appwrite/runtime/read-route.server";
import { personalExpenseRemoveInput } from "@/infrastructure/appwrite/runtime/personal-command-input.server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return runTrustedCommand(request, personalExpenseRemoveInput, (context, input) =>
    removePersonalExpense(context, input as { id: string; revision: number; commandId: string }));
}
