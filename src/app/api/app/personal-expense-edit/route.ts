import type { NextRequest } from "next/server";
import { editPersonalExpense } from "@/infrastructure/appwrite/runtime/product-commands.server";
import { runTrustedCommand } from "@/infrastructure/appwrite/runtime/read-route.server";
import { personalExpenseEditInput } from "@/infrastructure/appwrite/runtime/personal-command-input.server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return runTrustedCommand(request, personalExpenseEditInput, (context, input) =>
    editPersonalExpense(context, input as { id: string; revision: number; name: string; date: string; amount: string; commandId: string }));
}
