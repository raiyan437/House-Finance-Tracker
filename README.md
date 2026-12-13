# House Finance Tracker

Private shared household expense tracking with exact integer-poisha financials, implemented through Raiyan's AIDOS workflow.

## Current status

The production app runs on Appwrite. Local development uses IndexedDB and fixture identities. The current release, pending candidate, and rollout checks are recorded together. [Production app](https://house-finance-tracker.appwrite.network) · [Project state](docs/ai/PROJECT_STATE.md) · [Active plan](docs/ai/work/ACTIVE_PLAN.md)

## Commands

The accepted redesign and local optimization are recorded in [the optimization verification report](docs/ai/work/OPTIMIZATION_VERIFICATION_2026-10-12.md). These changes require a code deployment only; they introduce no schema, data, permission or maintenance-worker migration. The shadcn scaffolding CLI is development-only, while the UI uses shared components and the three required Radix state variants in `globals.css`.

- `npm run dev` - start local development.
- `npm run lint` - run ESLint.
- `npm run typecheck` - run strict TypeScript checks.
- `npm test` - run Vitest and React Testing Library tests.
- `npm run test:watch` - run unit tests in watch mode.
- `npm run test:architecture` - enforce source dependency boundaries.
- `npm run test:e2e` - run all local Playwright specs in Chromium and the selected Firefox and WebKit journeys.
- `npm run benchmark:history` - measure synthetic 1/5/10-year ledgers and the retained Expense window through the read and projection paths. See [the latest measurements](docs/ai/PROJECT_STATE.md#local-optimization-and-regression--2026-12-06).
- `npm run build` - create a production build.
- `npm run appwrite:retention-check -- --expect-clean` - inspect Appwrite rows, file references and household balances without writing. Add `--expect-digest <prior-digest>` to compare each member’s balance with an earlier check. A mismatch or unfinished cleanup fails the check. Investigate missing references before considering removal.
- `npm run appwrite:backup -- --online-copy` - create a private, manual recovery copy under `~/hft-backups` while the service runs. The tool compares two inventories and checks each stored image. It stops on drift or pending cleanup. This copy covers application tables and files, excludes Auth credentials and has no automatic rotation. Protect the folder because older copies can contain deleted data.
- `npm run appwrite:backup -- --verify <directory>` - recheck a copy offline. Use the normal paused-writer export for a controlled migration and an isolated project for a restore exercise.
- `npm run r5:receipt-fixtures` - create checksum-pinned Receipt acceptance fixtures outside Git.
- `npm run r5:decompression-fixture` - create the deterministic decompression-heavy rejection fixture outside Git.
- `npm run r5:provider-status -- --site <site-id>` - print a sanitized, read-only provider status when the local operator credential has the required scopes.

To reproduce CI’s local browser job, set `APP_COMPOSITION=local` and `HFT_CRITICAL_E2E=1`, leave `PLAYWRIGHT_BASE_URL` unset, and run `npm run test:e2e -- --workers=2 --retries=0`. Chromium runs all local suites. Firefox and WebKit run the tagged core journeys. Local financial fixtures use a fixed browser date and WebKit uses disposable persistent profiles for native IndexedDB Blob writes.

For Appwrite session fixtures and anonymous browser checks, build with `npm run build:appwrite`, then run the same Playwright command with `APP_COMPOSITION=appwrite` and `SESSION_RESILIENCE_E2E=1`. The fixture job uses the local production build. Live authenticated smoke tests require the separate `AUTH_SMOKE=1` opt-in and test credentials. Playwright retains first-failure traces and CI retains local browser failure artifacts for seven days.

## Dependency boundaries

```text
Presentation -> Application -> Domain
                        ^
                        |
           Repository interfaces
                        ^
                        |
              Infrastructure
```

- `src/domain`: pure TypeScript business and financial rules (no React, no storage, no framework).
- `src/application`: use cases, projections, validation schemas, and repository interfaces.
- `src/infrastructure`: replaceable local IndexedDB and implemented server-only Appwrite adapters, plus runtime composition.
- `src/presentation`: feature UI composed from application projections.
- `src/app`: Next.js routes; route pages stay Server Components behind one client composition root.

Charts are isolated to a single lazily loaded boundary (`presentation/analytics/analytics-charts*.client.tsx`); Recharts never enters the initial Dashboard/Report route graphs.

Appwrite work is restricted to the currently authorized release phase; completing one release phase does not authorize the next.

The accepted mobile layouts, glass navigation/performance and idle-loader/phone-date refinements are deployed in the completed code-only release. See [deployment readiness](docs/ai/work/DEPLOYMENT_READINESS_2026-10-14.md), [the release plan](docs/ai/work/UI_RELEASE_PLAN_2026-10-14.md) and [production closeout](docs/ai/work/PRODUCTION_UI_RELEASE_2026-10-14.md). The proposed color treatment remains reverted.

## v1.4 in-app notifications

v1.4.0 provides recipient-specific, in-app-only notifications: the Dashboard bell shows the latest five, and `/notifications` exposes retained history for the current plus previous two Asia/Dhaka calendar months. Read state is stored as nullable `readAt`; both surfaces offer server-authoritative Mark all as read for every retained unread row in bounded batches. An active Expense creator explicitly receives another member's comment notification, while the commenter and former creator do not. Notifications are ephemeral product context, not an audit log, financial source of truth, or command-outcome replacement. Push, email, SMS, Messaging, and Realtime remain out of scope. Schema V8 is applied and the existing maintenance Function performs notification expiry.

Project decisions and phase authorization live in [`docs/ai`](docs/ai/README.md).
