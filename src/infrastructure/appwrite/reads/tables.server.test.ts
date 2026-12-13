import { describe, expect, it, vi } from "vitest";
import type { TablesDB } from "node-appwrite";
import { createInMemoryTablesDB, InMemoryTablesReader } from "./in-memory-tables-reader.helper";
import { createTablesReader } from "./tables.server";

function fixture(size: number) {
  const reader = new InMemoryTablesReader();
  reader.seed("expenses", Array.from({ length: size }, (_, index) => ({ $id: "e" + index })));
  const { tablesDB } = createInMemoryTablesDB(reader);
  return createTablesReader(tablesDB as unknown as TablesDB);
}

describe("complete ledger reads", () => {
  it.each([0, 99, 100, 101, 4999, 5000])("reads all %i records", async size => {
    const rows = await fixture(size).listRows("expenses");
    expect(new Set(rows.map(row => row.$id)).size).toBe(size);
  });

  it("distinguishes a deliberately bounded read from incomplete financial inputs", async () => {
    const reader = fixture(5001);
    await expect(reader.listRows("expenses")).rejects.toMatchObject({ code: "PERSISTENCE_FAILURE" });
    await expect(reader.listRowsBounded("expenses", [], 2)).resolves.toHaveLength(2);
  });

  it("fails on repeated cursors and unavailable continuations", async () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ $id: String(i) }));
    const listRows = vi.fn().mockResolvedValue({ rows });
    const reader = createTablesReader({ listRows } as unknown as TablesDB);
    await expect(reader.listRows("expenses")).rejects.toMatchObject({ code: "PERSISTENCE_FAILURE" });
    expect(listRows).toHaveBeenCalledTimes(2);
    listRows.mockResolvedValueOnce({ rows }).mockRejectedValueOnce({ code: 503 });
    await expect(reader.listRows("expenses")).rejects.toMatchObject({ code: "PERSISTENCE_FAILURE" });
  });
});
