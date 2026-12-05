# Whole-project optimization plan — 2026-10-17

## Authorization and outcome

The owner requests a plan to improve whole-project performance, reduce code as much as practical, and suggest other worthwhile improvements. **OPT0 planning is complete; implementation is not authorized by this request.** OPT1–OPT6 below are proposals to approve and execute one phase at a time through `ACTIVE_PLAN.md`. Previous optimization and release approvals do not authorize new execution or deployment.

The intended outcome is faster loading and interactions, fewer unnecessary reads/renders, and less duplicated implementation, with the accepted appearance and behavior preserved. Minimize the code needed to express and verify the product clearly. Source compression, fewer files, and fewer lines alone are not performance outcomes; deleting checks or introducing a generic framework to hide duplication is not an acceptable reduction.

This plan is based on local source inspection and existing verification records. No fresh browser timings, builds, tests, dependency audit, or production inspection were performed during planning. Performance benefits remain hypotheses until OPT1 measures them.

## Fixed constraints

- Preserve exact integer-poisha calculations, deterministic allocation/order, confirmed history, former-member and legacy-percentage restrictions, and date semantics.
- Preserve server-derived authority, owner-private Card projections, Receipt/Avatar isolation, OCC, transactional guards, validation/error precedence, command idempotency, and uncertain-write/partial-success recovery.
- Preserve the original restored colors, accepted desktop/mobile layouts, glass motion, reduced motion, keyboard/focus behavior, chart data/labels, and mounted form drafts.
- Keep application/domain logic independent of React, Next.js, Appwrite, and IndexedDB. Maintain both local and production compositions.
- Use the existing zero-additional-cost stack. No paid monitoring, new cache service, provider/schema/index/permission change, persisted balance/analytics aggregate, background subscription, or new product feature is included.
- No live user-data reads are needed for implementation measurement. Use synthetic fixtures and intercepted Appwrite-mode browser tests with a mandatory API barrier. Production deployment, push/merge into its deployment branch, and provider operations require their own later authorization.
- Before application changes, consult the installed Next.js guides for the exact affected APIs. Planning inspected the bundled lazy-loading guide; charts and composition roots already use dynamic imports.

## Evidence and prioritized opportunities

The earlier [O0–O3 cleanup](OPTIMIZATION_VERIFICATION_2026-10-12.md), [history-read optimization](HISTORY_READ_BENCHMARK_2026-10-11.md), and [glass performance repair](GLASS_MOTION_PERFORMANCE_2026-10-14.md) are completed baselines. Do not repeat their claimed savings or restore removed code. This checkout contains 457 files under `src`, including 117 `*.test.*` files. A mechanical count of non-test `.ts`, `.tsx`, and `.css` files is 338 files / 1,439,808 bytes; this includes helpers and declarations and is not directly comparable to differently scoped historical counts.

| Priority | Current evidence | Proposed improvement | Evidence required before keeping it |
| --- | --- | --- | --- |
| High | `loadBootstrap` calls `getCurrentAccessState` directly and through `sessionView` in `src/infrastructure/appwrite/runtime/product-reads.server.ts`. | Resolve identical Household access once inside this bootstrap request and pass its result to the session projection. | Lower provider read count and equivalent payload/error/authorization behavior for all access states. |
| High | `listHouseholdExpenses` in `src/application/services/expense-service.ts` requests one private Card snapshot for each actor-created Card Expense. The historical 10-year fixture attributes 150 of 175 requests to those lookups. | Evaluate a narrow owner-scoped bulk repository operation with bounded chunks and concurrency. Retain per-Expense/owner/Household checks and detail-path behavior. | Local/Appwrite parity, missing/malformed/foreign-row coverage, lower request count, and no latency regression in small histories. Historical counts are not a fresh benchmark. |
| High | Every successful bootstrap rebuilds ready-state actions in `src/app/_providers/production-application-runtime.client.tsx`. Expenses depends on the broad runtime object; Dashboard and NotificationBell depend on rebuilt actions. | Measure resulting request/render fan-out and stabilize action/context boundaries only with an explicit refresh signal that preserves required data refresh. | Fewer redundant reads/renders; focus recovery and every successful mutation still refresh authoritative data; no stale capabilities, business date, identity, Household state, or drafts. Merely removing effect dependencies is prohibited. |
| Medium | Expenses renders eight rows per page but fetches/projects the complete authorized history. | Profile complete-history projection and payload cost; consider an internal list-specific projection only if material and contract-equivalent. | Same all-month search/filter/sort, totals, former payers, comments, status, and pagination. Server pagination/changed response contracts need a separate design review before adoption. |
| Medium | Appwrite row mappers construct many Zod object schemas inside mapping functions; IndexedDB already reuses module-level schemas. | Measure schema-construction CPU and, if useful, hoist immutable Appwrite schemas locally. | Same accepted/rejected records, normalization, redaction, and stable errors; no merging of provider and local record formats. |
| Medium | Expense form/detail and runtime files remain large despite prior feature extraction. CSS spans global, phone, and glass stylesheets. | Remove proven duplicate rendering/helpers and superseded CSS in small groups; extract only cohesive code where it simplifies ownership. | Net simplification with stable hook/form/object-URL ownership and screenshot/interaction parity. File size alone does not justify a rewrite. |
| Lower | Charts are already lazy-loaded. Category icons use `next/image` with `unoptimized`; the twelve local PNGs total roughly 210 KB and appear in small slots. | Measure actual loaded chunks/images first; evaluate smaller local derivatives only if transfer savings justify visual risk. | Route-specific transfer reduction with crisp 1×/2×/3× display, identical layout, retained originals/source attribution, and no transformation of private Receipt/Avatar content. |
| Supporting | Critical CI uses `--retries=0` while global traces use `on-first-retry`; analytics/notification suites are not explicit entries in the critical-job command. | Retain useful first-failure traces and explicitly select the affected analytics/notification/runtime regressions during optimization. | Enumerated test selection and bounded artifact/runtime cost; retain assertions and report original failures plus any corrected replays. |

Whole-project review includes auth, commands, domain math, local persistence, image/storage operations, maintenance/recovery scripts, dependencies, and CI. Reviewed areas may deliberately receive no changes. Transaction/authentication checks and operational entry points must not be removed because an import scan cannot find a caller.

## Separate correctness decision: history overflow

The existing [5,000-row finding](HISTORY_READ_BENCHMARK_2026-10-11.md) remains present in `src/infrastructure/appwrite/reads/tables.server.ts`: the reader stops at the cap, while the rejection condition only checks a greater count. At 5,001 matching rows it can silently omit history and therefore misstate balances/recommendations. Current production volume is not inspected or asserted by this plan.

**Recommended REQUIREMENT CHANGE, pending owner approval:** when a complete-history read reaches 5,000, probe for one additional matching row; reject overflow with the existing `PERSISTENCE_FAILURE` boundary before projecting financial results. Accept exactly 5,000 complete rows. Do not raise the cap or return a partial ledger. Intentionally bounded notification pages remain distinct from complete-history reads.

Impact: one extra read at the boundary; no schema/data migration; an explicit unavailable/error state instead of incomplete financial output above the supported envelope. Verify 4,999/5,000/5,001 rows, authorized filtering, cursors, and read failures. This is a separate approval item, preferably addressed before increasing supported history volume. OPT1 can measure below-cap workloads without that decision; no optimization may claim overflow safety until the separate change is approved and verified.

## Sequential phases and gates

### OPT1 — Reproducible baseline and ranked scope

Entry: owner approves OPT1 and the active plan names it as the sole implementation phase.

1. Preserve the complete current working tree, including existing uncommitted release closeout documents, and record source/configuration hashes. Identify which files each later candidate may change; protect everything else. Record Node/npm, lockfile, composition, viewport/browser, and fixture configuration.
2. Establish correctness with existing unit/integration/architecture tests, lint/types, and local/Appwrite optimized builds. Run synthetic benchmark measurements separately from builds/tests, using the existing `benchmark:history` harness as the starting point.
3. Measure cold/warm Dashboard, Expenses, Add/Edit/Details, Settlements, Cards, Household, Profile, Monthly Report, and Notifications. Exercise month/filter changes, navigation, bell opening, typing/split preview, session resume, and an intercepted mutation followed by refresh. Include representative phone/desktop and CPU/network constraints; no real financial writes.
4. Record browser and provider request counts, rows/payload bytes, route-loaded compressed JS/CSS/images, render counts, long tasks, layout/paint work, and response-to-usable-content/interaction timing. Distinguish full emitted assets from files actually downloaded by a route. Separate provider-stand-in CPU from real network latency. For repeatable hot paths use at least 30 measured samples after warmup and report median/p95 with sample count; label smaller cold-run samples and all lab limitations.
5. Produce a ranked worklist with expected benefit, risk, touched boundaries, verification, and phase budgets. Use `performance.now`, browser tooling, React profiling, and existing tests rather than adding a monitoring dependency.

Exit: retained baseline, clean/diagnosed checks, repeatable measurements, and a small evidence-backed scope for OPT2. Set regression tolerances before changes using observed run-to-run variation. Target at least 20% improvement for a selected slow path where feasible; this is a provisional goal, not a promised project-wide speedup. Drop candidates whose benefits do not exceed measurement noise or justify their complexity.

### OPT2 — Reduce production read work

Entry: owner approves the specific measured candidates from OPT1, including any narrow repository contract extension.

Implement one candidate at a time, starting with duplicate bootstrap access resolution, then owner-scoped snapshot batching if justified. Keep batching/query limits bounded and verify query support against available primary/provider evidence before relying on it. Do not add indexes or alter permissions under this phase. Avoid global/request-crossing caches and do not memoize transactional rereads. Consider schema hoisting only if the profile identifies meaningful cost.

Exit: equivalent output and failures across adapters; strict privacy and history validation; lower provider work/CPU for the targeted scenario; no unexplained baseline regression. Re-run the history harness and relevant read/parity/service suites. Record request counts independently of latency, and keep the original implementation reference for comparison/rollback.

### OPT3 — Reduce redundant client work

Entry: owner approves measured render/read fan-out candidates after OPT2 closes.

Stabilize action boundaries and narrow consumer subscriptions/dependencies only where profiling supports it. Keep session checks, data refresh revisions, and action identity separate enough to avoid accidental fetch cascades without suppressing required refreshes. Evaluate shared loading/cancellation helpers only when repeated semantics truly match; retain the existing transport deadlines and GET-only retry rules. Check RHF subscriptions and split previews before adding memoization.

Exit: request/render evidence improves; typing, navigation, focus/online recovery, successful-mutation refresh, 401/403/outage handling, uncertain command IDs, and Receipt partial success all pass. Dirty drafts remain mounted through checks and breakpoint changes. A business-date rollover and identity/Household/capability change cannot retain stale closures or data.

### OPT4 — Reduce implementation and CSS duplication

Entry: owner approves the exact cleanup list after OPT3 closes.

Audit public exports/imports plus routes, dynamic references, CSS states, assets, tests, maintenance deployment, backup/restore, and CLI entry points. Remove only proven unused code/assets/dependencies. Consolidate repeated components, formatting, error/loading rendering, and CSS only when they express the same contract. Preserve mobile overrides, Radix state variants, chart sizing, and the glass compositor repair. Keep provider-specific mappings separate; retain deliberately repeated domain/application/transaction trust-boundary validation. Do not minify source, replace explicit policies with clever abstractions, or delete tests/history to meet a line target.

Exit: a deletion/consolidation ledger explains each change; implementation bytes/lines and duplicate blocks are reduced or any increase has a measured reason. Report moved code separately from deleted code. No architecture cycles; affected tests and settled/opened-state visual, keyboard, responsive, and reduced-motion checks pass. Preserve audit history and operational rollback/recovery entry points.

### OPT5 — Assets, dependency footprint, and verification tooling

Entry: owner approves measured remaining candidates after OPT4 closes.

Inspect route chunk membership and transfer before changing lazy boundaries. Retain current chart/composition splitting unless evidence supports a change. Evaluate category-icon delivery and unused CSS/dependencies; retain fallback dimensions, image quality, license/source records, and original assets. Use bundled Next.js documentation for affected APIs. Review the full development and production dependency graphs with a fresh registry audit; make only justified compatible patches, with no forced upgrades or relaxed audit thresholds. Any unpatched advisory becomes an explicit decision.

Improve first-failure trace capture and ensure the affected analytics/notification/session/financial suites are selected by CI. Avoid new paid services, runtime packages, broad framework migrations, speculative caching, or build configuration flags without evidence. Keep the existing local `braces` fork and its compatibility/security tests unless a verified upstream replacement is separately justified.

Exit: measured transfer/build/dependency improvement or documented no-change decision; unchanged image/layout behavior; reproducible clean installation and native decoder checks if dependencies change; strict fresh audits; useful browser failure artifacts and enumerated suite selection. Changes to dependency or CI scope are recorded explicitly.

### OPT6 — Integrated acceptance and local handoff

Entry: owner approves acceptance after all selected implementation phases close. Skipped phases have a documented reason.

Run lint/types/whitespace, complete unit/integration/architecture tests, both optimized compositions, current strict audits, critical local multi-user browser journeys, affected analytics/notification/profile tests, and intercepted Appwrite-mode session/API acceptance. Use Chromium/Firefox/WebKit and Android/iPhone profiles where affected; preserve native receipt coverage via disposable persistent WebKit fixtures. Enumerate the current suite selection rather than freezing the old 925/185/48 totals. Do not weaken assertions, add skips, or count retry-only success as a clean first pass.

Repeat the OPT1 measurements on the final candidate with the same fixtures/environment, including small and 1/5/10-year histories, privacy/output parity, and repeat-run variability. Verify all key routes, empty/error/deleted/former-member/legacy history states, search/filter/sort/pagination, calendar/month behavior, split math, immutable settlements, notification recipient isolation, Receipt/Avatar lifecycle, keyboard/focus/contrast, full chart labels, reduced motion, settled desktop/phone visuals, and glass interruption/scroll performance. Reuse existing assertions and add tests only for real changed contracts or regression risks.

Exit: a local verification report links before/after measurements, actual screenshots/traces, changed/protected files, source-size/transfer/request deltas, original failures and repaired replays, and outstanding limitations. Each retained optimization has demonstrated benefit or concrete simplification with proportional verification; otherwise revert that candidate. Update project state/active plan and any durable lessons. Provide a code rollback reference and restore the local review environment. No production release is part of this phase.

## Recommended order and completion standard

Approve OPT1 first. Use its measurements to decide OPT2 scope, then proceed through client work, cleanup, assets/tooling, and integrated acceptance. Prefer removing duplicate reads/work before adding infrastructure. Review the overflow correction separately because financial completeness matters more than speed.

There is no fixed percentage code-deletion target: prior cleanup already removed many easy candidates, and trustworthy boundary checks are part of the product. Success means demonstrably less unnecessary work and implementation, equivalent financial/privacy/UI behavior, zero additional cost, and an evidence-backed local result ready for a separately authorized release.
