# Active Implementation Plan

## Authorized combined production release · 13 December 2026

The owner approved publishing and merging the verified 38 fixes, then deploying the Site and the maintenance Function to Appwrite. This supersedes the local-only restriction for this release. Keep Schema V12, existing access and the hourly schedule.

1. Compare the source tree with main, check for private data, verify deployment baselines, backup, quota, health and exact member balances. Run CI on the candidate.
2. Stage compatible artifacts without activation. Check the identifiers, readiness and service activity before cutover. Preserve rollback targets and avoid overlapping receipt writers.
3. Verify the public and protected routes, retained reads, active deployment IDs, worker executions, file and database reconciliation and per-member balances. Keep production tests free of synthetic financial entries. Record the scope of provider evidence separately from simulations.

## Rolling retention and verified Appwrite cleanup · 13 December 2026

The owner approved all eleven findings, the proposed three-month policy and production removal of verified redundant rows, including the confirmed test remnants. Preserve the prior 27 fixes and the exact per-member ledger.

1. Establish scope, recovery and baseline. Require a verified private copy before cleanup.
2. Apply the approved time window to reads, UI, local storage and scheduled maintenance. Prove cutoff, restart and financial invariants with fixtures.
3. Reconcile all related stores. Dry-run the narrow operator cleanup and revalidate identities, dependencies and balances before and after each bounded transaction. Stop on drift.
4. Verify local release gates. The owner directed that both sets of code changes stay local. No push, deployment, service pause, permission or plan change. Use a private online recovery copy with identical row and file reads around content verification. Keep the paused-writer gate for certified exports and all restores.

### Implementation and verification

- Findings 1, 3 and 5–7 covered confirmed test leftovers, reconciliation and obsolete guards. The operator compared all 19 tables and eight stored files with a verified private copy. A dry run identified 11 test notifications, 11 test audit events, 11 test command outcomes, 122 expired authentication rate windows, ten unused receipt counters and twelve obsolete upload command guards. Five bounded transactions removed only those rows. All other rows and binary checksums matched. The independent read-only check reported no exceptions and an unchanged balance digest across both households. Scheduled cleanup only removes recognized obsolete guards after checking their dependencies. Unexpected missing references are reported for review.
- Findings 2 and 9 covered independent expiration of receipt content, metadata, comments and salary, plus earlier parent expiry. The local worker drains dependent records in batches and retries file deletion. Reads use Dhaka cutoffs before physical deletion. The December boundary is October 1 at 00:00 in Dhaka, inclusive.
- Findings 4, 8 and 10 covered settled history, stale month selection and disclosure. Filter completed payments after computing all balances and locks. Preserve outstanding actions and current profile images. Expired reports display an unavailable notice. A stale Dashboard selection returns to a retained month. Updated screens explain which history is permanently removed.
- Finding 11 covered recovery. The operator verified private before and after copies including every stored receipt and avatar. Online copies compare repeated inventories while writers stay active. The controlled export and isolated restore requirements remain in force. Kept both copies for rollback outside Git. The copies are manual and contain no Auth credentials.
- The local rehearsal applied December, January, February and March cutoffs twice each to the post-cleanup copy. All member balances and the four confirmed payments remained intact. Appwrite accepted the new query shapes against Schema V12 in read-only checks. The Site and Function remain undeployed for this change. No recurring backup, live restore or new resources were configured.
- TypeScript, ESLint and both local build configurations passed. Vitest passed 1,051 tests across 124 files. Additional assertions for comment visibility at midnight and pending settlement access passed in a focused rerun. Playwright passed 66 Appwrite fixtures across three browsers and 46 local Chromium journeys for analytics, expenses, settlements and Personal, with retries disabled. An earlier local production-server trial could not run eight identity-switching tests because the switcher is development-only. All eight passed with the standard development server. A repeat live reconciliation still showed no exceptions and the original balance digest.

## Production and Appwrite remediation

The owner authorized all 27 changes on 12 December 2026 and approved leader-authorized rejoining for issue 24. The [five-phase plan](PRODUCTION_APPWRITE_REMEDIATION_PLAN_2026-12-12.md) contains the detailed acceptance and rollback checks. The changes are in the local working tree based on `9295c13`. That phase made no changes to production data, deployment, schema, schedule or permissions. The subsequent operator cleanup is recorded above.

### Implementation record · 13 December 2026

TypeScript, ESLint, the local production build and the Appwrite production build passed. Vitest passed all 1,046 tests in 124 files. Playwright passed all 251 local journeys and 66 Appwrite fixtures across Chromium, Firefox and WebKit with retries disabled. A temporary configuration extended the development server startup wait on this machine. The browser assertions kept their original timeouts. One receipt-edit unit test hit its default five-second timeout under concurrent browser load. Its focused rerun and the complete standalone test run passed unchanged.

The December 13 read-only checks covered the current production rows, schema and stored expense outcomes. Browser mutations, worker failures and recovery exercises used fixtures. Production verification remains separate from these local results.

| Issue | Implemented behavior | Evidence or remaining check |
| --- | --- | --- |
| 1 | Both expense routes accept the item list and shared participants. Exact integer allocations still pass through domain validation. | Create/edit handler, mixed allocation and persistence fixtures. |
| 2 | The repository and post-commit lookup share a validator for outcome identity and offset timestamps. | All 71 stored expense outcomes read successfully in the latest read-only replay. |
| 3 | Format 4 includes all 19 V12 tables, including empty tables, Personal, carry and notifications. | A frozen V12 fixture checks every omitted table, duplicate IDs, required fields and provider-only fields. Keep v3 for diagnostics only. |
| 4 | Logical removal and a private file-cleanup marker commit together before physical deletion. Immediate cleanup, retry and the worker use the same identity. | Storage failure and replay fixtures. Preserve pending markers through release. |
| 5 | The client sends the expected household. The server rechecks current membership, role, requested ID and audit scope inside the transaction. | Stale removal rolls back. Refresh old clients before issuing a new unscoped command. |
| 6 | The trusted handler checks completed acknowledgments before transition checks and after uncertain failures. | Five lost-response scenarios with changed-intent rejection. |
| 7 | Generated notification text fits storage bounds while preserving graphemes and full source data. | Long names, emoji and bounded-copy tests. |
| 8 | Join rejection is a private account message. Older decisions are redacted on read. | Visibility, unread count and mark-read checks. No historical rewrite. |
| 9 | Pagination scans until enough visible results are found. Load more continues from the last visible ID. | Hidden pages, lookahead, latest count, expired and former-member visibility tests. |
| 10 | Reports use the viewer's time zone for settlement timestamps. | The same instant falls in different months in Dhaka and UTC. |
| 11 | Missing spending history and unavailable comparison months are explicit. Settlement history remains readable. | Retention boundary, report rendering and calendar-length fixtures. |
| 12 | A complete read probes past 5,000 and fails on overflow or a stalled continuation. Bounded reads stay bounded. | Boundary cases from zero through 5,001, including exactly 5,000. |
| 13 | Guard release treats only typed row absence as already released. | Provider failure and identity mismatch tests. Read-only membership and pending guard comparison found no missing or extra guards. |
| 14 | The real planner checks paged metadata, index definitions, readiness, access settings, bucket and Function configuration. | The read-only V12 plan reports 19 complete tables and zero drift or errors. |
| 15 | Apply rejects stale plans, rechecks the starting version and publishes the marker last. Upgrades use a transaction. | Future-version, concurrent bootstrap, readiness and failed migration cases. |
| 16 | Recovery checks paused Site and Function writers before and after processing, then compares independent row and Storage inventories. | Equal-count edit was refused in the local rehearsal. Operator scripts must remain stopped throughout. |
| 17 | Image decoding and checksum checks precede upload with an allowed extension. | Local round trip of JPEG, PNG and WebP with original file IDs. |
| 18 | Avatar pointer checks accept missing, null and empty absence representations and verify real ownership. | Four profile states in one rehearsal. |
| 19 | Restore checks the project, empty target and marker, uses create-only rows and re-reads rows, files, permissions and balances. | A second import into the same test target was refused. Appwrite Auth identities require separate recovery. |
| 20 | Usage writers advance the shared project revision. The worker discards a stale calculation and retries with fresh inputs. | Concurrent upload, counter repair and clean repeat test. Pending deletion bytes remain reserved for admission. |
| 21 | Maintenance expires recognized auth-rate windows after a 24-hour grace period in bounded batches. | Read-only preview found 122 eligible records. No records were removed. |
| 22 | Mark-all-read requires zero request bytes. JSON commands retain their own parsing and validation. | Supplied bodies including malformed JSON, whitespace and primitives fail without a mutation. |
| 23 | Private staging is verified before rename. Failed exports clean up and stopped local runs can be discarded explicitly. | Failure cleanup and active, abandoned and completed directory checks on Windows. |
| 24 | A fresh approved request restores the existing membership as an ordinary member after zero-balance, pending-settlement, capacity and single-household checks. | Both adapters cover former leaders. Prior-period financial edits remain locked. Prior requests and audit events survive. |
| 25 | Deletion checks each past and present member's exact balance before mutating active memberships or carry. | Opposing former positions of +100 and −100 poisha block deletion. |
| 26 | Household commands filter membership at TablesDB and reject out-of-scope results. | Scoped membership, malformed data and cross-household tests. |
| 27 | Compaction checks historical members before cleanup, recomputes paid minus shares independently and verifies the actual staged carry and source deletion. | A skipped write causes rollback. Retention reconciliation found two households, three carry rows and no expired expense rows. |

### Provider and release checks still pending

- The backup and restore rehearsal used the actual CLIs against a local synthetic HTTP fixture. No disposable Appwrite project was configured. Rehearse on a separate project before relying on these tools for disaster recovery.
- The operator credential returned HTTP 401 when listing Sites. Check Site and Function read access before scheduling downtime. Backups and isolated restores refuse unverified or active writers. The tools do not toggle availability. In an approved window pause other writers, wait for running requests and the maintenance lease to drain, and restore service even if verification fails.
- Run `npx tsx scripts/appwrite-backup.mts --verify <directory>` on a published archive. After process loss, `--discard-incomplete <staging-name> --yes` accepts only a verified abandoned local child of the configured backup parent. Keep the completed archive and verify its restore independently.
- Release the compatible Site and worker under the [rollout checklist](PRODUCTION_APPWRITE_REMEDIATION_PLAN_2026-12-12.md#release-order-and-rollback). Verify the deployed identities, signed-in flows, quota reconciliation, cleanup, two scheduled executions and before/after balances. No schema migration is required for these changes.

## Completed planning — Production and Appwrite audit, 2026-12-12

The [remediation plan for all 27 findings](PRODUCTION_APPWRITE_REMEDIATION_PLAN_2026-12-12.md) follows the December 9 audit in order. It covers each fix, existing data, Appwrite verification, release dependencies and rollback. The owner subsequently approved local implementation and the issue 24 rejoin rule.

## Completed urgent production hotfix — Cardless Personal expense reads, 2026-12-08

The owner requests a fix and prompt redeployment for the recurring Personal load error. The active timestamp hotfix remains live. A read-only replay across all six profiles reproduced a new failure in December on a Cardless row whose provider columns were an empty Card ID and a null snapshot. Normalize that exact absence representation at the Personal provider boundary. Keep strict validation for incomplete Card references. Regression coverage must combine Cardless and Card-linked rows, including Appwrite datetime offsets, and exercise clearing a Card.

Both offset-timestamp GET regressions and the cardless Edit regression returned HTTP 500 before the patch. All three returned HTTP 200 with the patch, while incomplete Card references still failed validation. The local Appwrite build, 993 Vitest tests, lint, TypeScript and all 66 Appwrite browser fixtures passed. A separate browser smoke used the actual Next.js routes with an HTTPS Appwrite fixture and rendered both expense types in Chromium, Firefox and WebKit. The expense date layout case that failed on the prior main CI run passed on all three engines in the local fixture suite. The [exact candidate's hosted verification job](https://github.com/raiyan437/House-Finance-Tracker/actions/runs/48123010195/job/147678419590) passed. The urgent release used the completed equivalent local browser suite while the hosted browser jobs continued.

Candidate `9295c13df6f63ff7200a29aef9b90f779413242d` and the [PR #9](https://github.com/raiyan437/House-Finance-Tracker/pull/9) squash merge `5ea56fc2beab378d4795e0a9183244373e083fe7` share the exact tree `69004cb90a85ad4365a83359dd3d1ae5c490bd04`. The Free quota had approximately 954 MB in use before staging. Appwrite distributed Site deployment `6b1843c8b59972d549c4` to all six edge regions before activation. The preceding timestamp hotfix `6b183d3c2962dcf56bc4` remains available for rollback.

After activation, the same signed-in account that showed the error rendered all three saved December expenses, one cardless and two Card-linked, and could open the cardless Edit form. All three retained months loaded. Dashboard, Expenses, Cards and Settlements passed signed-in smoke checks. Fourteen page probes and ten anonymous API probes passed on the new deployment. All 18 account-month read-only replays passed and the Household balance digest matched the pre-release baseline. Production verification did not write financial records. Schema and maintenance required no changes.

## Completed production rollout — Personal timestamp hotfix, 2026-12-08

The owner authorized release after verification. Appwrite showed approximately 677 MB used in the last six hours against the 2 GB Free allowance. Deploy on push was off, with `npm ci --include=dev` and `npm run build:appwrite` saved. Schema V12 had zero drift, and the hourly maintenance Function was enabled on `6b16f69c4a016542c705`.

[Pull request #8](https://github.com/raiyan437/House-Finance-Tracker/pull/8) passed [all three hosted CI jobs](https://github.com/raiyan437/House-Finance-Tracker/actions/runs/48112718001), covering 991 Vitest tests, 250 cross-browser journeys, and 66 Appwrite fixtures. The duplicate push run passed verification and the 250 journeys. Its session job was canceled during browser dependency installation, and the same job passed on the PR. Candidate `8f344d1a54ee4f62d2c86b09789df556a4ccae60` and squash merge `65286a88c16a0f8cd68e22d58a6285773b54d853` have the same tree `c335faace712584062b2213c4b09b581b33e7f4f`.

Appwrite built Site deployment `6b183d3c2962dcf56bc4` inactive from the verified candidate and distributed it to all six edge regions. It was activated after the exact-tree comparison. The prior deployment `6b16f6876c07a939dc3e` is the carry-aware rollback. All 14 public page probes and ten anonymous API probes showed the new deployment ID and expected HTTP status. The ten protected APIs returned HTTP 401 and `Cache-Control: no-store`.

The same active household session that showed the error before activation rendered the saved Personal entry afterward. All three allowed months loaded, the oldest month stopped further back navigation, and the Personal Add form opened with No card selected. Dashboard, Household Expenses, expense Details with Receipts and Comments, Single and Multiple Expense forms, Settlements, Cards, Household, Monthly Report, Notifications and Profile passed read-only browser checks. No browser errors were captured in the new production session. Automated fixtures exercised writes. The read-only ledger digest matched immediately before and after activation, with zero expired expense rows and three carry rows. This code-only release required no production data or schema operations.

## Completed local hotfix — Personal page load failure, 2026-12-08

The owner requests diagnosis and a fix for the production Personal page error. The deployed reader returned `INVALID_INSTANT` on one of 15 account-month reads across the five active members. The household expense lookup succeeded for the affected month. The saved Personal expense had a valid Appwrite creation timestamp with an explicit timezone offset, which the reader passed directly to the canonical UTC domain validator.

The repair reuses the existing Appwrite datetime normalization. Both signed-in Personal GET fixtures went from HTTP 400 to 200. They check canonical timestamps, exact private and household amounts, and `no-store`. All 15 account-month reads succeeded against production data with the repaired code. Chromium, Firefox, and WebKit rendered the signed-in page through the real route and a local HTTPS Appwrite fixture. All 991 Vitest cases, TypeScript, ESLint, the Appwrite production build, and whitespace checks passed. The production rollout is recorded above.

## Completed — Combined Appwrite production deployment, 2026-12-08

The owner authorizes production deployment of the checked combined release. Follow the [combined release checklist](EXPENSE_CONTROLS_AND_BACKGROUND_CHECKS_2026-12-06.md#combined-release-checklist). Freeze and run hosted CI on the reviewed source with Deploy on push off. Stage one inactive Site and one inactive maintenance Function. Apply the reviewed additive Schema V12 only after both builds are ready. Promote the Site first, verify production routes and the signed-in balance view, and reconcile the complete Household ledger before activating the worker. Verify the scheduled cleanup and preserved balance digest with the existing read-only tools.

Candidate `c069f7f8beb530e5506c8798863066dbafaaaed5` passed all three jobs on [push CI](https://github.com/raiyan437/House-Finance-Tracker/actions/runs/47883443845) and [PR CI](https://github.com/raiyan437/House-Finance-Tracker/actions/runs/47883476972). [PR #7](https://github.com/raiyan437/House-Finance-Tracker/pull/7) merged as `0bf896c682576a24e7b938480d94d49ab49741a0`; the exact tested and merged tree is `5a902d42bf7ebab1caa8e9b126631164a35a8df9`. Deploy on push is off, with `npm ci --include=dev` and `npm run build:appwrite` saved for the Site.

Appwrite built Site `6b16f6876c07a939dc3e` and worker `6b16f69c4a016542c705` inactive. Appwrite completed Site edge distribution in all six regions. Both artifacts fit within the Free storage limit. The approved Schema V12 additions were applied. A fresh plan reports V12 with zero drift, errors, or pending changes, and business row counts and the balance digest matched before and after migration.

Site `6b16f6876c07a939dc3e` was activated first. Public Personal, Expenses, and Settlements returned 200 from that deployment. Anonymous Personal and Bootstrap returned 401 with `Cache-Control: no-store`. The pre-activation ledger matched baseline digest `20d4a0086e73e2d94e1fd38b140c5f48fb2f06287625964cd2b48f3489509ed5` while the old worker was still active.

Signed-in Personal and its Add expense form passed on the live Site. The signed-in account has a former membership and no active household, which Appwrite confirmed independently. The owner instructed us to continue after this limitation was disclosed. The exact deployed source, run locally with read-only Appwrite repositories, matched all five active members’ settlement projections across both Households against the complete ledger. The replay removed the obsolete recommendation involving the former member, preserved the visible expense window, and matched the baseline balance digest. A browser comparison from an active member session remains unverified. Continue with the idle-worker check, activation, and scheduled cleanup verification.

Appwrite Console showed that the old worker had no in-flight executions. The stable pre-activation read still matched the baseline with 26 expired Household expenses. Activated worker `6b16f69c4a016542c705` against the expected old deployment and verified the 60-minute interval.

The scheduled executions `6b16fc090663f5b86f45` and `6b170a1906a56a48565f` both returned HTTP 200. The first run compacted 25 Household expenses and preserved the exact balance digest. The second cleared the last Household expense. Read-only reconciliation verified zero expired Household or Personal rows, the `2026-10-01` cutoff marker, three carry rows, and the same balance digest. The deployed source still matched all five active settlement projections and the visible history window after compaction. All nine linked receipt metadata rows and their Storage files were verified absent, and the seven settlement rows were preserved. The production Personal route still serves the promoted Site. Appwrite Free storage showed 59% at closeout. Leave Deploy on push off for controlled builds. Compare full-day usage once that data is available.

Post-merge CI on the same tree passed verification and Appwrite session recovery. The first local browser job passed 249 cases and failed Firefox’s desktop rail test at its exact scroll-position assertion, before the fixed-rail geometry assertions. [The failed job passed on rerun](https://github.com/raiyan437/House-Finance-Tracker/actions/runs/47888221141/attempts/2), and the post-merge workflow is green on the exact merge commit.

## Completed predeployment recheck — Combined Appwrite release, 2026-12-07

The owner requests a fresh readiness check of the pending release. Verify a clean Node 22 snapshot, both app compositions, the Personal command regressions, the maintenance dependency lockfile, and the critical browsers. Use only read-only production checks for the active Site and maintenance worker, shared storage, Schema V12 dry run, and complete Household balance baseline. Personal still defaults to No card.

Production is on Schema V11. The dry run expects two optional `personal_expenses` columns, `by_owner_card`, and the V12 metadata update, with zero drift and errors. Appwrite shows 59% shared Free storage usage, roughly 820 MB of headroom against the 500 MB threshold. The active Site and worker are still `6b146f7b1067e7f4bc72` and `6b1478e4906e091e1bba`. The old worker's recent scheduled runs still fail with HTTP 500. Reconciliation found a stable complete ledger across two households, 26 expired Household rows, zero expired Personal rows, and zero carry rows.

The Site currently has Deploy on push enabled for the Git integration, production branch `main`, and build commands `npm install` and `npm run build`. Apply the documented Site settings before pushing or staging the candidate in the separately authorized rollout. The public domain points to the active Site. Public Personal and Expenses return 200, and the anonymous Personal and Bootstrap APIs return 401 with `Cache-Control: no-store`.

The clean Node 22 snapshot passed both lockfile installs and audits, lint, TypeScript, all 989 Vitest cases in 121 files, and both production builds. The Appwrite package weighed 150,801,899 bytes locally. Across Chromium, Firefox, and WebKit, all 250 local browser cases and all 66 Appwrite browser fixture checks passed with zero retries. The local browser run used a separate port to keep the existing preview available. The candidate still needs hosted CI on the exact source before either inactive Appwrite build. Use the combined rollout checklist for V12 application, Site-first promotion, signed-in acceptance, and worker reconciliation.

## Completed local fix — Production Personal expense saves, 2026-12-07

The owner requests a local fix for the reported Add personal expense failure so it ships with the next Appwrite deployment. The active deployment passes command metadata into the strict expense form parser, so valid Add and Edit requests fail before persistence. The pending release already separates form fields from metadata in `40d3524`.

The actual Personal API routes returned HTTP 503 with the deployed handlers and HTTP 200 with the candidate handlers, using a fixed Dhaka date and a synthetic account. The regression verifies cardless Add and Edit, exact poisha on readback, and retry without duplicate records. The checked deployment remains `6b146f7b1067e7f4bc72`. Use the [combined rollout checklist](EXPENSE_CONTROLS_AND_BACKGROUND_CHECKS_2026-12-06.md#combined-release-checklist) after deployment is authorized.

## Completed read-only investigation — Production Settlements, 2026-12-07

The owner reports a Settle Up recommendation involving a recently departed member. Compared the active deployment’s date-filtered calculation against the complete stored ledger and replayed the prepared repair with the same household snapshot in memory. The live calculation reproduced the reported recommendation. The recorded confirmation preceded the departure, the complete balance was zero at departure and at inspection, and the candidate removed the false recommendation.

The recommendation comes from expense contributions omitted from the live read before the worker carries them forward. Use the [retention rollout order](APPWRITE_FREE_RETENTION_REPAIR_2026-12-06.md#r3--release-checklist-awaiting-the-owners-deployment-instruction) after explicit release authorization. Promote the balance-correct Site first and compare its signed-in Settlements view with the read-only ledger before activating the worker. Production inspection used row reads and a public route probe. No production record, configuration, schema, or deployment was changed.

## Approved local optimization and regression — 2026-12-06

The owner requests whole-project optimization followed by full regression, fixes and deployment readiness. Apply the frozen behavior and the local-only release boundary. Execute one phase at a time on the existing release candidate.

1. **Baseline and scope.** Starting tree `ce85ad4` passed 987 Vitest tests, ESLint and both dependency audits. Run the history benchmark with one synthetic clock and the current retention window before editing the read paths.
2. **Optimization.** Removed duplicate bootstrap Household access reads and consolidated the session projection. Provider mappers reuse their schemas, and both adapters use the ledger for balance reads. Focused verification passed 142 tests.
3. **Regression and readiness (complete locally on 2026-12-07).** All 987 Vitest tests across 121 files, all 296 selected local browser cases, and all 66 Appwrite browser cases passed across the full runs and focused replays. Both Node 22 builds, the separate TypeScript check, ESLint, whitespace, both clean dependency installs and both audits passed.

The Node 22 Vitest run passed 981 cases in 120 files and reported one Windows worker startup timeout. The isolated replay passed the remaining six tests. The initial local browser runs reported timeouts while checks overlapped and exposed three test issues. The responsive matrix treated the reserved scrollbar gutter as overflow, the Expense assertion also matched the Add form, and Firefox reported `43.9997px` for a `44px` Profile control. The corrected and targeted replays passed, including the nine-case viewport and accessibility matrix with Personal and all 37 WebKit core journeys. The final case inventory matched 144 Chromium, 76 Firefox and 76 WebKit local passes. Automatic retries were disabled. Appwrite passed 22 per engine in one run with intercepted signed-in calls and direct anonymous checks.

Deployment uses the [combined expense and retention rollout checklist](EXPENSE_CONTROLS_AND_BACKGROUND_CHECKS_2026-12-06.md#combined-release-checklist). Hosted CI on the exact candidate, fresh Appwrite Free storage headroom, inactive Site and Function builds, the additive V12 migration and live acceptance remain release gates. The optimization itself adds no schema or provider operations.

The previously documented [5,000-row provider read limit](PROJECT_OPTIMIZATION_PLAN_2026-10-17.md#separate-correctness-decision-history-overflow) can silently omit rows above the cap. The recommended change is to detect an extra row and fail the complete-ledger read before a partial balance is shown. This would change the app's behavior above the cap and remains a separate owner decision under the frozen requirements.

## Approved local fixes — Expense controls and background session checks, 2026-12-06

The owner requests [U1–U3](EXPENSE_CONTROLS_AND_BACKGROUND_CHECKS_2026-12-06.md) for Leader-only Household expense deletion, Personal expense Card selection and unexpected page reloads. Execute the phases in order on the local retention candidate. Production, remote Git and Appwrite schema application remain held.

The owner reported that Personal rejects a Card created in the local preview. Complete the U2 follow-up by validating opaque Card IDs in the shared form and provider row IDs at the Appwrite request boundary. Verify by creating a Card through My Cards and using it in a Personal expense.

## Approved local Appwrite Free retention repair — 2026-12-06

The owner requests a concrete plan and local repair of the retention, balance, and build issues identified in the read-only production review. Execute R1 and R2 of the [repair plan](APPWRITE_FREE_RETENTION_REPAIR_2026-12-06.md). R3 is a proposed release procedure that requires separate authorization. The frozen expense windows and carry policy apply.

The owner subsequently requests a fresh readiness review, local fixes for any release blockers, and a complete deployment checklist. The first scheduled run failed on one historical Receipt file ID, before deleting any expired household rows. R1 now includes that strict compatibility path. R2 includes the locked Function dependency install, separate staging and activation, the single-worker Appwrite build, and the same packaging command in the session CI job. Keep the candidate and any Git commit local. No push, Appwrite build, activation, retention run, or configuration change is authorized.

## Approved Appwrite Personal and retention rollout — 2026-12-06

The owner explicitly requests production deployment of Personal, ten-row Household
pagination, three-month Household and Personal retention, hard deletion of expired
expense details, and exact carry-forward of unpaid balances. The owner also chose to
delete existing external backup snapshots older than the cutoff. Execute the provider
work in [P5 of the Personal tracker plan](PERSONAL_EXPENSE_TRACKER_PLAN_2026-12-05.md#p5--appwrite-provider-and-production-rollout) sequentially.

Local candidate verification passed: 975 tests across 121 files, TypeScript, ESLint,
the Appwrite-composition production build, and 197/197 cross-browser critical journeys.
PR #6 merged as `1b25b25658a30cda7970b9e90ee71bba146afcd4`; main CI run #47565428098
passed all three jobs. Schema V11 is applied and the production planner reports zero
drift and errors. Active Site deployment `6b146f7b1067e7f4bc72` serves `/personal`
with HTTP 200; the anonymous Personal API is HTTP 401. The ready preview artifact was
activated because two builds of the same merge tree hit the Appwrite TypeScript memory
limit.

Maintenance deployment `6b1478e4906e091e1bba` is active, enabled, and configured for
the Free-compatible 60-minute interval. The first complete retention pass remains
unverified: the aggregate expense-cutoff marker was absent less than ten minutes after
activation. Existing keys cannot read or create Function executions, and permissions
were not widened. The scheduled worker will run automatically. Keep the project on
Free; project quota headroom remains unverified under the owner's waiver.

The production auth cap blocks a temporary test identity: six users already exist,
only three are allowlisted, and the approved cap is four. No real user or financial
row was modified for acceptance. Cross-account authenticated acceptance and a real
balance comparison remain pending. The old backup snapshots have been deleted as the
owner confirmed. The local `APP_COMPOSITION=local` preview is running at
`http://127.0.0.1:3000/personal` and returns HTTP 200.

## Approved local revision — Three-month expense retention and carried balances, 2026-12-05

The owner approved ten rows per page on Household Expenses and permanent expiration of older Household and Personal expenses. They explicitly chose to carry unpaid household balances forward. Execute [P4 of the Personal tracker plan](PERSONAL_EXPENSE_TRACKER_PLAN_2026-12-05.md#p4--permanent-local-expense-retention-and-carried-balances) locally. Provider migration, deployed cleanup, and existing backup expiry are separate work.

P4 is complete in the local preview. The verified IndexedDB V9 purge preserves exact household balances and settlement actions and removes expired expense details and local dependent records. All 962 Vitest tests and ten targeted Playwright cases passed. Three additional cross-browser replays confirmed permanent deletion in native IndexedDB and the ten-row Household pagination.

## Approved local revision — Personal expense date window and pagination, 2026-12-05

The owner approved planning and local implementation of the [Personal date-window and pagination revision](PERSONAL_EXPENSE_TRACKER_PLAN_2026-12-05.md#p3--date-window-retention-and-pagination-revision). Scope includes the Personal view, owner-private expense expiration, date validation, and checks. The shared ledger still follows its frozen history and settlement rules.

P3 is complete in the local preview. All 960 Vitest tests and nine Personal Playwright cases passed. ESLint, TypeScript, and the local-composition build passed.

## Approved local implementation — Personal expense tracker, 2026-12-05

The owner approved a detailed plan followed by local implementation and a running preview. Execute [P0–P2 of the Personal expense tracker plan](PERSONAL_EXPENSE_TRACKER_PLAN_2026-12-05.md) in order. Approval covers account-private salary and text-only expenses, a view of recorded household shares, and product navigation. The plan's Appwrite phase is proposed for later approval.

P0–P2 are complete. The local preview serves `/personal` on port 3000. The acceptance record covers owner isolation, expense and salary persistence, the IndexedDB V8 upgrade, cross-browser navigation, and the Appwrite composition gate.

## Approved implementation and production release — Appwrite Multiple Expense, 2026-12-05

The owner chose to add Appwrite persistence and then release the approved updates to production. Implement the same Multiple Expense source on the existing parent Expense row using an optional `manualSourceJson` mediumtext column in additive Schema V10. Keep the source, exact parent amount and allocations in one row write. A missing field remains an ordinary Single Expense. This authorizes the required additive production schema change and code release, but no rewrite or deletion of existing user records, permissions, maintenance changes, or paid service.

1. Implement canonical Appwrite source serialization and strict read validation, preserving exact poisha, eligible member checks, idempotent intent, receipts/card privacy, revisions, former-member rules, confirmed-settlement locks, audit, and one parent Expense for reports and balances. Enable the production capability only after the provider can round-trip source data.
2. Add a narrowly planned Schema V10 optional mediumtext column. Prove the planner refuses unrelated drift and safely adds only this column before updating schema metadata. Verify v9 Standard rows remain readable without backfill and that create/edit operations round-trip source and parent allocations atomically.
3. Reconcile the local candidate with the latest `origin/main` without overwriting uncommitted work, run the release checks and provider/mock plus browser acceptance, then stage the additive schema before publishing the tested code through the existing GitHub/Appwrite pipeline. Verify production routes and read-only preservation of pre-existing tables/files/settings. Report the exact deployment, schema, CI, and live acceptance evidence.

No remote operation occurs until the additive migration plan is reviewed locally and all release checks pass. Do not use production financial records for acceptance; use local synthetic fixtures and anonymous/read-only live probes.

### Execution checkpoint — 2026-12-05

- Local provider/domain implementation is complete. Appwrite stores the source on its one parent Expense row, maps it strictly, rejects source JSON over the mediumtext limit before a write, and fails closed on over-limit reads. The source remains part of financial intent and the existing membership, idempotency, revision, former-member and confirmed-settlement guards.
- Production schema migration is complete: the reviewed plan added only optional `expenses.manualSourceJson` and advanced metadata V9 to V10. The follow-up plan reports all 16 tables complete, zero drift/errors and no pending operation.
- The read-only before/after inventory preserved all table row counts. Fifteen non-schema tables and the Expense rows match by SHA-256 after excluding only the new optional field; the one schema metadata row has the expected V10/version timestamp change. Maintenance settings and deployment identity match. Direct Storage file listing was denied by the existing key's missing `files.read` scope; the Receipt metadata table (12 rows) and Profile/avatar pointers match. No credential scope was widened.
- Local checks pass: 956 Vitest tests, TypeScript, ESLint, production build, zero-vulnerability npm audit, and 51 Appwrite-composition session-resilience browser cases. The Multiple Expense create/edit/detail/lock workflow passed in Chromium, Firefox and WebKit. The first 188-case local critical run found a 320 px mode-toggle overflow (fixed and replayed successfully in all three browsers) and one WebKit onboarding timeout (isolated replay passed). Hosted exact-head CI then passed all 188 critical journeys without retries.
- Production release is complete. Candidate `559ad73` was merged through [PR #5](https://github.com/raiyan437/House-Finance-Tracker/pull/5) as `293dc09a0c5ce2c744469262203c60a980b5ccc6`; the merge tree exactly matches the tested candidate tree. [PR CI run #62](https://github.com/raiyan437/House-Finance-Tracker/actions/runs/47539555977) passed all jobs: 956 tests/118 files, lint, types, production build, zero-vulnerability audit, whitespace check, 51 Appwrite session-resilience cases, and all 188 critical cross-browser journeys.
- The public Appwrite origin now serves deployment `6b1438a3922a45087765`. Live Signup returns HTTP 200 and contains Display Name; the protected `/api/app/bootstrap` probe returns HTTP 401 with `Cache-Control: no-store`. The additive Schema V10 migration remains the sole provider schema/data operation. Existing table counts and row digests matched around that migration; no authenticated production financial/Auth mutation was run.
- The existing operator credential cannot read Appwrite Site metadata, and Storage `files.list` remains denied for missing `files.read`. Public deployment headers and live route probes confirm activation; no credential scope was widened. Receipt metadata and Profile/avatar pointers remained unchanged in the schema-migration inventory. No maintenance setting or application permission changed.
- The local IndexedDB preview remains available at `http://127.0.0.1:3000`. The separate main-push CI run checks the same source tree as the exact-head PR run; its critical browser job remains active during this closeout. Documentation closeout is updated locally without triggering a second Site build.

## Completed authorized local refinement — Add Expense names, 2026-12-05

Rename the two Add Expense choices to Single Expense and Multiple Expense. Use the Multiple Expense label wherever the itemized mode is named in the expense UI. Verify the switch and saved expense labels locally.

The Chromium Multiple Expense journey and the 360 px expense controls check passed. TypeScript, scoped ESLint, and whitespace checks passed.

## Completed authorized local refinement — Manual Expense option icons and summary corners, 2026-12-05

Use the existing Shared group icon and member avatar component in the Assign to menu. Reduce the corner radius of the reimbursement box below Split preview. Verify menu appearance, option selection, and the Summary locally.

The Manual Expense Chromium journey passed, including the Shared icon, member initials fallback, keyboard selection, smaller reimbursement-box radius, and save and reload. The mobile menu trace was visually reviewed. TypeScript and scoped ESLint passed.

## Completed authorized local implementation — Signup Display Name, 2026-12-05

1. Add a required Display Name to Signup with the approved trimmed 1–20-character Profile rule. Validate the input in the browser, request handler, and signup service.
2. Persist the validated name with Auth account creation so the first verified access can initialize the Profile even after a later sign-in or retry. Scope this initialization to new app signups and preserve the existing Profile, legacy fallback, and verification rules.
3. Verify signup, verification, retry, and household name projections using local browser and in-memory provider fixtures. Record results before any separate release work.

Signup stores the validated name with Appwrite Account creation so it survives a failed session or verification email. A reserved prefix on newly generated signup user IDs identifies accounts whose name can seed a missing Profile. Older accounts keep the existing fallback. Once a Profile exists, future sign-ins and product reads reuse its name. [Appwrite Account create](https://appwrite.io/docs/references/cloud/server-nodejs/account#create)

Local verification passed 62 focused Vitest tests across seven files. Actual route handlers with an in-memory provider verified signup, email verification, first Profile creation, repeat login, a pending household request with the submitted name, and leader acceptance with that same name in the active member list. A Chromium signup layout and accessibility test passed at six viewport sizes. TypeScript, scoped ESLint, and the Appwrite-composition build passed. The local process policy rejected startup of the separate production-mode browser fixture server, so that additional browser replay remains unverified.

## Completed authorized local refinement — Manual Expense UI, 2026-12-05

1. Keep the existing Summary row divider below Personal items and remove the extra top border on Manual's Allocation Status.
2. Remove the drag handles and drop targets. Use the project's Select trigger, popup, and options for Assign to, with a 4 px larger right inset for its chevron. Align item rows, inputs, and shared participant controls with the existing Add Expense styling.
3. Verify the single divider, pointer and keyboard assignment, responsive control layout, item deletion, and save, reload, and lock behavior against local fixtures. Check the Standard flow as a regression.

The owner approved this presentation change. The phase uses the local Add and Edit Expense paths and retains the existing financial and persistence rules.

Local verification passed all three focused Chromium journeys. Manual verified a single divider and the item row layout at 390 px and 1440 px, pointer and keyboard assignment, the settled chevron inset, item deletion, persistence, and the confirmed-settlement lock. Standard percentage creation and reload passed with and without a receipt. Desktop and phone trace frames showed the aligned fields and shared Select popup. TypeScript, scoped ESLint, and whitespace checks passed.

## Completed authorized local implementation — Manual Expense, 2026-12-05

The owner approved an optional Manual Expense mode on Add Expense and requested implementation and local verification. Preserve Standard, existing permissions and privacy, and the single Expense contribution to balances and reports. This phase covers IndexedDB and local fixtures only. Appwrite schema, production data, deployment, commits, and paid services are outside scope.

1. Record the approved requirement. Build a pure poisha allocation function using the existing Equal remainder rule. Persist item sources with the parent Expense and validate that they match its amount and shares. Apply existing membership, idempotency, revision, and financial-history guards. Reject itemized intent at the Appwrite command boundary until persistence is supported.
2. Add the mode switch, derived amount, shared group, item editor, assignment by dropdown or drag and drop, and live per-member summary to the existing form. Show item assignments on Details and load them on Edit with existing financial locks. Keep Standard defaults and controls intact.
3. Run automated domain, persistence and regression checks plus a local browser journey covering the approved fixture, deletion, save, reload, edit and lock. Record results and leave a loopback-only IndexedDB preview running.

### Local acceptance

- The Chromium journey verified dropdown assignment to Sarah and drag assignment to You. The fixture showed ৳1,400 total, ৳1,000 shared, ৳400 personal, ৳600 for You, and ৳800 for Sarah. Deleting Fish changed the total to ৳1,000, the shared subtotal to ৳600, and the member totals to ৳400 and ৳600. It saved, reloaded Details, edited an item, then rejected a stale item change after a settlement confirmation while allowing a parent Expense name change.
- All 25 Chromium Expense journeys passed. Final scoped Chromium runs passed Manual Expense and Standard percentage with and without a receipt. The final Manual replay also checked mobile panel order and retained Standard amount when switching modes. Reviewed mobile trace frames for the item controls and reloaded Details. Chromium was the browser exercised for this phase.
- All 944 Vitest tests passed during integrated verification. The final scoped replay passed 147 tests over expense form, application services, IndexedDB, and the in-memory Appwrite adapter. Coverage includes stable remainder poisha, self-only and non-payer-only accounting, ineligible participants, mismatched totals, changed idempotent intent, Dashboard counting the Expense once, and rejection before any unsupported provider write. TypeScript, ESLint, and diff whitespace checks passed.
- The development server is listening on `127.0.0.1:3000` with `APP_COMPOSITION=local`. `/expenses/new` returned HTTP 200. Browser acceptance used isolated synthetic IndexedDB fixtures. A fresh browser starts with local identities and no household. Create a household as Raiyan, use DEV to switch to Sarah and request to join with its House Code, then switch back to Raiyan and accept if reproducing the two-person fixture. Open Add Expense and select Manual Expense.
- The existing IndexedDB Expense record accepts the optional item source without a database migration. The current code reads earlier Standard records. A pre-feature build cannot read an itemized record through its strict mapper. Existing saved modes stay fixed during Edit, and the confirmed-settlement and former-member rules cover item sources even when the calculated shares do not change.
- The Appwrite UI exposes Standard only. The trusted command and persistence boundaries reject itemized writes with `COMMANDS_UNAVAILABLE` before they can discard the source. Production item persistence requires separately approved schema, read/write, and release work.

### Files changed for this phase

- Requirements and tracking `docs/ai/REQUIREMENTS.md`, `docs/ai/PROJECT_STATE.md`, `docs/ai/AI_LESSONS.md`, `docs/ai/work/ACTIVE_PLAN.md`.
- Domain `src/domain/expenses/manual-expense.ts`, `src/domain/expenses/expense-financial-fingerprint.ts`, `src/domain/records/domain-records.ts`.
- Application `src/application/expenses/expense-form.ts`, `src/application/expenses/expense-query.ts`, `src/application/expenses/backdated-expense-confirmation.ts`, `src/application/runtime-capabilities.ts`, `src/application/services/expense-policy.ts`, `src/application/services/expense-service.ts`, `src/application/services/expense-types.ts`, `src/application/validation/expense-form.schema.ts`.
- Persistence `src/infrastructure/indexeddb/records.ts`, `src/infrastructure/indexeddb/mappers.ts`, `src/infrastructure/indexeddb/atomic-context.ts`, `src/infrastructure/indexeddb/atomic-expense.ts`, `src/infrastructure/appwrite/runtime/command-expense.server.ts`, `src/infrastructure/appwrite/runtime/product-commands.server.ts`.
- Expense UI in `src/presentation/expenses/` `expense-details-page.client.tsx`, `expense-details-section.client.tsx`, `expense-form-model.ts`, `expense-form-page.client.tsx`, `expense-summary-section.client.tsx`, `expenses-page.client.tsx`, `manual-expense-items.client.tsx`, `manual-expense-breakdown.tsx`.
- Tests `src/application/expenses/expense-form.test.ts`, `src/application/services/application-services.integration.test.ts`, `src/infrastructure/appwrite/runtime/command-persistence.server.test.ts`, `src/presentation/runtime/capability-gate.test.tsx`, `tests/e2e/expenses.spec.ts`.

## Completed authorized work — Public signup and household capacity, 2026-11-18

The owner approved ten active members, including the leader, plus ten pending join requests per household. Both limits are implemented and locally verified in the household admission transactions. Registration, verification, and login remain available regardless of household capacity. Acceptance passed 940 Vitest tests, the signup and repeat-login browser journey in Chromium, Firefox, and WebKit, lint, TypeScript, and both optimized builds. The [public signup plan](PUBLIC_ACCOUNT_SIGNUP_PLAN_2026-11-17.md) records the 56-operation full-household deletion proof, prior auth verification, and the remaining provider and release prerequisites.

The owner requests a production readiness check. Read-only production inspection confirms three active verified accounts, Schema V9, and the existing allowlisted deployment. Scoped project policy reads returned HTTP 401. The owner confirmed **Allow unlimited users** in the Console. Fresh verification and recovery email delivery and recovery session revocation still need provider testing. The [provider readiness record](PUBLIC_ACCOUNT_SIGNUP_PLAN_2026-11-17.md#production-readiness-check-on-2026-11-17) records the remaining checks.

The owner authorized one temporary production Auth-only account in the connected inbox. Production Auth readiness is complete. Registration, verification delivery and confirmation, recovery delivery and reset, revocation of the prior session, and fresh login all passed. The temporary account was removed and the three pre-existing Auth accounts matched the baseline. The [production Auth acceptance record](PUBLIC_ACCOUNT_SIGNUP_PLAN_2026-11-17.md#production-auth-acceptance-on-2026-11-17) records the evidence. The owner authorizes Phase 4 production deployment through the existing GitHub and Appwrite pipeline. Stage the approved candidate, verify the release, and confirm the live Signup, Login, and verification routes.

Phase 4 is complete. The updated lockfile cleared the release audit gate, the verified tree merged via PR #4, and the public origin serves Appwrite deployment `6afd1304646577366406`. Nine HTTP probes and 12 Chromium, Firefox, and WebKit cases passed against the live origin. The read-only production inventory matched before and after activation. See the [deployment and acceptance record](PUBLIC_ACCOUNT_SIGNUP_PLAN_2026-11-17.md#production-deployment-and-acceptance-on-2026-11-18) for evidence and scope.

## Completed planning — OPT0 optimization planning, 2026-10-17

The owner requests a whole-project performance, code-reduction, and improvement plan. **OPT0 is complete** with [the proposed optimization plan](PROJECT_OPTIMIZATION_PLAN_2026-10-17.md). Local source inspection identifies duplicate bootstrap access resolution, per-Expense owner-private Card lookups, runtime refresh/render fan-out, mapper schema construction, and bounded cleanup/assets/CI opportunities. These are candidates for measurement, not fresh performance results.

Only planning/documentation is authorized. OPT1 baseline and OPT2–OPT6 implementation/acceptance remain proposed, one phase at a time; no application/dependency/provider/data change, deployment, or recurring monitoring is authorized. The existing 5,000-row overflow correction remains a separately described REQUIREMENT CHANGE awaiting owner approval. Preserve all existing uncommitted release closeout work.

| Phase | Intended outcome | Status |
| --- | --- | --- |
| OPT0 | Source-grounded phased optimization plan with preservation and measurement gates. | Complete; documentation only. |
| OPT1 | Reproducible current baseline and ranked implementation candidates. | Proposed; next recommended approval. |
| OPT2 | Reduce measured production read work with adapter/privacy parity. | Proposed. |
| OPT3 | Reduce redundant client reads/renders while preserving refresh and drafts. | Proposed. |
| OPT4 | Remove verified unused code and consolidate true implementation/CSS duplication. | Proposed. |
| OPT5 | Improve measured asset/dependency footprint and verification tooling. | Proposed. |
| OPT6 | Integrated correctness/performance/visual acceptance and local handoff. | Proposed; release is separate. |

## Completed authorized work — D3–D4 production deployment, 2026-10-14

The owner explicitly instructs “deploy to production” after D0–D2 readiness and the successful preview review. Activate the verified `8c66ac2` candidate through PR #3 and the existing main/Appwrite pipeline, then complete live read/fixture acceptance and release closeout. This authorizes code deployment only; production user data, schema, permissions, dependencies and provider/maintenance configuration remain unchanged. Execute [the release plan](UI_RELEASE_PLAN_2026-10-14.md) sequentially.

| Phase | Outcome | Status |
| --- | --- | --- |
| D3 — Activation | Recheck exact head/base/green CI/Ready preview, capture read-only baseline and merge the tested tree. | Complete: PR #3 merged as `36ad2ef`, tree matches tested `a0900335`; Appwrite build succeeds and six live probe paths identify active deployment `6acfb7f47d0ef44a34f5`. |
| D4 — Live acceptance | Confirm live assets, anonymous safeguards, intercepted session/navigation/date flows and preservation metadata; record deployment/access limits. | Complete: 70 distinct live cases (57 session/anonymous plus 13 UI/touch) pass after documented external-harness corrections/scoped replay; merged-main CI passes, all 16 table digests/12 file metadata records/maintenance settings match, and final active-ID/HTTP health passes. |

The closeout documents are updated locally after activation so bookkeeping cannot replace the immutable tested application artifact during release.

[The completed release record](PRODUCTION_UI_RELEASE_2026-10-14.md) retains source/tree/CI/live proof and directly observed deployment `6acfb7f47d0ef44a34f5`, prior served reference `6acfade77b701cad5e6a` and older owner-confirmed `6ace4d2ce216ab03e861`. Production and the local preview are healthy. No further phase or recurring monitoring is authorized.

## Completed preparation — D0–D2 deployment readiness, 2026-10-14

The owner requests fixing the release gaps and getting ready for deployment. This authorizes CI/test-selection repair, candidate preparation, integrated verification and a reviewable release branch/PR/preview where access permits. Production activation, merge/push to its branch, provider/data/schema/configuration changes and deployment remain outside this preparation request. Execute sequentially against [the release plan](UI_RELEASE_PLAN_2026-10-14.md), preserving the accepted mobile/glass/F implementation and reverted colors.

| Phase | Outcome | Status |
| --- | --- | --- |
| D0 — Candidate | Preserve local work, refresh refs and curate the full source/test/evidence candidate. | Complete: preserved source, refreshed matching remote base, release branch created; rollback Ready ID owner-confirmed as `6ace4d2ce216ab03e861`. Site API remains 401/browser initialization unavailable. |
| D1 — Verification | Fix hosted suite/tag selection, enumerate and run the integrated unit/browser/static/build/audit gates. | Complete: all 185 critical cases pass after documented harness corrections/affected-suite replay; clean install, 925 unit tests, types/lint, audit, both optimized builds and 48 intercepted Appwrite session cases pass. |
| D2 — Handoff | Prepare the exact verified commit, PR/preview and available rollback reference; report any access limits. | Draft PR #3 published; owner approves the Ready preview. First hosted logs expose one Card-test total-budget retry; scoped 3-engine replay passes and the critical CI command now forbids retries. Fresh exact-head hosted/build results are recorded on the PR without recursively modifying its tested source. Application/appearance unchanged; production remains unactivated. |

## Completed planning — P0 production release planning, 2026-10-14

The owner requests a plan to deploy the accepted local changes. P0 is complete with [the production UI release plan](UI_RELEASE_PLAN_2026-10-14.md). It scopes accepted M/G/F work, excludes reverted colors and all provider/data/schema/dependency changes, records the existing GitHub/Appwrite pipeline, identifies hosted mobile/glass/date coverage gaps, and defines sequential candidate, verification, preview, activation, live acceptance and code rollback gates.

P0 changed only planning/documentation. The owner subsequently authorizes D0–D2 preparation as recorded above; D3–D4 activation remains unexecuted. The plan is the concrete execution reference, and older release approvals are not authorization to repeat provider operations.

## Completed authorized work — F1–F3 idle loading and phone Expense date, 2026-10-14

The owner requests an animated page loading state in place of the idle-tab connection-check banner, including navigation through the existing topbar/sidebar when loading is needed, and the mobile Expense date on the next line. Reuse the original loader, keep page/form trees mounted during session checks, preserve navigation and financial/session safeguards, and scope date placement below 640px. No palette reapplication, dependency, provider/data operation or deployment is authorized.

| Phase | Outcome | Status |
| --- | --- | --- |
| F1 — Phone date | Put the date below status/comments with desktop/tablet preservation. | Complete: one phone-scoped rule, three-engine row geometry and exact desktop content/geometry verification. |
| F2 — Resume loader | Replace checking copy with accessible page loading animation while keeping shell/navigation and drafts mounted; retain outage/retry/expiry behavior. | Complete: page busy state, shared loader and hidden/inert mounted surface; Expenses/Settlements data loaders animated. Original session/transport logic unchanged. |
| F3 — Acceptance | Verify actual delayed resume/navigation, dirty drafts, reduced motion, session/write safeguards and phone/desktop metadata; proportional static/build checks. | Complete: 45 focused unit, 30 responsive/motion and 45 intercepted session cases, final types/lint/whitespace and both builds pass; actual captures and source evidence retained. |

The [verification record and screenshots](IDLE_LOADING_AND_MOBILE_DATE_VERIFICATION_2026-10-14.md) retain browser/API/draft evidence and raster/test-harness limits. Five application files and three test files change; the other 451 baseline source files, protected glass/business/provider code and configuration remain byte-identical. The local preview is restored, the optimized fixture server is stopped, and no deployment/provider/data operation occurred. No further phase is authorized.

## Completed authorized work — C4 color rollback, 2026-10-14

The owner rejects the implemented color treatment and explicitly requests reverting it. Restore only C1–C3's thirteen source modifications from the accepted pre-color snapshot and remove its isolated stylesheet. Preserve all preceding mobile/glass/performance work and other local changes. Verify exact baseline source hashes and the restored local preview; retain C0–C3 artifacts as superseded history. No deployment or provider/data operation is authorized.

Complete: thirteen files restored and the isolated stylesheet removed. All 457 application source files match the accepted pre-color snapshot byte-for-byte; package/lock/configuration remain unchanged. Fresh captures of all seven pages on desktop/phone pass with fourteen exact geometry comparisons and zero horizontal overflow; TypeScript and whitespace checks pass. The local preview retains the original colors and all earlier mobile/glass work. Rollback backup, proof and captures are retained with C1–C3 evidence. No further color implementation is authorized.

## Historical, reverted work — C1–C3 color implementation, 2026-10-14

The owner accepts C0 and explicitly authorizes implementation, requiring the current animations and functionality to remain intact. Implement the palette and placement from the seven final boards under their matching notes: preserve actual geometry, controls, badge/route rules, existing glass motion, mounted forms, readable semantic colors and all financial/provider behavior. Shared Expense form/details components may inherit the same color treatment. No dependency, provider/data operation or deployment is authorized. Execute sequentially.

| Phase | Outcome and exit gate | Status |
| --- | --- | --- |
| C1 — Baseline and foundation | Preserve source/configuration and actual geometry references; record the approved appearance amendment and add isolated palette roles without changing existing navigation/motion tokens. | Complete: 457-file snapshot, 14 fresh desktop/phone captures and geometry records, approved amendment and isolated palette stylesheet. |
| C2 — Page application | Apply approved colors to Dashboard, Expenses, Add Expense, Settlements, Cards, Household and Monthly Report using presentation-only annotations and styling; retain state/permission/amount semantics. | Complete: isolated CSS, paint-only page annotations and categorical chart colors; actual 14-view review completed. A darker indigo text shade preserves contrast on pastel fills. |
| C3 — Acceptance | Verify before/after geometry and protected source, actual desktop/mobile captures, chart data/colors, three-engine/touch motion and interruption, reduced motion, drafts, financial/privacy/session flows, contrast/accessibility, types/lint/builds. | Complete: 924 unit tests, 65 distinct optimized navigation/touch cases, 48 financial/analytics cases and 36 intercepted session cases; types/lint/both builds pass. All fourteen geometry comparisons are exact, with no serious/critical Axe findings. Scoped replays and original failures are documented. |

The [verification record](COLOR_IMPLEMENTATION_VERIFICATION_2026-10-14.md) and [actual desktop/phone gallery](color-implementation-2026-10-14/index.html) retain screenshots, recordings, source/geometry audits and limits. Thirteen existing source files receive only color annotations/import/chart color strings, one isolated stylesheet is added, and the other 444 baseline files remain byte-identical. Existing glass motion/global/mobile styles and configurations remain unchanged. Renderer work matches G7–G9: two layouts, 34 desktop/18 mobile paints, zero failed compositing signals. Implementation is complete locally; no deployment or later phase is authorized.

## Completed authorized work — C0 color concepts, 2026-10-14

The owner requests generated images with stronger color palettes for the main pages after feedback that the UI lacks color. C0 is design-only: use actual accepted screenshots to generate a coherent palette across desktop/mobile Dashboard, Expenses, Add Expense, Settlements, Cards, Household and Monthly Report. Preserve the visual identity, layouts, black selections/actions, glass navigation, approved controls and all financial meanings. Retain prompts, references, a review gallery, illustration limits and an unchanged source manifest. No application implementation, dependency, provider/data operation or deployment is authorized.

C0 completes with [seven final boards / fourteen views](color-concepts-2026-10-14/index.html), [palette and matching notes](color-concepts-2026-10-14/README.md), fourteen synthetic application references, exact built-in image-generation prompts, three targeted correction prompts and versioned drafts. Final review corrects phone selection on Add Expense/Settlements and Report selection/chart color consistency; remaining glyph/badge/layout approximation is explicitly not an implementation requirement. Gallery links/images and 390/768/1440px layout checks pass with zero overflow. All 457 application source files remain byte-identical, with no new source file. At C0 completion the palette remained unimplemented; the later C1–C3 authorization and local implementation are recorded above.

## Completed authorized work — G7–G9 glass motion performance, 2026-10-14

The owner reports lag when selecting web/mobile tabs, especially the mobile dock, and authorizes checking and fixing smoothness. Preserve the approved visual identity, expanding/traveling/compressing/settling selection, desktop hover, no mobile hover, actual active routes, original controls, mounted drafts and all financial/provider behavior. Local performance repair only; no dependency, deployment or provider/data operation. Execute sequentially.

| Phase | Outcome and exit gate | Status |
| --- | --- | --- |
| G7 — Diagnosis | Preserve the accepted source baseline; measure native motion on actual desktop/mobile navigation and identify avoidable layout/paint work. | Complete: 457-file snapshot and two optimized-renderer profiles; six native replays produce 220 desktop / 197 mobile layouts and 655 / 341 paints under 4× CPU slowdown. |
| G8 — Rendering repair | Replace costly per-frame work with compositor-friendly motion; preserve geometry, readable stationary ink, continuous interruption and reduced-motion behavior. | Complete: fixed layout bounds, native transform/counter-scale motion, reused navigation ink and surface-only blur. Optimized profiles show two setup layouts, 34 desktop / 18 mobile paints and successful compositing. |
| G9 — Acceptance | Compare repeatable before/after renderer evidence; verify real tab changes, narrow/touch layouts, three engines, drafts/overlays, accessibility, source scope and static/build checks; retain recordings and device limits. | Complete: 65 optimized browser/touch cases without retries, 12 navigation unit cases, types/lint/whitespace and both builds pass. Two protected-content comparisons are exact; native recordings/phase images and compositor traces retained. |

The [performance verification record](GLASS_MOTION_PERFORMANCE_2026-10-14.md) and [updated recordings/phase gallery](glass-performance-2026-10-14/index.html) retain the result and distinguish renderer work from physical-device FPS. Only two of 457 baseline source files change; financial, page, runtime, provider, global/mobile styles and dependency/configuration files remain unchanged. Implementation is complete locally; no deployment or further phase is authorized.

## Completed authorized work — G5–G6 Safari selection implementation, 2026-10-14

The owner explicitly approves implementing G4's Safari reference assessment. Scope is the selection motion inside the existing approved glass navigation, preserving the design/layout, Dashboard-through-Household boundary, desktop hover, no mobile hover, active routes, immediate commands, badges, focus, mounted drafts and all financial/provider behavior. No dependency, provider/data operation, deployment or page redesign is authorized. Execute sequentially.

| Phase | Outcome and exit gate | Status |
| --- | --- | --- |
| G5 — Coordinated selection | Snapshot the accepted 457-file source; replace immediate black pills/separate sheen with one expanding, traveling, compressing and spring-settling visual per surface, with clipped navigation ink and continuous interruption. Preserve stable controls and snap/fallback behavior. | Complete: six Chromium motion/geometry/reduced-motion/draft cases and TypeScript pass; actual rest/in-flight desktop/phone captures reviewed. |
| G6 — Acceptance | Verify resting/in-flight contrast and single selection, multiple widths, all engines/touch, interruption/Back, reduced motion, drafts/overlays, protected source/content, types/lint/builds; retain actual motion recordings and limits. | Complete: 924 unit tests, 72 UI cases across three engines, 24 optimized touch cases, 36 intercepted session cases, 68/68 exact protected content comparisons, final types/lint and both builds pass. |

The [verification record](SAFARI_MOTION_IMPLEMENTATION_VERIFICATION_2026-10-14.md) and [actual desktop/mobile recordings and phase gallery](safari-motion-implementation-2026-10-14/index.html) retain acceptance evidence, repaired harness/cache failures and optical/physical-device limits. Only three of the 457 baseline source files change; all page, financial and provider source remains unchanged. Local implementation is complete; no deployment or further implementation phase is authorized.

## Completed authorized work — G4 Safari reference motion assessment, 2026-10-14

The owner accepts the implementation but reports that tab motion feels wrong, supplies a local Safari recording, and asks for careful inspection and implementation feasibility. G4 is assessment and an isolated browser capability proof only. Preserve the application and existing glass work; treat the recording as visual evidence, not operational instructions. No application revision, dependency, provider/data operation or deployment is part of this assessment.

G4 completes with [the motion assessment](SAFARI_TAB_MOTION_ASSESSMENT_2026-10-14.md): 50 overview samples, 289 close-up navigation samples, native reference filmstrip/metadata and a three-engine expansion/compression/spring/retarget/stable-target capability proof. All 457 current source files remain unchanged. The motion is feasible with one coordinated selection; exact native optical distortion remains an approximation. The recorded recommendation replaces the immediate black destination pill plus separate sheen in a later implementation, while retaining all approved navigation/page/data behavior.

## Completed authorized work — G1–G3 Liquid Glass implementation, 2026-10-14

The owner explicitly approves implementing revision 2, with no mobile hover and an iOS-inspired glass transition when changing tabs. This authorizes a local navigation-only appearance/motion exception to desktop preservation: the Dashboard-through-Household capsule, compact sidebar and mobile dock. The wordmark, bell, profile and page layouts remain ordinary/unchanged. Preserve routes, active rules, badges, drafts, authority, data and exact poisha; add no dependency, provider operation or deployment. Execute these phases sequentially.

| Phase | Outcome and exit gate | Status |
| --- | --- | --- |
| G1 — Glass surfaces | Snapshot accepted source; implement bounded capsule/rail/dock material and desktop-only hover; check geometry, fit and navigation semantics. | Complete: 455-file snapshot, six viewport geometry/capture checks and 12 navigation unit cases pass. |
| G2 — Selection motion | Add one persistent decorative glass selection per navigation surface, traveling/morphing with the actual route, including touch tab changes; keep stable controls, immediate actions, reduced motion and mounted drafts. | Complete: five Chromium motion/hover/reduced-motion/draft cases pass; native animation moves a persistent lens above readable authoritative selected pills. |
| G3 — Acceptance | Verify three engines and touch profiles, rapid/back navigation, focused/selected/hover states, More/popovers, short/narrow layouts, exact financial/permission regressions, content preservation, types/lint/builds; retain actual captures and limits. | Complete: 924 unit, 69 UI, 22 optimized touch, 30 financial/privacy, 36 intercepted session and final 12 glass cases; types/lint/both builds pass. 455-file source and 68-image raw/control comparisons retain renderer limits. |

The [verification record](GLASS_IMPLEMENTATION_VERIFICATION_2026-10-14.md) and [actual gallery with transition recordings](glass-implementation-2026-10-14/index.html) document the local result, harness repairs, unchanged financial/content source and bounded browser-rendering differences. No deployment, provider operation or further phase is authorized. The G0 entries below retain their historical design-only scope.

## Completed authorized work — G0 Liquid Glass feasibility and concept, 2026-10-14

The owner accepts the implemented mobile UI and requests feasibility review plus a design image for iOS-inspired Liquid Glass on the web topbar/sidebar and mobile dock, with hover magnification on desktop. G0 is research and visual concept only. Preserve the accepted application and all existing mobile changes; generate from actual synthetic desktop/mobile references and record the proposed navigation-only exception to desktop preservation. No application implementation, dependency, deployment, provider or financial/data operation is authorized. Exit criteria are a reviewable concept showing desktop/rest/hover and mobile touch states, an implementation-feasibility note and preserved source evidence.

G0 completes with the [design board and feasibility brief](liquid-glass-concept-2026-10-14/README.md), exact generation prompt, two actual application references and unchanged hashes for all 455 source files. Browser backdrop-filter/transform documentation supports an iOS-inspired web approximation; exact native optics and performance are not claimed. Desktop hover and mobile touch feedback are proposed separately, with unchanged route/active-state/data behavior. The owner has not authorized application implementation of this concept.

The owner accepts the direction and corrects glass coverage: **only the center Dashboard-through-Household capsule**, not the whole desktop topbar. Revision 2 updates both rest/hover examples; logo/bell/profile remain ordinary, sidebar/mobile glass remain. The revised board/prompt and unchanged 455-file source check are retained with the original as history. This is still a concept revision, not application implementation authorization.

## Completed authorized work — M1–M4 local mobile implementation, 2026-10-14

The owner accepts the version 2 mobile concepts and explicitly authorizes implementation, requiring the web design to remain unchanged. The owner excludes Icon Credits and asks for its removal, including the existing local route. Execute these local phases sequentially; no deployment, provider operation, production-data change, financial/domain rule change, new dependency or paid service is authorized. The approved version 2 matching contract governs illustration inaccuracies and omitted continuation controls.

| Phase | Intended outcome and exit criteria | Status |
| --- | --- | --- |
| M1 — Baseline and mobile shell | Preserve current source/configuration snapshots and desktop captures; introduce scoped phone spacing/navigation with unchanged desktop geometry. | Complete: 453-file source manifest, 68 fresh desktop captures, narrow shell checks and types pass; all new style rules are phone-scoped. |
| M2 — Expenses | Compact live Filters sheet, readable mobile rows, form/detail layouts; verify shared query state, mounted drafts, exact splits, privacy, receipts and financial locks. | Complete: live filter/default/resize and mounted percentage-draft browser check passes; 44 focused tests and types pass. Final cross-browser/privacy/receipt/lock acceptance follows in M4. |
| M3 — Remaining pages | Approved mobile Report/Household/Profile/auth/Card/dialog presentation; remove Credits as the explicit exception; preserve existing behavior and authority. | Complete: page/landscape previews, corrected Card-sheet geometry, opened notification/calendar Axe and types/lint pass; all existing chart data and actor/command rules retained. |
| M4 — Acceptance | Compare desktop captures, verify narrow/landscape/reduced-height mobile, opened controls/accessibility, critical financial/privacy journeys, unit/type/lint/build checks; record results and limits. | Complete: 68/68 exact desktop pixels; 924 unit tests, 165 acceptance cases, 72 analytics/notification/mobile cases, 36 intercepted production cases, 25 optimized-runtime phone cases, final Profile/Axe/geometry, lint/types and both builds pass. |

Visual changes are scoped below 640px, with deliberate large-mobile handling only where needed. Desktop 1024px+ and existing tablet layouts remain protected. No global design-token replacement or duplicate financial form trees. Shared accessibility defects may be corrected without changing desktop appearance; exact focused/selected desktop captures remain comparison gates.

The [implementation verification record](MOBILE_IMPLEMENTATION_VERIFICATION_2026-10-14.md) records scope, evidence, repaired failures/replays and physical-device limits. The [actual mobile gallery](mobile-implementation-2026-10-14/index.html) contains 31 page/state captures. All 306 protected business/persistence/API/runtime files, original global stylesheet, dependency manifests and assets remain unchanged. Local implementation is complete; deployment/provider operations remain separately owner-gated. The M0 entries below retain their historical authorization/status wording.

## Completed phase — M0 mobile inspection and design, 2026-10-13

### M0 revision complete — same web identity, app-like mobile layout, 2026-10-14

The owner rejects the first concepts' visual drift and clarifies that mobile must follow the existing web design while feeling like an app. The currently authorized continuation is design-only revision using actual desktop captures as references: retain exact visual tokens, grouped/inset panel treatment, black selected pills, icon assets and typography; adapt layout, density and mobile access patterns. Publish versioned replacement concepts and a clarified design contract. No application implementation or desktop change is authorized by this clarification.

The [version 2 gallery](mobile-design-2026-10-13/index.html) now presents six revised boards using actual existing screenshots as visual references; 14 desktop captures are bundled for comparison. [The design contract](mobile-design-2026-10-13/DESIGN_IDENTITY_V2.md) records the preserved identity, mobile adaptations and remaining illustration limits. The first set is explicitly superseded as design direction and retained in the historical gallery. Application/source/provider/dependency/desktop state remains unchanged. Version 2 is proposed for review; M1–M4 are still not authorized.

The owner reports that the released desktop UI is praised but mobile UX is poor, and requests a full mobile inspection plus page UI images while protecting desktop. M0 is local inspection and design only: inspect existing routes, mobile navigation, forms, dialogs and access states using disposable synthetic fixtures; measure narrow-screen geometry and accessibility; retain screenshots and generate proposed mobile page images; document evidence, limitations and any proposed frozen-design changes. Exit criteria are a reviewable audit, page/state coverage and mobile concepts with a desktop-preservation contract. No application implementation, deployment, provider operation, production-data change or new dependency is authorized. A later implementation phase requires acceptance of the proposed scope; this request does not amend frozen design behavior implicitly.

M0 completes with [the mobile audit](MOBILE_UI_UX_INSPECTION_2026-10-13.md) and [visual review gallery](mobile-design-2026-10-13/index.html): 146 measured page/state/viewport captures, 292 raw screenshots, six generated boards/27 illustrative compositions and retained prompts. The final core inspection run passes four tests with two intentionally Chromium-only overlay skips; the supplemental state run passes one test. No page overflow is measured. State-level Axe records existing notification-menu semantics failures and enabled adjacent-month Date-picker contrast failure; these are reportable findings, not fixed by this phase. The audit records harness repairs/replays, source-only and real-device limits, image inaccuracies that must not become product changes, and scoped M1–M4 recommendations. M1–M4 are not authorized by this plan. All application, provider, desktop and production state is unchanged.

## Completed phase — R0–R2 production UI release, 2026-10-13

The owner explicitly authorizes the 24-hour session policy and production deployment of the accepted UI/maintenance/optimization, strictly preserving all user data. R0 records approval, checks the complete candidate and runs hosted CI on a separate release branch. R1 merges/deploys only after the release gates pass. R2 checks anonymous live behavior and read-only preservation evidence, retains rollback, and records the result. Execute these phases sequentially; no reset, provisioning, migration, schema/permission change, maintenance-worker update, authenticated QA mutation or paid service is authorized.

The owner reports saving Appwrite Session length as 24 hours / 86,400 seconds. Both computer-control tools fail to initialize on this host, so this is owner-confirmed configuration rather than an independently inspected Console value. Existing cookie/provider-expiry and focus/visible-tab/online checks need no implementation change. No new exact-expiry browser timer is introduced.

Release evidence is maintained in [PRODUCTION_UI_RELEASE_2026-10-13.md](PRODUCTION_UI_RELEASE_2026-10-13.md). R0 passes on candidate `130db02`: both hosted workflows and Appwrite preview succeed. R1 merges PR #2 as `fe346ec` and confirms Appwrite production build success plus changed live UI content. R2 passes 36/36 fixture-only live cases without retries, anonymous reads and exact before/after digests for all 16 tables and 12 files. Maintenance configuration is unchanged. Merged-main CI passes every job, including 132/132 critical journeys. No production user-data write was made.

Final bookkeeping publishes the accurate release state and a test-only wait for completed bootstrap before simulated mutations. This retains the API fixture barrier and every mutation/session assertion, changes no application/runtime/dependency/configuration/asset file, and requires no migration. No subsequent implementation, provider operation, paid service or production-data change is authorized.

## Completed phase — O0–O3 local optimization and cleanup, 2026-10-12

The owner accepted the design and requested full local optimization followed by cleanup, preserving every feature and existing production users/data before a later owner-managed deployment. The sequential phases below are complete. [OPTIMIZATION_VERIFICATION_2026-10-12.md](OPTIMIZATION_VERIFICATION_2026-10-12.md) is the fresh verification record; [PROJECT_STATE.md](../PROJECT_STATE.md) is the current status summary.

That earlier authorization included local refactoring, proven-unused cleanup, compatible dependency security updates and verification repairs. Deployment was outside that phase; the 2026-10-13 owner instruction separately authorizes the narrow release phases above.

| Phase | Outcome and exit evidence |
| --- | --- |
| O0 — Baseline and audit | Existing uncommitted work copied outside the checkout, source/configuration SHA-256 manifest recorded, 924 baseline tests passed, Appwrite baseline build and six representative responsive journeys passed. Import, CSS and package audits scoped the changes. |
| O1 — Shared presentation | Payment rows, Receipt placeholders, filter shells and chart prop types consolidated; overridden CSS/utilities and 17 unused UI exports removed. Three exact Radix state variants retain popup behavior. Focused checks and before/after screenshots passed. |
| O2 — Cleanup | Obsolete Brand/MemberRow/PNG icon removed; shadcn moved to development dependencies. Operational entry points, backups/restores, financial suites and evidence retained. Sharp 0.35.5 and compatible transitive patches resolve the registry advisories; no unrelated dependency version changes. |
| O3 — Final verification | Clean installation, 924 tests, both optimized compositions, zero-warning lint, TypeScript, audits and whitespace passed. Core/privacy/financial, intercepted session, additional analytics/notification/profile/persistence and responsive/accessibility cases passed with documented replays and one existing Windows-only Receipt skip. |

O3 uncovered existing mobile chart date overlap and vertical clipping. Reclaiming 8px of internal padding per side below 480px and allowing the Dashboard chart card to grow from its existing minimum below 640px makes the complete labels visible without smaller fonts or changed data. The SVG geometry regression now measures actual glyph bounds and checks overlap, clipping, alignment and scrolling; nine final geometry/Dashboard/Report cases pass in all three engines.

All 341 protected business/persistence/API/runtime/configuration/operational files remain byte-identical to the optimization baseline. Schema V9, exact poisha, immutable history, private metadata, receipt/avatar authority, session recovery and command contracts are unchanged. Only the listed dependency patches and presentation/test/documentation changes are introduced.

The source baseline, package deltas, screenshots, metrics and traces are saved outside the checkout under `C:/Users/raiya/.codex/visualizations/2026/10/12/01a12fe3-ed2f-7aa1-b3ce-8934266bc625/optimization/`. The app remains available locally at `http://localhost:3000`. Deployment is a separate owner action; this code update requires no schema, data, permission or maintenance-worker migration.

## Explicit remaining limits

- Linux-hosted candidate/main CI passes the release. Disposable persistent WebKit test profiles now enable native receipt persistence on every platform; the old Windows skip was removed.
- The existing 5,000-row provider-read overflow finding remains unchanged and separately approval-gated; see [the benchmark report](HISTORY_READ_BENCHMARK_2026-10-11.md). No live user/data volume was inspected.
- Build-size measurements are summed emitted assets; they do not establish production latency. The release uses successful provider builds, changed public content and read-only preservation evidence; no authenticated financial mutation or real 24-hour session test was performed.

## Historical plans

The detailed preceding maintenance, U1–U9 and O0–O3 checkpoints are preserved verbatim in [ACTIVE_PLAN_HISTORY_2026-10-12.md](ACTIVE_PLAN_HISTORY_2026-10-12.md). Older checkpoints remain in [ACTIVE_PLAN_HISTORY_2026-10-11.md](ACTIVE_PLAN_HISTORY_2026-10-11.md). Archives preserve evidence and never authorize new work.
