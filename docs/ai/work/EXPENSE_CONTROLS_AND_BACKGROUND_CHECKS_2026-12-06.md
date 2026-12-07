# Expense controls and background session checks

The owner requests local fixes for leader-only Household expense deletion, Card selection on Personal expenses, and pages appearing to reload while idle. Work starts from the verified retention repair. Release requires separate approval.

## U1 — Household expense deletion

1. Reuse Delete Expense and its confirmation on Expense Details. The current active Leader alone can delete an eligible Single or Multiple Expense. A creator who is a member can still edit.
2. Enforce the rule in the shared permission projection, command service, and both IndexedDB and Appwrite transactions. Use current membership and role. Preserve the financial guard for leadership transfers and settlement races.
3. Keep deletion semantics and financial locks. Deletion removes the expense and its shares from live lists, reports, Personal and balances. The existing audit and scheduled purge apply. Confirmed-settlement, former-member and legacy-data locks still apply to the Leader.
4. Check allowed deletion, denied creator deletion, stale roles and locked history locally and against the Appwrite adapter.

The local browser journey exposed a pre-existing command mismatch for a Leader deleting another member's card-paid Expense. The delete service now uses the same opaque Card marker as the edit service and both persistence transactions. The owner's Card details remain private.

## U2 — Cards on Personal expenses

1. Add an optional selector to Personal Add and Edit using the signed-in owner's Card list. Show the saved Card name and type on the row. Support older expenses with no recorded Card, preserving a historical Card, selecting a different active owned Card, and explicitly clearing it.
2. Validate the selection inside the trusted persistence transaction. Store a private snapshot with the expense so renaming or archiving a Card preserves saved labels. Include selection in the command intent and strip transport fields before strict form validation.
3. Count Personal snapshots in Card removal preview and the authoritative archive/delete decision. Serialize new references with Card edit/removal. Add optional fields and an owner/Card index to the existing private Personal table in the local Schema V12 definition. Existing rows need no backfill. The existing expense purge removes each snapshot with its row. No attachments, extra table, or scheduled job.
4. Check legacy records, exact totals, replay, account switching, and foreign, archived and renamed Card cases. Recheck pagination and retention.

## U3 — Keep the open page visible

1. Keep the page visible during session checks after initial load. Keep the write gate, expiry and retry behavior. Reuse ready state for identical background responses, and keep post-mutation reads fresh.
2. Detect Dhaka date changes locally on the existing timer and check the authoritative date only when needed. Keep focus, restored-page, online and permission recovery checks. Verify the idle page and draft stay visible, the date advances, and confirmed expiry still clears protected content.
3. Run focused provider and browser journeys plus static and build checks.

## Local verification

- Personal Card follow-up. The browser reproduced the 36-character validation error with a Card created through My Cards. The shared form now validates opaque Card IDs and Appwrite still rejects identifiers outside its supported row-ID format. The regression covers create, reload, edit and account switching with the actual locally generated Card ID.
- All 986 tests across 121 files passed, along with the Appwrite package build, TypeScript, ESLint and whitespace checks. The Appwrite command fixture checks verified leadership transfer, the new Leader's deletion of a card-paid expense, preservation of the original owner's Card snapshot, and Personal create/edit/replay with owner-scoped Cards.
- The Appwrite browser build passed 57 checks across Chromium, Firefox and WebKit with intercepted API responses. The first run identified two fixture assertions to correct before the clean replay. Personal passed all nine local browser cases across the same engines. The first local Chromium run timed out while loading the cold development server. Warmed browser runs exposed the card-paid delete bug and confirmed the fix, including rejection of a deletion after settlement confirmation.
- The local preview serves [Personal](http://127.0.0.1:3100/personal) and Household Expenses. Live Appwrite schema application and signed-in acceptance remain part of an authorized release.

## Combined release checklist

Personal Card selection writes the expense, its command outcome and at most one Card guard operation. Appwrite Free permits 100 operations per transaction. [Appwrite transaction limits](https://appwrite.io/docs/products/databases/tablesdb/transactions#limits)

1. Wait for the owner's deployment instruction. Use the [retention repair checklist](APPWRITE_FREE_RETENTION_REPAIR_2026-12-06.md#r3--release-checklist-awaiting-the-owners-deployment-instruction) for the Free storage gate of 500 MB, exact-source hosted CI, one inactive Site and one inactive maintenance build, promotion order, and exact balance reconciliation. Include `40d3524`'s separation of command metadata in the candidate and require the actual Personal Add and Edit route regressions to pass in exact-source CI.
2. Update the retention-only schema step for this combined release. With `npm run appwrite:plan`, expect metadata at V11 and just `personal_expenses.cardId`, `personal_expenses.cardSnapshotJson`, and `by_owner_card` pending, with zero drift and errors. Once CI and inactive builds pass, apply the additive migration using `npm run appwrite:apply -- --yes`. Rerun the planner and require V12, available columns and index, no further operations, and identical business-row counts and balance digest before activation. No backfill or storage settings change is needed.
3. After Site promotion, inspect the Leader and member views and the Personal form. Check the existing three-month window and pagination. Verify write cases on fixtures unless production write acceptance is separately approved. Then activate the maintenance repair and reconcile balances as in the retention checklist.
4. Keep schema additions in place during rollback. A pre-release Site will lack both Personal Card tracking and the new delete restriction. After expense compaction writes carry, any Site fallback must also support that carried balance state.
