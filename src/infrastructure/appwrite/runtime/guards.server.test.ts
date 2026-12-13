import { describe, expect, it, vi } from "vitest";
import type { TablesDB } from "node-appwrite";
import { CommandGuardEngine } from "./guards.server";
import type { CommandTransaction } from "./tx-runner.server";

describe("membership guard release", () => {
  it.each([401, 403, 404, 409, 429, 500, 503, "ETIMEDOUT"])("propagates provider error %s", async code => {
    const error = { code, type: "table_not_found" };
    const tables = { getRow: vi.fn().mockRejectedValue(error), deleteRow: vi.fn() };
    const engine = new CommandGuardEngine(tables as unknown as TablesDB, { id: "tx" } as CommandTransaction, "");
    await expect(engine.release("active-membership", "u1")).rejects.toEqual(error);
    expect(tables.deleteRow).not.toHaveBeenCalled();
  });

  it("treats only a missing row as an already completed release", async () => {
    const tables = { getRow: vi.fn().mockRejectedValueOnce({ code: 404, type: "row_not_found" })
      .mockResolvedValueOnce({ $id: "wrong", logicalKey: "active-membership:u2" }), deleteRow: vi.fn() };
    const engine = new CommandGuardEngine(tables as unknown as TablesDB, { id: "tx" } as CommandTransaction, "");
    await engine.release("active-membership", "u1");
    await expect(engine.release("active-membership", "u1")).rejects.toThrow();
    expect(tables.deleteRow).not.toHaveBeenCalled();
  });
});
