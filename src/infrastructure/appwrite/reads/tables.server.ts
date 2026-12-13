import "server-only";
import { Query, type TablesDB } from "node-appwrite";
import type { Models } from "node-appwrite";
import { ApplicationError } from "@/application/errors/application-error";
import { DATABASE_ID } from "../schema/definitions";
import { isMissingRow, normalizedProviderFailure } from "./provider-errors.server";

/** Complete reads must prove exhaustion before returning a financial ledger. */
const MAX_ROWS_PER_TABLE = 5_000;
const PAGE_SIZE = 100;

export type AppwriteRow = Models.Row & Record<string, unknown>;

export interface TablesReader {
  getRow(tableId: string, rowId: string): Promise<AppwriteRow | undefined>;
  listRows(tableId: string, queries?: readonly string[]): Promise<readonly AppwriteRow[]>;
  listRowsBounded(tableId: string, queries: readonly string[] | undefined, maxRows: number): Promise<readonly AppwriteRow[]>;
}

export interface TablesReaderOptions {
  /** Provider transaction scope: staged writes of this transaction are visible. */
  readonly transactionId?: string;
}

class ProviderTablesReader implements TablesReader {
  constructor(private readonly tablesDB: TablesDB, private readonly options: TablesReaderOptions = {}) {}

  async getRow(tableId: string, rowId: string): Promise<AppwriteRow | undefined> {
    try {
      return (await this.tablesDB.getRow({ databaseId: DATABASE_ID, tableId, rowId, transactionId: this.options.transactionId })) as AppwriteRow;
    } catch (error) {
      if (isMissingRow(error)) return undefined;
      throw normalizedProviderFailure(error);
    }
  }

  async listRows(tableId: string, queries: readonly string[] = []): Promise<readonly AppwriteRow[]> {
    const rows = await this.listRowsBounded(tableId, queries, MAX_ROWS_PER_TABLE + 1);
    if (rows.length > MAX_ROWS_PER_TABLE) {
      throw new ApplicationError("PERSISTENCE_FAILURE", "The production data plane returned an unexpected data volume.");
    }
    return rows;
  }

  async listRowsBounded(tableId: string, queries: readonly string[] = [], maxRows: number): Promise<readonly AppwriteRow[]> {
    if (!Number.isInteger(maxRows) || maxRows <= 0) return [];
    const rows: AppwriteRow[] = [];
    let cursor: string | undefined;
    try {
      do {
        const remaining = maxRows - rows.length;
        const pageLimit = Math.min(PAGE_SIZE, remaining);
        const pageQueries = [...queries, Query.limit(pageLimit)];
        const page = await this.tablesDB.listRows({
          databaseId: DATABASE_ID,
          tableId,
          queries: cursor ? [...pageQueries, Query.cursorAfter(cursor)] : pageQueries,
          transactionId: this.options.transactionId,
        });
        rows.push(...(page.rows as AppwriteRow[]));
        if (page.rows.length < pageLimit || rows.length >= maxRows) break;
        const next: string | undefined = page.rows.at(-1)?.$id;
        if (!next || next === cursor) throw new ApplicationError("PERSISTENCE_FAILURE", "Pagination did not advance.");
        cursor = next;
      } while (cursor && rows.length < maxRows);
    } catch (error) {
      throw normalizedProviderFailure(error);
    }
    return rows.slice(0, maxRows);
  }
}

export function createTablesReader(tablesDB: TablesDB, options?: TablesReaderOptions): TablesReader {
  return new ProviderTablesReader(tablesDB, options);
}
