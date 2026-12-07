# Personal expense tracker implementation plan

## P0 · Requirements and scope

The owner approved planning, local implementation, and a running local preview. This feature extends the shared tracker with an account-private monthly view. The released Single and Multiple Expense forms remain the source of household expenses. The local phase uses IndexedDB and development identities. A later Appwrite phase requires separate authorization.

| Decision | Local behavior |
| --- | --- |
| Entry point | `/personal` in the desktop header and sidebar between Settlements and Cards. Mobile keeps its five-button dock and lists Personal first in More, above Cards. |
| Month | Default to the browser's current calendar month, using the same date-only month model as existing reports. Offer previous and next month plus a return to the current month when viewing another month. |
| Salary | One optional BDT amount per account and month. Enter the amount manually. A zero salary is valid. A blank salary form clears that month's amount. Month navigation preserves prior months' entries. |
| Private expenses | Date, name, and positive BDT amount. Create, edit, move to another month by changing the date, or remove with confirmation. Removed entries are hidden from the view and totals. |
| Household entries | Show current-household expenses where the user has a saved allocation or paid the expense. Show the saved share, including an exact zero when applicable, and the gross amount paid on entries they paid. Link to the existing Expense Details page. |
| Summary | Sum household shares and private expenses by expense date. When salary is set, show salary minus those two sums as the amount left after spending. A negative result is displayed as such. Show the total paid upfront separately from spending. Settlement transfers are outside this calculation. |
| Household membership | Personal records belong to the account and remain available before joining, after leaving, and across household changes. Household entries are available only to active members of the current household. |
| Attachments | The private form contains only the expense fields. It has zero file, receipt, card, or attachment data and uses no Storage operations. |

Use recorded allocations for every household split. For example, an existing Multiple Expense with a ৳90 shared item split across three people and a ৳20 item assigned to the viewer gives the viewer a ৳50 share. If they paid, the separate amount paid is ৳110. A privately entered ৳10 adds only to Personal's total, which is then ৳60. The household expense's totals continue to come from its original parent row.

## P1 · Application logic and local persistence

1. Define a Personal application boundary for month reads, salary saves, and expense create, update, and removal. Validate the month, date, trimmed name, and plain BDT amount at that boundary. Store integer poisha and use the existing exact arithmetic and date helpers. Keep projections and validation independent of React, IndexedDB, and Appwrite.
2. Add two IndexedDB stores in version 8. Use account plus month for salaries, and account plus expense ID for private expenses. Index private expenses by account plus date. Add a household plus expense-date index to the existing Expenses store. Existing records populate the index during the additive upgrade and need no data rewrite or seeding.
3. Scope local operations to the active development identity in the same IndexedDB transaction. Determine active household membership from the current local membership record. The UI gets only a projection of the selected month's relevant household expenses. Keep Personal writes outside household transactions, receipts, notifications, and shared audits. Use revision checks on updates and removals to reject stale forms, and retain expense ownership and timestamps on soft removal.
4. Verify version-7 data preservation, exact arithmetic, owner isolation, stale-write handling, month changes, soft removal, and the absence of household writes before proceeding to local UI acceptance.

## P2 · Route and interaction

1. Expose Personal through the local runtime and navigation. Reuse the existing product layout, route loading and retry states, navigation surfaces, currency formatting, and form/dialog primitives. Render the summary and separate household and private expense lists. Keep the layout usable at 320 px.
2. Add inline validation and explicit submit feedback. Keep failed drafts available and disable duplicate submissions. Clear local page and form state on identity switch. Ignore obsolete month results after navigation. A successful mutation remains successful if the follow-up month read fails.
3. Verify desktop and phone navigation, empty states, salary and expense persistence across reload, account switching, and the recorded share from a Multiple Expense. Check that the Appwrite composition has no Personal link or active route during this phase. Run lint, type checking, the test suite, and a normal production build with the local feature included.
4. Leave the local preview running and record its URL and acceptance results. Use synthetic local fixtures for verification.

### Local acceptance

- [Personal local preview](http://127.0.0.1:3000/personal) responds with HTTP 200. The browser end-to-end flow made zero `/api/app/` requests. To relaunch the local runtime from PowerShell, set `$env:APP_COMPOSITION = 'local'` and run `npm run dev -- --hostname 127.0.0.1`.
- All 959 Vitest tests pass, including owner isolation, stale writes, exact totals, the Multiple Expense projection, and migration of a preserved V7 expense. ESLint, TypeScript, and the local-composition production build pass.
- All six Personal browser journeys passed in Chromium, Firefox, and WebKit. The wider shell and navigation run passed 34 of 41 cases on its first run. The seven failures replayed successfully after the expected navigation count and compact desktop alignment were corrected. The Personal page and forms were visually checked at desktop and phone sizes, including a 320 px form. The targeted axe scan found zero violations in the phone page content and Add expense dialog.
- A direct composition check verified that Appwrite mode returns the route's not-found response and omits the entry from both navigation lists. Appwrite integration is the proposed phase below.

## P3 · Date window, retention, and pagination revision

The household expense form already bounds new dates to the current Dhaka business date and the first day of the month two months earlier. The original Expenses list offers older months and All Months, and currently paginates at eight rows. Household expense records stay in the ledger because balances, confirmed settlements, and reports use them. The separate receipt retention policy removes old receipt files. The approved revision applies the new visibility, expiration, and ten-row rules to Personal.

1. **Shared calendar boundary.** Reuse the household entry-date rule for Personal. On December 5 in Dhaka, allow October 1 through December 5 inclusive and offer October, November, and December. Clamp month navigation at each end. Reject out-of-window date edits and adds at the application boundary, with matching date-field limits and errors. Reject direct month reads outside the window. Hide any previously saved future-dated entries until their date arrives. Recheck the window when the page returns to the foreground and periodically while open so an already open page advances without a reload.
2. **Owner-private retention.** On an in-window Personal read, soft-delete earlier private expense records for that account, recording the deletion instant and revision transactionally. Reuse the account/date index and record the completed account cutoff in the same transaction. Check the original expense date before accepting a stale edit or removal. Existing out-of-window rows can be excluded from reads immediately. The local cleanup runs when Personal is used or refreshed after the window changes. Keep prior salary records and all household records. In Personal, both lists and the summary reflect only the selected allowed month through today.
3. **Ten-row pages.** Sort before pagination by expense date descending, creation time descending, then stable ID. Give the personal and household lists independent ten-row pages and Previous/Next controls only when a second page exists. Reset the page on month changes, return a newly added private entry to the first page, and clamp the page when a removal empties the last page. Keep the summary based on every eligible row in the selected month.
4. **Local acceptance.** Verify the boundary at Dhaka month rollover, the first retained day and today, future dates in the current month and another month, a stale edit on expiry, and owner isolation during cleanup. Verify at least 11 rows, same-day ordering, full-month totals, page reset and clamping, and the continued presence of old household and salary records in storage. Run the local tests and browser acceptance and leave the preview running.

**P3 acceptance.** All 960 Vitest tests passed. The nine Personal Playwright cases passed across Chromium, Firefox, and WebKit, including pagination over 11 rows and a foreground refresh across the Dhaka month boundary. ESLint, TypeScript, and the local-composition production build passed. The [local preview](http://127.0.0.1:3000/personal) returned HTTP 200.

## P4 · Permanent local expense retention and carried balances

The owner confirmed that outstanding balances carry forward after expense details are deleted. Without a carry record, deleting an old ৳1,000 purchase split evenly would erase the unpaid ৳500 or reverse the balance if its ৳500 settlement was already confirmed.

1. Add one compact expense-contribution record per household using exact integer poisha, one running amount per member, and no old expense identifiers or line items. Continue applying the separate settlement ledger exactly once. Every balance read and every validated write must combine the carry record with retained expenses from the same IndexedDB snapshot. Monthly totals and expense displays use retained expense rows only.
2. Use the first day of the month two Dhaka calendar months before today as the inclusive retention boundary. At local startup and when the open app observes a new retention window, sweep older Household and Personal Expense rows. Carry the financial effect of non-deleted household expenses only. Delete older expense bodies, allocations, receipts and blobs, comments, historical expense card snapshots, and linked audit, notification, and command-result rows. Delete previously soft-expired Personal expenses too. Preserve independent salaries, memberships, cards, and settlements. Read and validate affected balance sheets before and after compaction and commit all carry and deletion writes together. An error leaves the rows and carry record intact for retry.
3. Apply the three-month range before filtering and pagination in the Household Expenses list. Share the ten-row setting with Personal. A historical direct expense link in local mode resolves as unavailable once its expense is purged. Recent reports exclude the compact carry record from spending. Pending and confirmed settlements retain their normal paths and the carry record stays out of household report expenses.
4. Prove repeatable expiry, a preserved unpaid balance and pending recommendation, a previously settled balance, monthly-report exclusion, orphan cleanup, cutoff-day preservation, and native browser ten-row pagination. Test locally with isolated synthetic fixtures.

**P4 acceptance.** All 962 Vitest tests passed. The local integration proved exact balance and settlement-page parity across repeated cleanup, confirming a new payment against the carried balance, removal of dependent records, and rollback on invalid ledger data. Ten targeted Playwright cases passed, and the focused pagination and deletion journey passed in Chromium, Firefox, and WebKit with native IndexedDB assertions. ESLint, TypeScript, and the local build passed. Both preview routes returned HTTP 200.

The deployed Appwrite project needs an additive carry schema and a staged, verified provider compaction workflow before permanent deletion can be enabled there. Backups are independent copies and need a separate retention decision before rollout.

## P5 · Appwrite provider and production rollout

The owner explicitly authorized production rollout of the approved Personal feature,
ten-row Household pagination, three-calendar-month Household and Personal window,
permanent deletion of older expense details, and carried unpaid Household balances.
The owner chose to expire existing external backup snapshots that predate the same
cutoff. Keep the feature receipt-free and within the Free plan.

### P5.0 · Readiness and production baseline — complete

- Re-run the approved local suite and production build before changing the provider.
- Read the live schema plan, maintenance Function inventory, and safe quota context.
  Do not use production financial rows for test fixtures. Do not widen the existing
  operator key if metadata reads are denied.
- Confirm the provider stays on one existing database, one existing receipt bucket,
  and at most two Functions. Add tables to the current database.
- Record the expected monthly usage for ten users, then compare it with Appwrite's
  project usage before activation. Appwrite counts returned rows as reads.

**Readiness result, 2026-12-06.** The current local implementation passes 975 tests
across 121 files, TypeScript, ESLint, the Appwrite-composition production build, and a read-only
`appwrite:plan`. Production is Schema V10 with 16 complete tables, zero drift, and one
enabled `maintenance` Function. Its schedule is empty. Its credential cannot read
Site metadata; no scope was widened. No production provider state has been changed.

The Appwrite Free plan currently includes 500,000 row reads and 250,000 row writes
per month, 5 GB monthly API bandwidth, 2 GB storage, 750,000 Function executions, 100
GB-hours, one database, one bucket, two Functions, and no automatic database backups.
Transactions are limited to 100 staged operations and bulk operations to 100 rows per
request. Free Functions support intervals of at least 60 minutes; cron schedules
require paid plans since 2026-10-19. See [current plan quotas](https://appwrite.io/pricing),
[transaction limits](https://appwrite.io/docs/products/databases/tablesdb/transactions),
[bulk-operation limits](https://appwrite.io/docs/products/databases/tablesdb/bulk-operations),
and [Free interval rules](https://appwrite.io/changelog/entry/2026-10-15-1).

Ten people opening Personal twice a day for 30 days means about 600 visits. At 150
household rows, 150 private rows, and one salary row per visit, the rough Personal
read estimate is 180,600 row reads per month, before session, membership, other
product traffic, and retries. Five private expenses per user per day add about 1,500
new rows monthly. This fits the Free quotas at the modeled use level. The existing key
cannot read actual project usage; on 2026-12-06 the owner instructed proceeding with
the estimate while staying on Free. Actual headroom is unverified, and reaching a Free
resource limit can freeze the project until the next period.

### P5.1 · Provider implementation — implemented locally; production schema unapplied

1. Locally added additive Schema V11 definitions, trusted Personal routes, server-derived
   owner scoping, and a TablesDB CRUD adapter. The live read-only plan reports no V10
   drift and exactly three new tables plus schema metadata. Preserve exact poisha,
   revisions, no receipts, and private responses.
2. **Implemented locally:** persist command IDs and intent digests for Personal
   salary/create/edit/remove writes in `command_outcomes`. The mutation and outcome are
   staged in the same transaction; deterministic create IDs and outcome checks make
   retries replay-safe and changed intent fails closed.
3. **Implemented locally:** Appwrite balance reads and financial commands include
   carried rows in exact calculations. Household deletion removes carry rows after its
   zero-balance gate. Carry remains outside expense reports and Personal totals;
   Settlement rows are untouched.
4. **Implemented locally:** Personal cleanup rereads owner and date inside the delete
   transaction, preventing a concurrent edit from being purged using a stale page.
   Existing trusted route validation keeps the owner and Dhaka window server-derived.
5. **Locally verified:** focused provider tests cover outcome replay and digest
   mismatch, no-op salary replay, a cleanup race, exact carried-balance financial
   behavior, and private Personal flows. The full local suite, typecheck, lint, and
   Appwrite-composition build pass. Production account isolation and response behavior
   still require live acceptance after the schema is applied.

### P5.2 · Household compaction and scheduled retention — implemented locally; not deployed

The existing `maintenance` Function is extended locally and configured for the
Free-compatible 60-minute interval through `node-appwrite` 32.6.0. It uses bounded
transactions and pages eligible expenses, computes carried household contributions
in exact poisha, and removes expired Household and Personal expense rows plus linked
comments, receipt metadata/files, card snapshots, audit events, notifications, and
command outcomes. It preserves memberships, cards, salaries, and settlement rows. A
durable cursor and overlap lease make repeated runs safe, and an authenticated request
path can start bounded cleanup for a newly expired window. Storage failure/retry and
transaction limits have local test coverage. The Function and schema remain
undeployed.

### P5.3 · Local candidate verification — complete; production migration checks pending

The read-only production plan reports Schema V10 with no drift and only the approved
additive V11 tables/indexes plus metadata advancement. Synthetic worker tests cover
active/deleted expenses, carried balances, dependent cleanup, retry after Storage
failure, and bounded transactions. The full suite passes 975 tests across 121 files;
typecheck, lint, and the Appwrite-composition production build pass. The complete
CI-aligned critical browser set passed 197/197 across Chromium, Firefox, and WebKit at
two workers with no retries. `npm audit --audit-level=high` reports zero
vulnerabilities. The current operator key cannot read actual project usage (`401
general_unauthorized_scope`), so production quota headroom remains unverified; the
owner explicitly instructed proceeding with the Free-plan estimate. No schema or
production mutation has been applied.
The local preview is running and `/personal` returns HTTP 200.

On 2026-12-06 the owner explicitly instructed us to proceed with production deployment
despite the unavailable usage metric. Proceed using the published Free limits and the
ten-user estimate; keep the project on Free and do not enable paid upgrades. Treat the
usage gate as waived, not passed. Appwrite documents that a Free project freezes if a
resource limit is reached. Complete hosted CI, review rollback notes, and remaining
production acceptance before applying additive Schema V11.

### P5.4 · Production release and live acceptance — deployed; bounded acceptance remains

1. **Complete:** the owner deleted the old external snapshots. Read-only inspection
   confirms `C:\Users\raiya\hft-backups` is empty.
2. **Complete:** PR #6 merged as `1b25b25658a30cda7970b9e90ee71bba146afcd4`; its tree
   matches the tested candidate. Main CI run #47565428098 passed all three jobs. Active
   Site deployment `6b146f7b1067e7f4bc72` returns HTTP 200 for `/personal`; anonymous
   Personal API access returns HTTP 401.
3. **Complete:** Schema V11 applied; the read-only plan reports metadata version 11,
   all expected tables, no drift, and no errors. Function deployment
   `6b1478e4906e091e1bba` is active with the Free-compatible 60-minute interval and
   approved TablesDB/Storage scopes. Two direct Function-execution requests were
   rejected because existing API keys lack execution scopes. The schedule has not yet
   completed a verifiable first pass; shortly after activation, the aggregate expense
   cutoff marker was absent. Do not widen existing key scopes to finish this check.
4. **Partial:** anonymous route privacy checks pass. Authenticated cross-account and
   full Personal/household acceptance is not performed. The provisioning preflight
   found six existing identities against a four-account test cap, with only three
   allowlisted; no synthetic identity or real account was altered. Appwrite Site
   metadata, execution history, and actual usage are unreadable with existing keys.
5. **Pending first scheduled cleanup and live financial acceptance:** use aggregate
   cutoff/cursor checks to confirm the three-month window and completed Household and
   Personal cleanup, then reconcile carry balances and exercise live authenticated
   flows using approved test access. Do not expose expense or salary contents in logs.
   The old backup snapshots were deleted by the owner. Keep Appwrite Free; usage
   headroom remains unverified under the owner’s waiver.

**Current status, 2026-12-06.** The production code and additive Schema V11 are live,
and the 60-minute Maintenance interval is configured. The first complete cleanup
execution and cross-account financial acceptance remain unverified for the access
reasons above. The project remains on Free with no paid upgrade; reaching a Free
resource limit can freeze the project until the next billing period. Keep the remaining
acceptance gates open and record the first retention cutoff/cursor result when available.
