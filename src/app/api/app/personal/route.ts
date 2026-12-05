import type { NextRequest } from "next/server";
import { getPersonalMonth } from "@/infrastructure/appwrite/runtime/product-reads.server";
import { parseSearch, readInput, runProductRead } from "@/infrastructure/appwrite/runtime/read-route.server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return runProductRead(request, (context) => {
    const input = parseSearch(request, { month: readInput.month });
    return getPersonalMonth(context, String(input.month));
  });
}
