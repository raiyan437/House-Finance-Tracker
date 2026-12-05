import "server-only";


import type { ApplicationRepositories, CurrentSession } from "@/application/repositories";
import { PRODUCTION_R4_CAPABILITIES, type ProductCapabilities } from "@/application/runtime-capabilities";
import { HouseFinanceApplication, type ApplicationValues, type Dependencies, type GeneratedIdKind } from "@/application/services/application-services";
import { userId, type UserId } from "@/domain/shared/identifiers";
import { ApplicationError } from "@/application/errors/application-error";
import { isoInstant, type IsoInstant } from "@/domain/shared/instant";
import { AppwriteCommandPersistence } from "./command-persistence.server";
import { classifyAccount, ensureProfile, isInvalidSession, AUTH_THROTTLE_RULES } from "../auth/account-service.server";
import { enforceAuthThrottle } from "../auth/throttle.server";
import { AuthError } from "../auth/auth-errors.server";
import { createAppwriteAuthClients } from "../auth/clients.server";
import { loadAppwriteServerConfig } from "../config";

import { createAppwriteReadRepositories, createTablesReader, type AppwriteReadRepositories } from "../reads/read-repositories.server";
import type { TablesReader } from "../reads/tables.server";
import { ActorRequiredError, type TrustedActorResolution } from "./actor.server";
import { createServerBackdatedConfirmationAuthority } from "./backdated-confirmation.server";
import { ReceiptOperations } from "./receipt-operations.server";
import { AppwritePrivateImageStorage } from "./receipt-storage.server";
import { AvatarOperations } from "./avatar-operations.server";
import { personalActionsForOwner, type PersonalActions } from "@/application/personal/personal-ledger";
import { AppwritePersonalLedger } from "./personal-ledger.server";
import { guardRowId } from "../ids";
import { isExpenseRetentionCurrent, retainedExpenseDateCutoff, runMaintenance } from "../../../../functions/maintenance/src/main.js";

export interface TrustedActor {
  readonly userId: UserId;
  readonly email: string;
}

/**
 * Request-scoped trusted context for the production read plane. The actor is
 * resolved exclusively from the HttpOnly Appwrite session cookie; no client
 * payload can influence identity. The repository set is read-only by
 * construction: write-bearing interface members exist only as unreachable
 * guards that R2's command adapters will replace.
 */
export interface ProductRequestContext {
  readonly actor: TrustedActor;
  readonly repositories: AppwriteReadRepositories;
  readonly tables: TablesReader;
  readonly dependencies: Dependencies;
  readonly application: HouseFinanceApplication;
  readonly personalActions: PersonalActions;
  readonly receiptOperations: ReceiptOperations;
  readonly avatarOperations: AvatarOperations;
  /** Authenticated rollover cleanup before returning a newly opened data window. */
  ensureCurrentRetention(): Promise<void>;
  readonly capabilities: ProductCapabilities;
  /** Opaque HMAC-windowed throttle for house-code lookup/generation reads. */
  enforceHouseCodeThrottle(identityParts: readonly string[]): Promise<void>;
}

const COMPACT_ID_PREFIX: Record<GeneratedIdKind, string> = {
  user: "u",
  household: "h",
  "join-request": "j",
  expense: "e",
  "expense-comment": "m",
  settlement: "s",
  card: "c",
  receipt: "r",
  audit: "a",
  command: "k",
};

/**
 * Production identifiers stay within provider row-id constraints (<=36 chars,
 * [A-Za-z0-9._-]) while remaining opaque and collision-resistant.
 */
function nextCompactId(kind: GeneratedIdKind): string {
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
  let suffix = "";
  for (let index = 0; index < 20; index += 1) {
    const bytes = new Uint32Array(1);
    crypto.getRandomValues(bytes);
    suffix += alphabet[(bytes[0] ?? 0) % alphabet.length];
  }
  return `${COMPACT_ID_PREFIX[kind]}${suffix}`;
}

function serverApplicationValues(): ApplicationValues {
  return {
    now: (): IsoInstant => isoInstant(new Date().toISOString()),
    nextId: nextCompactId,
    nextHouseholdCodeCandidate: (): string => {
      const bytes = new Uint32Array(1);
      crypto.getRandomValues(bytes);
      const unbiasedLimit = 4_000_000_000;
      const value = bytes[0] ?? 0;
      const bounded = value >= unbiasedLimit ? value % unbiasedLimit : value;
      return String(bounded % 1_000_000_000).padStart(9, "0");
    },
  };
}

class TrustedSession implements CurrentSession {
  constructor(private readonly actorId: UserId) {}
  async getCurrentUserId(): Promise<UserId> {
    return this.actorId;
  }
  subscribe(): () => void {
    // Server request scope has no live session stream; reconstruction happens
    // per request and on client focus refresh.
    return () => undefined;
  }
}

/**
 * Resolves the trusted actor from the HttpOnly session secret, mirroring the
 * authentication restore semantics (verified account + idempotent Profile
 * bootstrap). Verification-only sessions never resolve to a product actor.
 */
export async function resolveTrustedActor(sessionSecret: string | undefined): Promise<TrustedActorResolution> {
  if (!sessionSecret) return Object.freeze({ status: "anonymous" });
  const config = loadAppwriteServerConfig();
  if (!config.ok || !config.value) return Object.freeze({ status: "provider-unavailable" });
  const clients = createAppwriteAuthClients(config.value);
  try {
    const account = await clients.sessionAccount(sessionSecret).get();
    const access = classifyAccount(account);
    if (access !== "authenticated") return Object.freeze({ status: access });
    await ensureProfile(clients.tablesDB(), account);
    return Object.freeze({ status: "authenticated", userId: userId(account.$id), email: account.email });
  } catch (error) {
    const candidate = error as { code?: unknown; type?: unknown };
    if (isInvalidSession(error)) return Object.freeze({ status: "anonymous" });
    console.error("[trusted-actor] provider failure", {
      code: typeof candidate?.code === "number" ? candidate.code : "unknown",
      type: typeof candidate?.type === "string" ? candidate.type : "unknown",
    });
    return Object.freeze({ status: "provider-unavailable" });
  }
}

export function buildProductRequestContext(actor: TrustedActor): ProductRequestContext {
  const config = loadAppwriteServerConfig();
  if (!config.ok || !config.value) {
    throw new Error("Production data plane configuration is unavailable.");
  }
  const clients = createAppwriteAuthClients(config.value);
  const tablesDB = clients.tablesDB();
  const tables = createTablesReader(tablesDB);
  const values = serverApplicationValues();
  const ensureCurrentRetention = async () => {
    const now = values.now();
    const nowDate = new Date(now);
    const cutoffDate = retainedExpenseDateCutoff(nowDate);
    if (await isExpenseRetentionCurrent(tablesDB, cutoffDate)) return;
    const logicalKey = "maintenance:request-trigger";
    const rowId = guardRowId(logicalKey);
    const transaction = await tablesDB.createTransaction({ ttl: 60 });
    const transactionId = String(transaction.$id);
    let claimed = false;
    try {
      let row: Record<string, unknown> | undefined;
      try {
        row = await tablesDB.getRow({ databaseId: "hft", tableId: "coordination_guards", rowId, transactionId }) as Record<string, unknown>;
      } catch (error) {
        if (Number((error as { code?: unknown })?.code) !== 404) throw error;
      }
      if (row && (
        row.logicalKey !== logicalKey ||
        !Number.isSafeInteger(Number(row.counter)) ||
        !Number.isSafeInteger(Number(row.version)) ||
        Number(row.version) < 1 ||
        Number(row.version) >= Number.MAX_SAFE_INTEGER
      )) {
        throw new Error("The retention request guard is malformed.");
      }
      if (!row || Number(row.counter) <= nowDate.getTime()) {
        const data = row
          ? { ownerValue: String(actor.userId), counter: nowDate.getTime() + 60_000, version: Number(row.version) + 1 }
          : { logicalKey, ownerValue: String(actor.userId), counter: nowDate.getTime() + 60_000, version: 1, createdAt: String(now) };
        if (row) await tablesDB.updateRow({ databaseId: "hft", tableId: "coordination_guards", rowId, data, transactionId });
        else await tablesDB.createRow({ databaseId: "hft", tableId: "coordination_guards", rowId, data, transactionId });
        claimed = true;
      }
      await tablesDB.updateTransaction({ transactionId, commit: true });
    } catch (error) {
      await tablesDB.updateTransaction({ transactionId, rollback: true }).catch(() => undefined);
      if (Number((error as { code?: unknown })?.code) === 409) return;
      throw error;
    }
    if (!claimed) return;
    try {
      await runMaintenance({ tables: tablesDB, storage: clients.storage(), now: nowDate, budgetMs: 8_000 });
    } catch {
      throw new ApplicationError("PERSISTENCE_FAILURE", "The current expense window could not be prepared.");
    }
  };
  const authSecret = config.value.authSecret;
  const backdatedConfirmationAuthority = createServerBackdatedConfirmationAuthority(authSecret, values.now);
  const commandPersistence = new AppwriteCommandPersistence(tablesDB, backdatedConfirmationAuthority);
  const repositories = createAppwriteReadRepositories(tables, actor.userId, actor.email, {
    now: values.now,
    readInTransaction: async <T,>(work: (snapshot: TablesReader) => Promise<T>): Promise<T> => {
      const transaction = await tablesDB.createTransaction({ ttl: 60 });
      const transactionId = String(transaction.$id);
      try {
        const result = await work(createTablesReader(tablesDB, { transactionId }));
        await tablesDB.updateTransaction({ transactionId, commit: true });
        return result;
      } catch (error) {
        await tablesDB.updateTransaction({ transactionId, rollback: true }).catch(() => undefined);
        throw error;
      }
    },
  });
  const dependencies: Dependencies = {
    repositories: repositories as unknown as ApplicationRepositories,
    atomic: commandPersistence,
    session: new TrustedSession(actor.userId),
    values,
    backdatedConfirmationAuthority,
  };
  const application = new HouseFinanceApplication(dependencies);
  const personalActions = personalActionsForOwner(
    new AppwritePersonalLedger(tablesDB, actor.userId, repositories.memberships, repositories.households, repositories.expenses, values.now),
    actor.userId,
    values.now,
  );
  const privateImageStorage = new AppwritePrivateImageStorage(clients.storage());
  const receiptOperations = new ReceiptOperations(
    tablesDB,
    privateImageStorage,
    actor.userId,
    () => String(values.now()),
  );
  const avatarOperations = new AvatarOperations(tablesDB, privateImageStorage, actor.userId, () => String(values.now()));
  return Object.freeze({
    actor,
    repositories,
    tables,
    dependencies,
    application,
    personalActions,
    receiptOperations,
    avatarOperations,
    ensureCurrentRetention,
    capabilities: PRODUCTION_R4_CAPABILITIES,
    enforceHouseCodeThrottle: async (identityParts: readonly string[]) => {
      if (!authSecret) {
        throw new AuthError("PROVIDER_UNAVAILABLE", "The service is temporarily unavailable.");
      }
      await enforceAuthThrottle(tablesDB, {
        secret: authSecret,
        rule: AUTH_THROTTLE_RULES.houseCodeLookup,
        identityParts,
      });
    },
  });
}

export function requireActor(resolution: TrustedActorResolution): TrustedActor {
  if (resolution.status !== "authenticated") throw new ActorRequiredError();
  return { userId: resolution.userId, email: resolution.email };
}
