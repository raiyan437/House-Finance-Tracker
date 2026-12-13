# Production and Appwrite remediation plan

**13 December 2026 · All 27 fixes implemented locally · Production rollout pending**

The 9 December audit covered commit `9295c13`, Appwrite Site `6b1843c8b59972d549c4`, maintenance deployment `6b16f69c4a016542c705` and Schema V12. The implementation is in the working tree based on that commit. Recheck deployed identities before a release. The audit observations below describe the December 9 snapshot.

The owner approved the five phases and the rejoin rule in issue 24. The [implementation record](ACTIVE_PLAN.md#production-and-appwrite-remediation) distinguishes repository tests, read-only Appwrite evidence and outstanding operational checks. The acceptance sections below remain the full release checklist.

## Execution order

| Local phase | Entry | Work in order | Exit evidence |
| --- | --- | --- | --- |
| A · Expense saves | Approved local scope and clean test fixtures | 1 → 2 | Create, edit, reload and same-command retry produce one intended result. |
| B · Recovery and receipts | A verified locally | 3 → 4 | Schema inventory and crash recovery pass locally. Receipt activation waits for the recovery and worker checks below. |
| C · Household, feeds and reports | B local tests pass | 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 | Stale requests, notification visibility, month boundaries and incomplete reads pass across adapters. |
| D · Operations and APIs | C verified locally | 14 → 15 → 16 → 17 → 18 → 19 → 20 → 21 → 22 → 23 | Drift is detectable, a complete backup restores into an isolated target, quota races converge and invalid commands do nothing. |
| E · Membership and retention | D verified locally | 24 → 25 → 26 → 27 | Approved rejoin policy passes, every member reconciles and compaction detects injected errors. |

Treat each issue as a separate review, with a failing regression test, a focused fix and a passing test. If a change spans a client, API and worker, stage the compatible pieces separately. Record local verification independently of deployment. Where a policy decision is pending, record the blocked behavior and continue independent approved work. Revisit the linked items together at release time. Use the [frozen requirements](../REQUIREMENTS.md), [project rules](../PROJECT_RULES.md) and [current authorization](ACTIVE_PLAN.md) for each phase.

## Validation already performed

- **Local reproduction on December 12** — Both strict expense schemas accepted Single and rejected otherwise valid Multiple inputs. The backup list contained 15 of 19 V12 tables. A mock with 5,001 records returned 5,000. A V13 fixture with changed index definitions produced zero drift and proposed writing the V12 marker.
- **Prior production evidence** — All 69 sampled expense outcome reads failed timestamp validation. The four omitted tables held 1 salary, 3 Personal expenses, 3 carry rows and 181 notifications. Two profiles used an empty avatar ID. The last read-only household reconciliation passed. Current records may differ.
- **Verification boundary** — The steps below are proposed acceptance tests. The original audit could not read the latest Function execution result. Verify worker completion independently before closing worker findings. Keep proof in aggregate counts, hashes, versions and test results, with private financial and identity data excluded.

## Phase A · Expense saves and retries

### 1. Multiple Expense cannot be saved through the production API

**P1 · Fix** — Use the actual Single and Multiple form payloads in create and edit route tests. Add one optional, strict `manualSource` contract to both schemas. Accept shared participant IDs and nonempty items containing a name, positive safe-integer poisha and a nullable assignee. Use `assertManualExpenseAllocation` to require the amount split and exact canonical shares. Keep participant, mode, revision and backdate checks.

**Appwrite and existing data** — Persist one parent and the existing `manualSourceJson` within its size limit. Preserve older rows without this field. Trace the items through confirmation and intent hashing so an item-only change is detected. [Domain allocation](../../../src/domain/expenses/manual-expense.ts)

**Acceptance** — Save, reload and edit individually assigned, shared and mixed items, including an odd poisha split. Exercise cash and Card. Mismatched totals, invalid IDs, excess size, stale edits and unknown keys leave zero partial writes. Single remains editable. Repeat a lost response with issue 2.

[financial-command-input.server.ts](../../../src/infrastructure/appwrite/runtime/financial-command-input.server.ts)

### 2. A committed household expense can look like a failed save on retry

**P1 · Fix** — Use the existing `providerInstant` conversion on stored `completedAt` before domain validation. Verify the returned actor, command type, command ID, digest and resource identity. Follow both the shared repository and the separate transaction retry lookup so each path returns the correct original result.

**Appwrite and existing data** — Read stored offsets in place. Retain the original command ID across a retry. Recheck all available historical outcomes read-only, counting valid, malformed and missing rows. Review suspected duplicate business entries individually against their audit trails before any correction.

**Acceptance** — Exercise UTC, equivalent offsets, fractional seconds and invalid dates. Drop a success response after commit, retry and assert one expense, one audit event and one notification per intended recipient. Reusing the ID with changed items must conflict. Cover other shared-reader callers and the existing Personal retry tests.

[read-repositories.server.ts](../../../src/infrastructure/appwrite/reads/read-repositories.server.ts)

## Phase B · Recovery and receipt removal

### 3. Verified backups omit four live tables

**P1 · Fix** — Replace the 15-table constant with the approved schema inventory, including `personal_salaries`, `personal_expenses`, `carried_expense_balances` and `notifications`. Version the archive format separately from the schema. Freeze an explicit V12 inventory fixture so later additions or omissions force a coverage decision. [Schema source](../../../src/infrastructure/appwrite/schema/definitions.ts)

**Appwrite and existing data** — For a new archive format, record source schema, table IDs including empty tables, unique row IDs, canonical hashes, counts and binary inventories. Compare the live inventory, exported data and manifest against the versioned contract independently. Keep v3 readable for diagnostics and classify incomplete archives explicitly. Missing historical rows require another verified source.

**Acceptance** — Omit each table, duplicate an ID, replace a row without changing counts and add an unknown table. Every case fails verification. A populated 19-table V12 fixture including carry and Personal data must survive issues 16–19 and 23 before the backup qualifies for recovery.

[appwrite-backup.mts](../../../scripts/appwrite-backup.mts)

### 4. Receipt deletion can lose the file while its record still says available

**P1 · Fix** — Move authorization, current-state check, financial guard, terminal metadata, usage adjustment, audit, notifications, outcome and a durable cleanup marker into one transaction. Then immediately delete the exact pinned file and clear the marker. A matching replay checks pending work before returning success. Block reads once terminal. Report completion only when physical removal is confirmed.

**Appwrite and existing data** — Prefer a dedicated key in `coordination_guards` per receipt with the exact file identity. Verify key and field capacities and uniqueness, including legacy file IDs. Use the same durable handoff in both worker paths that currently delete a file first, `retentionStage` and `deleteReceiptRowsForExpense`. Recheck expiry inside the transaction, use the system expiration reason without a user actor, and retain the exact pointer until cleanup finishes. Prevent a sweeper from claiming an active removal. Treat only confirmed absence of that exact object after commit as completion. Include pending bytes in physical storage headroom. Flag pre-existing available rows with missing files for individual recovery. [Worker](../../../functions/maintenance/src/main.js)

**Acceptance** — Simulate authorization loss, transaction conflict, concurrent expiry, Storage timeout, crash on either side of file deletion and failed acknowledgement. If the removal transaction fails, its file survives. After commit the content stays inaccessible. Repeated cleanup attempts converge to one deletion and replay never doubles effects. Verify foreground deletion, error messaging, counters with issue 20 and backup behavior with 16. Any change to the immediate-removal promise needs approval.

[receipt-operations.server.ts](../../../src/infrastructure/appwrite/runtime/receipt-operations.server.ts)

## Phase C · Household actions, feeds and reports

### 5. Household commands can authorize and mutate different households

**P2 · Fix** — Capture the intended household when the action is initiated. Pass that expected ID through the service for rename, transfer, removal and leave. Inside the transaction, acquire the relevant coordination guard, resolve the actor afresh and require the role, household, target membership and audit household to agree. Reuse the existing delete check.

**Appwrite and existing data** — Treat the expected ID as a precondition. Authority comes from the authenticated session and current rows. Bind new command digests to the expected scope. Coordinate client and API rollout with issue 6. For an old request lacking required context, replay a proven prior outcome or request a refresh before a new mutation.

**Acceptance** — Pause after the initial read, switch membership or transfer leadership, then resume. Assert a state-change error and zero changes to either household, guards, audits and notifications. Cover successful actions, self-target rules and unchanged rename.

[command-household.server.ts](../../../src/infrastructure/appwrite/runtime/command-household.server.ts)

### 6. Successful join decisions, departures and deletions can report failure on retry

**P2 · Fix** — Move authenticated outcome resolution ahead of first-execution membership and pending-request checks for accept, reject, cancel, leave and delete. Derive the same descriptor used at commit from the validated command envelope. Keep the transactional outcome check and re-read after a concurrent winner. [Delivery code](../../../src/infrastructure/appwrite/runtime/command-context.server.ts)

**Appwrite and existing data** — Use issue 2’s timestamp handling. Respect the historical intent encoding, including an empty leave intent. Match the original actor, command type, ID and digest before returning a minimal acknowledgement. Replays after lost access expose no current household details. Fail closed on an unreadable outcome.

**Acceptance** — Lose each response after commit, including two simultaneous attempts. Retry before and after joining another household. Expect original success, exactly one transition and one set of side effects. Changed intent conflicts, a different actor cannot claim the result and a fresh command runs every current business check.

[household-service.ts](../../../src/application/services/household-service.ts)

### 7. A notification can roll back a valid expense or household change

**P2 · Fix** — Bound generated titles and bodies at the shared notification builder. Reserve room for the action and a short fallback, then shorten variable text on a Unicode grapheme boundary within the existing 120/240 limits. Final validation still rejects invalid event types, scope and recipient combinations.

**Appwrite and existing data** — Use the same copy builder for Appwrite and IndexedDB. Keep full source names, financial values, event keys and deterministic recipient IDs. Exercise every producer that interpolates a display, expense or household name. Preserve atomic notification writes when a real persistence error occurs.

**Acceptance** — Reproduce the 230-character expense name. Test exact boundaries, long household names, Bangla, combining marks and emoji. The financial command and its notifications commit together, output remains readable, no broken characters appear and retries have the same IDs.

[notification-policy.ts](../../../src/application/notifications/notification-policy.ts)

### 8. Rejected applicants cannot see their join decision

**P2 · Fix** — Create a minimal account-scoped `join-request-rejected` event for the requester. Omit household identity, linked entities and private details. Send the user to the normal Household landing page. Apply the same rule in the [local writer](../../../src/infrastructure/indexeddb/atomic-household.ts).

**Appwrite and existing data** — For retained legacy rejections, project only the authenticated recipient’s matching event to the same safe wording before ordinary household filtering. Discard old link and text fields. Share this narrowly scoped rule with latest, list, unread and mark-read operations. Keep the Dhaka cutoff and normal membership rules for all other events.

**Acceptance** — Reject a request with no active membership. Confirm one visible decision in both adapters, correct unread count and read acknowledgement, including after joining elsewhere. An unrelated account sees nothing. Expired decisions and unrelated former-household activity remain hidden. Repeat with issue 9.

[command-household.server.ts](../../../src/infrastructure/appwrite/runtime/command-household.server.ts)

### 9. The notification bell and list paginate before checking visibility

**P2 · Fix** — Resolve active membership once per request. Select by recipient, retention cutoff and permitted scope, including the legacy case in issue 8, before counting visible rows. Use descending creation time and unique ID as the tie-breaker. Apply the same ordering and visibility in both adapters. Recheck authorization before returning household activity or marking a row read.

**Appwrite and existing data** — Use a tested provider filter or merge bounded, individually ordered account, active-household and legacy-decision pages with deduplication. Keep existing offsets as visible offsets within their 0–5,000 range. Return five visible bell items and collect 51 visible list rows to emit 50 plus an accurate continuation. For a changing feed, carry a last-visible sort key for new clients and restart after scope changes. Scan unread batches without skipping rows as they become read.

**Acceptance** — The 52-row fixture with two hidden returns 50 distinct visible IDs and no next page. Also cover 51 visible, all-hidden first pages, tied timestamps, inserts between pages, membership loss, cutoff rollover and a partially failed mark-all retry. Reconcile unread totals exactly.

[notification-service.ts](../../../src/application/notifications/notification-service.ts)

### 10. Monthly settlement activity uses the Site server’s time zone

**P2 · Fix** — Capture the browser’s IANA time zone and validate it at the API boundary. Inject a zone-aware year/month converter into analytics. Use it separately for claim creation and resolution, the report month list and the viewer’s current month on Dashboard and Report. Use one clock instant per request. [Analytics service](../../../src/application/analytics/analytics-service.ts)

**Appwrite and existing data** — Read stored instants as UTC and convert for display using the supplied zone. Preserve date-only expense months and the Dhaka retention policy. Roll out the new parameter with the client, reject invalid zones and give stale clients a refresh path when the zone is missing. Include the zone in any report cache key.

**Acceptance** — A November 30 event at 20:00 UTC belongs to December in Dhaka and November in UTC. Verify separate creation and resolution months, year rollover, a daylight-saving transition and browser/server zone disagreement. Monthly expense totals stay identical across zones.

[product-reads.server.ts](../../../src/infrastructure/appwrite/runtime/product-reads.server.ts)

### 11. Expired spending is displayed as zero in monthly comparisons

**P2 · Fix** — Pass the authoritative expense-retention cutoff into the analytics source. Classify selected and comparison months as covered or unavailable independently of row count. A covered empty month has zero spending. Suppress derived changes, percentages, paid/share breakdowns and spending charts wherever the required history is missing.

**Appwrite and existing data** — Use the same coverage in local and production reports. Keep existing settlement activity and current outstanding visible. Carried net balances cannot reconstruct spending. Avoid a historical backfill. Proposed UI copy is “Spending history unavailable for this month.” Confirm any change to the frozen presentation before implementation.

**Acceptance** — With an October cutoff, September is unavailable and a retained empty October is zero. October versus September has no numeric comparison. Test a settlement-only old month, two covered zero months, a cutoff rollover and exact paid/share reconciliation for retained data.

[analytics-page.ts](../../../src/application/analytics/analytics-page.ts)

### 12. Full-table reads silently stop at 5,000 rows

**P2 · Fix** — Separate complete financial reads from deliberately bounded lists. At 5,000 rows issue a one-row continuation probe with identical filters, stable ordering and transaction ID. If more data exists, fail the complete read explicitly. Reject a missing or repeated cursor on a full page. Audit callers for conflicting limits.

**Appwrite and existing data** — Keep explicit bounded reads on `listRowsBounded`. Scope expensive queries first, including issue 26. For a legitimately larger dataset use a separately tested complete cursor scan with a stable ledger revision before resuming that operation. Apply the same completeness rule to independent worker scans. [Appwrite pagination](https://appwrite.io/docs/products/databases/tablesdb/pagination)

**Acceptance** — Test 0, 99, 100, 101, 4,999, 5,000 and 5,001 records plus failed continuation and duplicate cursor. Exactly 5,000 succeeds. Overflow, an unstable ledger or provider failure yields no partial balance, deletion or financial authorization. Confirm small bounded reads stop at the requested count.

[tables.server.ts](../../../src/infrastructure/appwrite/reads/tables.server.ts)

### 13. A temporary Appwrite read error can leave a membership guard stuck

**P2 · Fix** — Replace the catch-all in `readGuard` with a typed row-absence check. Verify the actual SDK error shape for a missing row. Propagate permission, missing database/table, throttling, conflict, timeout and server failures through the transaction error mapper. Keep the stored logical-key and derived-ID comparison.

**Appwrite and existing data** — Check acquire, release, transfer and other callers of the broad 404 helper. For existing state, compare active membership, leader and pending-request guards against authoritative rows read-only. Report discrepancies by category. Repair only individually verified mismatches in a guarded transaction with a fresh precondition and approval.

**Acceptance** — Inject a genuine missing row, unrelated 404, 401/403, 409, 429, timeout, 5xx and mismatched key. Only genuine absence takes the missing branch. Failed releases roll back the membership change. A successful retry allows exactly one subsequent join.

[guards.server.ts](../../../src/infrastructure/appwrite/runtime/guards.server.ts)

## Phase D · Appwrite operations and API validation

### 14. The schema plan can report zero drift despite changed indexes or permissions

**P2 · Fix** — Expand the schema reader to page through every table, column and index. Compare enabled state, row security, normalized permissions, column shape and readiness, index uniqueness, ordered columns and directions. Detect unexpected resources. Normalize provider defaults explicitly so a harmless ordering difference produces a clean plan.

**Appwrite and existing data** — Compare bucket file security, permissions, extensions, size and configured protections. Compare Function runtime, enabled state, schedule, timeout, execution permissions, logging and required scopes with the actual deployment definition. Distinguish absent, provisioning, drifted and unreadable resources. Require complete evidence for a clean gate. Report repairs separately for review. [Function deployment](../../../scripts/appwrite-deploy-maintenance.mts)

**Acceptance** — Change one setting at a time, including a same-name index with different columns or uniqueness, a disabled table, permissions, a second page of metadata and an unauthorized read. Each must identify the affected resource or incomplete check. A matching fixture and independently inspected provider snapshot agree.

[planner.ts](../../../src/infrastructure/appwrite/bootstrap/planner.ts)

### 15. An older deployment can overwrite a newer schema version marker

**P2 · Fix** — Classify the target as empty bootstrap, known upgrade, exact match, partial migration or unknown/newer version. Reject unsupported transitions in both plan and apply before any schema write. A missing marker on a populated database requires investigation. Allow an explicitly supported restart only after checking completed steps. [Apply path](../../../src/infrastructure/appwrite/bootstrap/apply.ts)

**Appwrite and existing data** — Serialize migrations by project. Re-read the expected starting version under that control, provision only the approved additive steps and wait for readiness. Recheck the full target shape with issue 14. Update the marker last in a guarded row transaction from the expected version. An older client must never lower the marker.

**Acceptance** — Test empty setup, the supported V11 to V12 upgrade, V12 rerun with zero writes, partial failure and restart, concurrent migration and V13 under V12 tooling. The future version produces zero writes. Injected provisioning failure leaves the previous version intact.

[planner.ts](../../../src/infrastructure/appwrite/bootstrap/planner.ts)

### 16. Backup verification can accept records from different moments

**P2 · Fix** — Use a short, approved maintenance window for one consistent export. Block new writes at all entry points and drain in-flight requests, uploads, scheduled work and operator scripts. Include login throttling and reads that initialize profiles. Verify the fence is effective and finish receipt cleanups before capturing the source. Abort certification if exclusivity cannot be demonstrated.

**Appwrite and existing data** — Record a common cutoff, schema, inventory, hashes and per-member ledger digests. Compare source state before and after export under the fence. Validate expense dependencies, carry, confirmed settlements, Personal ownership, available receipts and avatar pointers. Release the fence in a guaranteed cleanup path with a tested operator recovery procedure. Rehearse using synthetic data before scheduling downtime.

**Acceptance** — Attempt a write during export, simulate an already-running worker, swap equal-count row data, interrupt Storage and expire the fence. Each attempt must be blocked or invalidate the candidate. A stable snapshot restores with identical per-member balances and binary hashes through issue 19.

[appwrite-backup.mts](../../../scripts/appwrite-backup.mts)

### 17. Receipt restore uses a filename excluded by the configured bucket

**P2 · Fix** — Preflight every receipt by decoding and matching its allowlisted MIME, size and hash against metadata. Reuse the same MIME-to-extension policy as ordinary uploads. Upload JPEG as `receipt.jpg`, PNG as `receipt.png` and WebP as `receipt.webp`. Keep archive file naming independent of the upload filename.

**Appwrite and existing data** — Use the original storage file ID and private permissions in a disposable bucket with the production extension policy. Verify downloaded bytes before publishing available metadata. Preserve the historical user-facing filename. A terminal receipt requires no uploaded binary. [Appwrite bucket settings](https://appwrite.io/docs/products/storage/buckets)

**Acceptance** — Restore all three verified formats, a legacy archive path ending in `.bin` and a terminal row. Reject an unsupported format, a mismatched MIME or a corrupted file in preflight. Check that the ordinary receipt reader can open every restored available file.

[appwrite-restore.mts](../../../scripts/appwrite-restore.mts)

### 18. Restore rejects valid profiles with no avatar

**P2 · Fix** — Extract one avatar-pointer parser used by export, verification and restore. Accept absent, null or empty ID with absent or null update time as no avatar. A present pointer requires the valid prefix, owner, timestamp, safe path and one verified binary. Reject inconsistent pairs before the first write. [Coverage helper](../../../scripts/avatar-backup-integrity.ts)

**Appwrite and existing data** — Use the parsed value in the final profile loop. Retain the source absence representation accepted by the target adapter. Restore a referenced image and verify its private Storage object before the profile becomes readable. The two empty-ID profiles seen in the audit need no production edit.

**Acceptance** — Round-trip a mixed snapshot with missing, null, empty and real avatar pointers. Test an orphan binary, duplicate entry, bad timestamp, wrong owner, unsafe path and missing file. Invalid snapshots cause zero destination writes. Read back each valid profile through the app mapper.

[appwrite-restore.mts](../../../scripts/appwrite-restore.mts)

### 19. Restore can report success while stale destination rows survive

**P2 · Fix** — Keep the production-project block. Require a separate isolated project with a known schema and empty application tables and bucket. Allow only a verified bootstrap baseline such as the matching schema marker. Disable target writers. Check the full archive first, then use create-only inserts for business rows and reconcile the bootstrap marker explicitly.

**Appwrite and existing data** — Use a schema-owned field allowlist and supply row IDs separately. Test provider-managed `$sequence` on a disposable target and omit it from application data. Reject unknown business fields. After import, page through actual destination rows and files, comparing exact ID sets, canonical values, binary hashes and per-member balances with the fenced source. Exclude only documented provider-generated differences.

**Acceptance** — An extra destination row or file, same-count ID swap, missing row, changed amount, corrupt bytes and interrupted import must prevent `integrityVerified`. Retry in a fresh isolated target. Verify Personal, receipt, avatar and settlement reads. Record the separate identity prerequisites for sign-in. The archive covers application rows and files.

[appwrite-restore.mts](../../../scripts/appwrite-restore.mts)

### 20. Hourly quota reconciliation can overwrite a newer receipt counter

**P2 · Fix** — Use the existing `receipt-project-bytes` guard version as a monotonic revision if it can cover every usage transition without reset. Otherwise use a dedicated revision guard. Every writer that changes an available receipt or reservation must advance the same revision transactionally, including upload, finalization, release, removal, expiry and retention. Include issue 4’s pending physical bytes in the storage safety calculation without counting them twice.

**Appwrite and existing data** — Read the revision before a complete paged scan of receipts, reservations and counters. In each repair transaction compare and touch that revision, writing only mismatches. After a committed repair batch advance the expected revision to the one just written. On conflict discard the calculation and recompute with bounded retries. Advance the checkpoint only after commit. Deploy writer support before enabling repairs. Keep admission based on authoritative usage.

**Acceptance** — Interleave each writer between scan and repair, including a change that returns a count to its initial value. Verify exact per-expense counts and per-uploader and project byte totals. Test missing and stale counters, more than 5,000 rows, interrupted batches and a clean second pass with zero counter rewrites.

[main.js](../../../functions/maintenance/src/main.js)

### 21. Expired authentication-rate records accumulate permanently

**P3 · Fix** — Add a bounded cleanup stage to the hourly worker. Reuse a verified mapping of authentication scope to window length. Match the complete `auth-rate` key format, row identity, valid bucket number and age. Delete only windows safely past expiration, with a conservative grace period covering clock skew and rule changes. [Maintenance worker](../../../functions/maintenance/src/main.js)

**Appwrite and existing data** — Start with an aggregate dry run. The audit counted 111 records older than the longest 24-hour window. Recompute eligibility at execution. Re-read and validate each candidate in the transaction, use a resumable stable cursor and retain unknown scopes or malformed records for review. Keep identity hashes out of logs.

**Acceptance** — Test short and 24-hour windows on both sides of the boundary, current login traffic, future buckets, concurrent updates and interruption. Only expired recognized rows disappear. All financial, membership, command, quota and active throttle guards survive. A second pass finds no eligible leftovers.

[throttle.server.ts](../../../src/infrastructure/appwrite/auth/throttle.server.ts)

### 22. Malformed bodies can execute a bodyless API command

**P3 · Fix** — Give the trusted route wrapper explicit body modes. For mark-all-read accept only a zero-byte body, then provide the internal empty object to its strict schema. For JSON commands parse once and validate the original value against the declared shape. Convert decoding and shape errors into a sanitized 400. [Route contract](../../../src/app/api/app/notifications/mark-all-read/route.ts)

**Appwrite and existing data** — Keep same-origin and session checks, server-derived recipient, private response headers, a single timestamp and batches of 50. Exercise the existing browser POST with no bytes even when it sends a content-type header. Migrate every wrapper caller explicitly so commands requiring JSON continue to work.

**Acceptance** — At the HTTP handler, send no body, whitespace, `{}`, malformed JSON, `null`, arrays, primitives and unexpected fields. Only the bodyless request changes read state. Rejected inputs trigger zero mutations. Verify session failures, duplicate requests and recovery from a later failed batch.

[read-route.server.ts](../../../src/infrastructure/appwrite/runtime/read-route.server.ts)

### 23. An interrupted backup leaves private binary files in an unfinished snapshot directory

**P3 · Fix** — Create an exclusive, uniquely named staging directory outside the repository, adjacent to the final destination on the same volume. Restrict access to the operator, including Windows ACL checks. Mark the run incomplete. Write, close, re-read and verify rows, files and manifest there before publishing by atomic rename to an unused destination.

**Appwrite and existing data** — On ordinary failure remove only the verified current run’s temporary tree. For process loss, use an ownership marker and lock to identify abandoned work. Refuse traversal, links, reparse points, active runs and existing completed snapshots. Surface cleanup failures privately. Restore accepts only a published, verified archive.

**Acceptance** — Inject failures on the first and last binary, out-of-space, checksum mismatch, concurrent exports, process termination and rename failure. An interrupted run never appears complete. Recovery removes only its own abandoned data. A previous valid snapshot remains readable and a fresh run passes issues 3 and 16–19.

[appwrite-backup.mts](../../../scripts/appwrite-backup.mts)

## Phase E · Membership and retention integrity

### 24. A former member can request to rejoin, but the leader cannot accept

**P2 · Fix** — **REQUIREMENT CHANGE approved on 12 December 2026.** A leader may accept a fresh request from a former member. Reactivate the same membership as an ordinary member with a new start date. Preserve prior accepted requests, departure audits and financial history. Clear the current departure field and increment the Appwrite version. Prior-period financial edits stay locked. The current membership controls access to retained household notifications.

**Appwrite and existing data** — In one guarded transaction recheck the pending request, leader, household, capacity and single active membership. Create a first membership or reactivate the matching former row in Appwrite and [IndexedDB](../../../src/infrastructure/indexeddb/atomic-household.ts). A returning member must have an exact zero balance and no pending settlement. The leader can decide an existing pending request using these same checks. No bulk conversion is needed.

**Acceptance** — Test both providers with a former leader, repeated departures, previously removed members, a full household, competing acceptances, another active household and retries. Verify one active membership, no restored leadership, intact historical balances and explicit handling of already-pending requests.

[command-household.server.ts](../../../src/infrastructure/appwrite/runtime/command-household.server.ts)

### 25. Household deletion checks only active members’ individual balances

**P2 · Fix** — Inside the financial guard, use `financialContext` and check every historical member against every entry in `sheet.balances`. Require exact individual zero, complete identity coverage and no pending settlement before staging any deletion. Treat missing or duplicate members, unknown carry owners and incomplete reads as failures. [Balance inputs](../../../src/infrastructure/appwrite/runtime/command-context.server.ts)

**Appwrite and existing data** — Keep the active list separate for membership updates and guard releases. Former members may now belong elsewhere. Only clear carry rows after the full financial gate passes. Reconcile any nonzero former position read-only with expenses, carry and confirmed payments. Escalate inconsistencies without automatic netting or edits.

**Acceptance** — Use former balances of +100 and −100 poisha with every active balance zero. The household, memberships, carry, requests and outcomes must survive a blocked deletion. Also test an exact-zero success, a pending settlement, a concurrent expense, a former member active elsewhere and maximum supported capacity.

[command-household.server.ts](../../../src/infrastructure/appwrite/runtime/command-household.server.ts)

### 26. An unrelated household’s membership row can block financial commands

**P2 · Fix** — Change `householdMemberships` to query `householdId` in TablesDB before mapping. Share the scoped query with `financialContext` where practical. Check each returned row belongs to the requested scope, retaining active and former members for history. Keep active-only checks for commands that require current participants.

**Appwrite and existing data** — Pass the same transaction ID through each page. Verify the household index with issue 14 and apply issue 12’s complete-read rule. Measure both request count and returned rows as unrelated household volume increases. This is an adapter change with existing V12 fields.

**Acceptance** — Use two households and a provider fixture enforcing query semantics. Malformed foreign data must never be fetched for the current household. Malformed matching data or a provider returning a wrong-scope row must stop the command. Recheck expense create/edit, comments and historical participants across page boundaries.

[command-context.server.ts](../../../src/infrastructure/appwrite/runtime/command-context.server.ts)

### 27. The worker’s claimed before-and-after balance comparison is circular

**P3 · Fix** — Compute an independent reference from the original raw expense and prior carry. For every member, expected change equals the amount paid minus the sum of that member’s shares, or zero for a deleted expense. Keep this calculation independent of the worker’s delta builder. Validate allocation totals and member identities before starting dependent cleanup, then recheck the source under the financial guard in the compaction transaction.

**Appwrite and existing data** — After staging carry writes and source deletion, read actual carry rows and the source back with the same transaction ID. Compare the union of prior, expected and actual member IDs, treating an omitted zero as zero. Require source absence and exact per-member equality before commit. Keep zero-sum checks, guard, transaction budget and retry safety. [Appwrite transactions](https://appwrite.io/docs/products/databases/tablesdb/transactions)

**Acceptance** — Inject a skipped write, swapped members that still sum to zero, a one-poisha error, stale source, duplicate run and interrupted batch. Roll back the carry and expense transaction on every mismatch. Earlier batches of dependent cleanup commit separately, so test interruption and resumption at each boundary, including receipt cleanup from issue 4. Compare the complete ledger with the independent domain balance engine before and after a successful worker run, including prior carry, deleted expenses, former members and confirmed payments.

[main.js](../../../functions/maintenance/src/main.js)

## Release order and rollback

Local work follows the numbered plan. Release related changes together where mixed versions could lose data. Each release group can proceed once its prerequisites pass and production work is authorized. Until the new tools pass restore verification, treat older snapshots as incomplete for V12. During any verified loss of receipt content, suspend the affected removal path until the durable handoff is available.

| Release group | Ready when | Rollback or stop condition |
| --- | --- | --- |
| Expense API · 1–2 | Real route tests, same-ID replay and historical timestamp reads pass. | If a save duplicates or committed replay fails, stop the rollout, preserve original command IDs and reconcile outcomes before resubmitting. Identify the last compatible Site in advance. |
| Recovery tools · 3, 14–19, 23 | V12 inventory, full drift report, fenced export and isolated restore match. Exercise 23 before exporting private data. | Discard certification on any mismatch. Quarantine an incomplete restore. Preserve the last verified snapshot and fix the tooling before retrying. |
| Receipt and quota · 4, 20 | Recovery rehearsal passes. A compatible worker understands pending markers, every writer participates in revision checks and mixed-version tests pass. | Hold affected mutations during cutover, drain old writers, enable the new worker and Site in compatible order, then resume. On failure pause the affected stage, preserve pending work and use a compatible forward repair. Reverting to delete-first code risks file loss. |
| Household, notification and report Site · 5–13, 22, 25–26 | Pair 5–6, 7–9 with 22, 10–11 and 12–13 with 25–26 in small releases. Verify old clients against the new API and normal app reads after each. | Roll back the affected compatible Site or suspend the affected action if an older build would reintroduce unsafe financial writes. Keep committed outcomes and audit trails. |
| Maintenance · 21, 27 | Dry-run counts, fault injection, cycle budgets and ledger parity pass separately. Include prior receipt fixes in the worker artifact. | Stop the affected cleanup on unexpected candidates, missing progress or a balance difference. Preserve evidence and compare with the last verified snapshot before any data correction. |
| Rejoining · 24 | Both adapters pass the approved policy, and 5–6, 8–9, 13 and 25–26 are verified. | Pause new reactivations on a mismatch. Preserve completed memberships and history for reconciliation. |

## Production verification and prevention

1. **Establish a fresh baseline.** Record the exact source tree, active and fallback Site and Function IDs, schema marker, resource settings, storage headroom, recent worker completion and aggregate ledger digest. Compare against current production. Use the [read-only reconciliation script](../../../scripts/appwrite-retention-reconcile.mts). Investigate changes between samples using committed activity and compare financial parity over a stable interval.
2. **Verify locally for every affected path.** Preserve a regression test for each finding. Run focused Vitest cases, then `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run build:appwrite` on the release candidate. Require a clean complete run, including the architecture test that previously timed out. Run both browser jobs in [CI](../../../.github/workflows/ci.yml) and real Next.js handlers against a controlled Appwrite fixture because authenticated browser mocks can bypass the schemas.
3. **Rehearse provider behavior.** Use synthetic data on a zero-additional-cost isolated target for writes, Storage, conflicts, restore and worker failure injection. Verify failed transactions leave no partial rows, retries produce one result, protected fields stay private, and every total remains exact integer poisha. Count staged operations at ten active members and ten pending requests. Keep each atomic operation within the Free limit of 100. Schema changes require separate readiness checks. [Transaction limits](https://appwrite.io/docs/products/databases/tablesdb/transactions)
4. **Protect existing data.** Prefer existing schema and guard fields. For any necessary new column or index, verify recovery first, confirm the deployed version, approve an additive migration, apply it once, re-plan to zero unexplained drift and deploy compatible readers before new writers. Keep the additive shape on rollback. For historical discrepancies, record a read-only inventory, affected counts and proposed per-record evidence, then verify any separately approved repair with before/after reconciliation and a safe rerun.
5. **Check the deployed candidate.** After each authorized activation, verify the served build, repeat the 14 page checks and 10 anonymous protected reads with 401 and `no-store`, smoke the affected signed-in screens and replay all currently retained Personal account-month reads. Recheck old command outcomes, visible notification counts, receipt availability, per-member balances, carry and settlement invariants. Verify writes against controlled fixtures. Keep production verification read-only unless a specific test write has approval.
6. **Confirm maintenance over time.** For a worker release, observe two consecutive scheduled completions, lease release, advancing or exhausted cursors, cleanup backlog, quota parity and financial digest. Obtain a permitted execution record or independently attributable completion evidence. A configured schedule alone cannot establish success. Simulate the next Dhaka month boundary in fixtures and verify the first live rollover when it occurs.

**Closure record for each issue** — Track issue number, owner, failing fixture, change or commit, passing tests, provider evidence, release ID, rollback target, date and unresolved exceptions in the active work record. Use separate states for planned, locally verified, provider verified, released and production verified. For tooling, attach the isolated rehearsal result and the first authorized operational check. Reopen a finding when its check fails. Close only the scope supported by evidence.
