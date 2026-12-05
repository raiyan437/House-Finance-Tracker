# Mobile/glass/loading UI production release — 2026-10-14

## Authorization and scope

The owner explicitly instructs “deploy to production” after readiness and the successful preview review. D3–D4 releases only the accepted mobile layouts, navigation glass/motion, animated idle/page loading and phone Expense date placement. Original colors remain; Credits stays removed. Financial/API/provider logic, integer poisha arithmetic, dependencies, schema, permissions, user records/files and maintenance configuration are unchanged.

## Immutable candidate and activation

- Candidate: `8c66ac28bb643f02118634832ceb3be80debb2b9`, based on `0ae12b1b719d7ec8639ee668f0f1f1a93ea4bec3`.
- [PR #3](https://github.com/raiyan437/House-Finance-Tracker/pull/3) is made ready and merged through the normal repository process as `36ad2eff74dbfa5be43a13822bcd0341cb2ecd3f`.
- Prospective and actual merge trees both equal tested tree `a0900335e5347b427d6e7083b8394287db66d1da`. No application change is introduced during deployment.
- Appwrite reports build success for the exact merge. Six anonymous probe paths at [the production origin](https://house-finance-tracker.appwrite.network) identify served deployment **`6acfb7f47d0ef44a34f5`** through `x-appwrite-deployment-id`.
- The merge is independently confirmed at `2026-10-14T17:12:34Z` (23:12 Dhaka); the live deployment observation starts at `2026-10-14T17:22:09Z` (23:22 Dhaka).
- [Merged-main CI 38604657281](https://github.com/raiyan437/House-Finance-Tracker/actions/runs/38604657281) passes all jobs: 925 unit/integration/architecture tests, 185 critical journeys with `--retries=0`, 48 intercepted session cases, lint, types, build and zero-vulnerability audit. Exact-head pre-merge checks and preview evidence remain on the PR/readiness record.

## Live acceptance

Public Login, Signup and expiry-notice pages respond successfully; the browser confirms legacy Register redirects to Signup. Anonymous bootstrap remains 401/no-store, no session cookie is issued, and anonymous protected navigation reaches Login. Public styles contain the accepted glass and phone-date rules and no rejected color stylesheet; favicon hash matches the repository asset.

Final live session/anonymous acceptance passes **57/57 without retries** across Chromium, Firefox and WebKit: 48 session cases and nine anonymous checks. It verifies animated resume loading, exact mounted drafts, delayed navigation, write blocking, retry/expiry/403 distinctions, uncertain command IDs, save/refresh behavior, responsiveness and accessibility. All fixture API calls are fulfilled or aborted before reaching production. Real anonymous probes use GET-only access; no financial/Profile/Auth write is submitted.

Additional live UI/touch acceptance passes all **13 distinct cases** across Chromium/Firefox/WebKit plus Android Chrome and iPhone WebKit touch profiles. The final result combines 12 passing complete-run cases with a four-case scoped replay (three Chromium capture/UI cases and the Firefox date-visibility case); all replays pass without automatic retries. Together with the session/anonymous suite, **70 distinct live cases pass**. It verifies the bounded desktop glass capsule, stationary hover targets, persistent lens/Back, phone date rows at 320/390/430/768px, native dock motion/no hover, dirty forms through More/resize/reduced motion, Cards/Household/Report access and standalone Credits 404. Its GET-only fixture router aborts unmatched endpoints and rejects every non-GET method. Synthetic responses are pure projections; no local database is opened or seeded against the live site.

## Preserved evidence and harness corrections

Original interrupted runs and traces remain outside Git. The extra UI harness initially assumed a Dashboard URL month parameter, the first Expense row's name, unbadged Household text, a Report item in More, and viewport geometry before hover-induced scrolling. It now uses the real month control, named Expense row, badge-aware link, supported Report route and a visible/stationary viewport before measuring hit areas. Missing receipt-quota data is added to the synthetic response map. No application navigation or assertion meaning changes to accommodate those mistakes.

The original live idle-loader fixture held every bootstrap after the first; a native startup focus recheck could therefore block the form before the draft was filled. Its external acceptance copy arms the held response only after the draft exists and requires exactly one request during that held resume phase, retaining all loader, mounted-node, coalescing, write-safety and accessibility assertions. Its live total budget allows network/page capture overhead; individual assertion limits remain 15 seconds. The production application and repository test source are unchanged. A targeted replay retained one total-startup-count mismatch; the corrected complete 57-case invocation passes without retries.

The complete UI run then passes 12 cases and retains one Firefox null-rectangle failure while a session check hides the route. Date/comment geometry now waits for visible fields, preserving the required row-order assertion. Its scoped replay passes. The final Chromium captures explicitly wait for both chart SVGs and decoded public category icons; earlier cold-loading captures are not used as settled appearance evidence. The settled desktop/phone screenshots are visually reviewed and show the original palette, loaded charts/icons, bounded glass and requested date placement.

## Preservation and rollback references

GET-only before/after inventories match exactly across all **16 production table digests**, **12 stored-file metadata records** and maintenance enabled/schedule/deployment/execute settings. No schema, permission, provider configuration, account, stored-file or user financial mutation is made. Auth-account/Site API reads still return 401; credential scope is not widened.

The owner-confirmed older Ready reference `6ace4d2ce216ab03e861` is retained. A public probe while the main build is pending identifies the prior served deployment as **`6acfade77b701cad5e6a`**, matching the earlier Ready preview integration record. Pre-merge public markup already links the accepted UI styles. This identifies the served artifact, not the actor or configuration that activated it. The release does not infer a production-branch policy or change hosting settings from that observation. Prefer the directly observed prior served Ready deployment for a UI rollback that preserves the accepted appearance; source base `0ae12b1` remains available but predates the mobile changes.

For an incident, use the existing Site rollback control to reactivate the recorded prior Ready deployment and verify live read/fixture health, then reconcile Git with a narrowly reviewed revert/hotfix. Never reset users, records, files, permissions, schema or maintenance as a UI rollback. No deployment is deleted.

## Closeout and limits

Physical-phone hardware FPS and exact native optical refraction are not claimed. Site/Auth metadata remain inaccessible through the scoped key; active deployment identity is observed directly in public headers. The owner approves the authenticated preview; automated preview authentication is not claimed.

Detailed logs, fixture sources/responses, traces, public asset hashes, merge/activation proof, screenshots and preservation digests remain outside Git at `C:/Users/raiya/.codex/visualizations/2026/10/13/01a13607-5fba-7aa3-850c-43766afdcee2/production-release-2026-10-14/`. Closeout documents are local bookkeeping rather than an additional production-triggering push; the tested merge stays the served revision.

D3–D4 is complete. Final public health returns HTTP 200 and the same active deployment ID; the normal local preview remains restored. No recurring monitor, further phase, provider/data operation or bookkeeping deployment is started.
