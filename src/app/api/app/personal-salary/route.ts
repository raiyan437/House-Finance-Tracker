import type { NextRequest } from "next/server";
import { savePersonalSalary } from "@/infrastructure/appwrite/runtime/product-commands.server";
import { runTrustedCommand } from "@/infrastructure/appwrite/runtime/read-route.server";
import { personalSalaryInput } from "@/infrastructure/appwrite/runtime/personal-command-input.server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return runTrustedCommand(request, personalSalaryInput, (context, input) =>
    savePersonalSalary(context, input as { month: string; amount: string; revision: number; commandId: string }));
}
