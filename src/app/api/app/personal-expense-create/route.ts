import type { NextRequest } from "next/server";
import { createPersonalExpense } from "@/infrastructure/appwrite/runtime/product-commands.server";
import { runTrustedCommand } from "@/infrastructure/appwrite/runtime/read-route.server";
import { personalExpenseCreateInput } from "@/infrastructure/appwrite/runtime/personal-command-input.server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return runTrustedCommand(request, personalExpenseCreateInput, (context, input) =>
    createPersonalExpense(context, input as { name: string; date: string; amount: string; commandId: string }));
}
