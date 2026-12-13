# AI Lessons

## 2026-12-13 — Retrying commands and checking recovery

- A successful household transition can invalidate the next request's preconditions. Look up the committed result for the same actor, command and intent before consulting mutable state. Validate stored timestamps through the same provider conversion during normal reads and conflict recovery.
- Check recovery inventory independently of the archive's manifest. Compare actual destination rows, file hashes and per-member balances. A released Appwrite maintenance lease can have an empty owner string and a zero counter. An empty owner by itself cannot prove the worker has stopped.

## 2026-12-08 — Optional Card columns in Appwrite Personal reads

- A cardless row can come back from Appwrite with an empty Card ID and a null snapshot. Normalize that pair to absence while keeping incomplete Card references invalid. Provider and browser fixtures should put both cardless and Card-linked rows in the same month and exercise editing with No card selected.

## 2026-12-08 — Appwrite datetime reads and Personal acceptance

- Exercise Personal readback with a persisted private expense whose Appwrite datetime includes a timezone offset. An empty month, a successful Add command, or an in-memory round trip with writer-format timestamps can all miss the deployed read failure. Normalize the datetime at the provider boundary before passing it into the domain.

## 2026-12-06 — Read-path optimization and release checks

- Build static row validators once per module. Keep the same rules and typed error boundary, and use synthetic adapter parity to measure mapping separately from provider network latency.
- An IndexedDB helper that receives a store from a transaction must accommodate the caller's full store tuple. A passing runtime test does not substitute for the independent TypeScript gate used by the Appwrite package build.
- Keep the synthetic financial ledger and its visible retention window explicit in benchmark fixtures. Pass the same clock to the application and the provider adapter, and assert row counts separately for financial and visible reads.
- Choose browser suites by composition. Preserve a first-failure trace even on zero-retry runs and keep the hosted authenticated smoke suite opt-in.
- Budget native browser startup and seeded IndexedDB fixture setup separately from the test body. An overflow check should reject positive overflow, and a geometry assertion should allow for an engine's fractional-pixel rounding.

## 2026-12-06 — Background checks and private Personal Cards

- A background session check can blank the visible route without a browser navigation. Keep data and focus mounted, retain the command gate, and reuse the ready state when a successful check returns the same bootstrap data.
- Before using a transaction read to authorize an action or decide whether a Card is referenced, stage the coordination guard shared by competing writes. Strip transport metadata before passing validated intent to strict application schemas, and construct request targets from explicit ID and revision fields.
- Keep provider row-ID constraints at the provider boundary. A short seeded identifier can mask a form-validation defect, so exercise references to records created through the normal runtime in browser tests.

## 2026-12-06 — Expense cleanup on Appwrite

- A destructive scan cannot resume from a row it just deleted. Use an ordered ID value or re-read the first matching page. Keep test doubles strict about missing Appwrite cursor rows and check for remaining eligible rows before recording completion.
- Keep the visible expense window separate from the financial ledger. Include unpurged contributions until they move to carry in the same commit. Enclose the expense and carry queries with the household financial guard revision, and stage that guard before reading for decisions that write.
- Measure the organization storage allowance before creating a deployment. A monthly reset does not remove stored build files. When the Free builder repeats a typecheck that already passed in CI, use the explicit packaging command only after CI passes on the source being deployed.

## 2026-12-05 — Signup profile initialization

- Save the validated signup name in the account creation operation. The first verified login, restore, or product request can then initialize a missing Profile after any earlier session or email delivery failure. Scope the seed to new app registrations and keep the existing Profile authoritative once it exists.

## 2026-12-05 — Local Manual Expense sources

- Two item lists can produce identical Expense totals and shares while describing different financial history. Include the validated item source in the financial fingerprint, duplicate-command intent, and backdate confirmation. Derive and validate the parent allocation with the same pure function used by the preview.
- An optional local field still needs an explicit rejection at any provider write boundary that cannot round-trip it. A capability-hidden mode alone cannot protect the source.
- When a provider column has a finite text capacity, guard the serialized source at the provider write boundary and fail closed on reads; keep that storage limit out of domain allocation rules. During preservation checks, use only existing read scopes and record a missing scope precisely instead of widening credentials.

## 2026-11-17 — Public account signup

- Appwrite's keyless Account API creates the identity. Its server-key Account API issues the session secret required by the HttpOnly Site cookie. Read and mutate account state through the session client. Use the same verification decision in login, session restoration, password change, and product actor resolution.
- For auth forms rendered before hydration, an explicit HTML POST method keeps password fields out of the URL even if the form submits before React handles it. Registration should read the values already in the inputs when they attach, so empty React Hook Form defaults cannot overwrite an early entry.
- A project-wide account cap can implicitly bound writes in a household transaction. Recalculate the deletion envelope when removing the account cap, including the request updates, guard releases, audit rows, and command outcome.
- For per-household admission limits, stage a shared household guard before reading the count. Submission, acceptance, and deletion must all participate so overlapping transactions cannot each rely on the same available slot or leave a pending request on a deleted household.

## 2026-10-14 — Observe deployment identity and distinguish live harness preconditions

- Public `x-appwrite-deployment-id` headers can identify the served deployment when scoped Site API reads are unavailable. Capture that value immediately before/through activation rather than assuming an older Console ID is still current. Already-present UI assets establish appearance, not who activated it; pair the new live ID with exact-merge build success and the verified tree.
- Arm an intentionally held resume response after startup and draft creation. Native startup focus may legitimately request another bootstrap; assert one request during the held/coalesced resume phase instead of assuming a universal total count of two. Retain all mounted-node, write-safety, loader and accessibility checks.
- Inspect the actual frozen navigation and state before writing a live harness. Dashboard month selection uses its control, More has its authored destinations/accessible badge labels, and row order should not be assumed from seed order. Bring hover targets into a stable viewport before comparing rectangles; a screenshot/hover scroll is not hit-area deformation. Keep original failed traces and do not change product behavior to satisfy a mistaken test.

## 2026-10-14 — Count motion only after visible travel requires it

- A URL and selected link can commit before the first native animation frame. An immediate return to the prior tab can correctly need no new animation when the lens has not visibly departed. For a Back-interruption test that requires another transition, establish visible displacement first and retain the transition count, persistent instance and settled alignment checks. Keep deterministic interruption/ink-continuity tests as separate coverage; do not alter application motion based only on an aggregate recorder count.

## 2026-10-14 — Release gates must select the new tests and respect automatic activation

- A green Playwright job can include flaky tests that passed only on retry. Inspect the completed job summary before declaring readiness; for strict critical acceptance, set the workflow command to `--retries=0`. Give multi-step fixture journeys a proportional total budget while keeping individual readiness, layout and privacy assertion limits intact.
- Adding browser specs to Playwright configuration does not make a CI command with an explicit older spec list run them. Verify both workflow file selection and per-project tags/grep; the new mobile/glass suites and untagged phone-date cases need explicit release coverage.
- A push/merge to an Appwrite Site's configured production branch can automatically build and activate. Verify the prospective merge tree and exact-head hosted/preview gates before that trigger. Record the actual current Ready deployment for rollback rather than carrying forward an older release's pre-redesign reference.

## 2026-10-14 — Resume loaders must preserve mounted forms and usable navigation

- Change the checking presentation rather than resetting the ready runtime or replacing page children. Hide/inert the existing surface, show the shared loader alongside it and leave navigation outside. Verify the actual draft DOM node and value after a held response, as well as write blocking, retry and expiry behavior.
- Use the shared loading marker for destination data waits so the existing page entry effect waits for real content. Test interruption by selecting another destination before the first data read finishes; avoid fake navigation delays.
- Flex-wrap alone does not guarantee mobile metadata ordering. A phone-scoped full-width date row fixes the reported position without changing desktop markup or financial data. Assert date/comment rectangles at multiple phone widths and retain wider-layout evidence.

## 2026-10-14 — Preserve an exact pre-phase source for visual rollback

- The owner rejected the C1–C3 color appearance despite passing geometry, accessibility and functional checks. Those checks establish technical preservation, not visual acceptance. Retain an exact pre-phase snapshot and a narrow change manifest so a requested rollback restores only that phase while preserving earlier accepted mobile and glass work.

## 2026-10-14 — Color-only implementation needs geometry and motion protection

- Apply approved color roles through isolated CSS and paint-only annotations. Background/radius/shadow heading bands can avoid changing padding, borders, font metrics and control rectangles. Verify actual geometry and preserve source hashes for protected motion rather than assuming color work cannot affect interaction.
- Primary indigo can be suitable for icons/charts yet fail small-text contrast on a pastel fill. Use a verified darker text shade; preserve dark warning text and explicit financial labels instead of deriving semantics from decorative tints.
- Retain failed browser runs and scope replays. A development identity switch can asynchronously redirect a non-member to Household; wait for that completion before the next test navigation. Do not modify application behavior or weaken privacy assertions to accommodate the harness race. A non-reproducing copied-node assertion is an unresolved transient, not evidence that its cause was fixed.

## 2026-10-14 — Color concepts need roles and route-state review

- Extend an accepted visual identity with repeated accent roles across actual desktop/mobile references, rather than generating an unrelated palette per page. Preserve black actions and semantic financial labels; use explicit palette values outside bitmap swatches as the authoritative proposal.
- A generated Dashboard style reference can leak its active dock selection into other pages. Audit the actual route rules, repair copied states and keep chart category colors consistent across Dashboard/Report. Retain superseded images and correction prompts. Generated participant packing, badge omissions, glyphs and disabled-action styling are illustration limits, not implicit approval to change functionality or layout.

## 2026-10-14 — Native animation still needs compositor-friendly geometry

- Web Animations API width/height keyframes still incur layout and repaint. Fix layout bounds, animate translate/scale, and invert both scale and translation on the clipped foreground to retain stationary glyph centers. Keep blur on the stationary glass surface rather than adding a second filter to the moving selection.
- Reuse unchanged navigation ink across routes/finish callbacks, invalidate it for badges/fonts/geometry, and read original layout before writing selection geometry. Limit layer hints to the moving selection and foreground rather than promoting every page/control.
- Profile optimized builds and distinguish native effect replay, real route interactions and physical hardware. RequestAnimationFrame callback intervals can worsen while motion is successfully composited; keep that result visible instead of treating callback counts as compositor FPS. Retain traces, successful compositing signals, layout/paint counters and real touch/interruption checks.

## 2026-10-14 — Coordinated glass implementation and deterministic inspection

- A single selection must own the fill and clipped foreground together. Countertranslate copied navigation ink against the moving selection to preserve glyph centers; copy only authored text/glyph/badge wrappers, remove IDs and retain original controls, focus and form trees. The G5 implementation supersedes G1's readable destination pill beneath a separate moving lens.
- Keep enough dark tint during travel to preserve white-ink contrast. Verify expanded and compressed native frames as well as settled screenshots; normal playback recordings and deliberately paused inspection samples serve different purposes.
- Browser protocol latency can finish an animation before a later pause request, especially in WebKit. Test-only instrumentation can pause native effects as they are created, without an application hook. Wait for known fixture badges and fonts before asserting exact hit areas; media changes need polling for complete effect cancellation.
- Concurrent Next development/build type generation on Windows can leave duplicate trailing declarations in ignored development types. Stop only the owned server, preserve the bounded generated cache outside the checkout, run the build/static checks and then restore the preview. Do not alter application or TypeScript configuration to accommodate corrupt generated files.

## 2026-10-14 — Match reference motion as one selection

- A moving light overlay over an immediately switched black pill looks different from Safari's single selection expanding into glass, traveling, compressing and spring-settling. Inspect material, geometry, icon deformation and foreground handoff together; changing easing alone does not address separate visual selections.
- A recorded screen without touch traces does not establish tap/hold/drag intent. Keep measured visual intervals separate from guessed touch latency or native spring constants. Variable-rate video sampling can repeat frames; label sample cadence rather than claiming native constant frame rate.
- A three-engine primitive proof establishes expansion, compression, interruption and fixed-control feasibility; it does not establish integrated visual equivalence, native refraction or physical-device GPU performance. Preserve that distinction in approval/design records.

## 2026-10-14 — Glass navigation and authoritative motion

- Keep one decorative lens mounted in each navigation surface, and derive its target from the actual selected route. Retarget from the current visible rectangle during interrupted motion. Move only visuals; stable controls preserve click/focus, immediate commands and mounted financial drafts. Keep readable selected pills underneath a traveling light lens.
- ResizeObserver's initial callback can cancel a new route animation. Observe geometry without interrupting an active transition, reconcile on completion, and snap on actual viewport/reduced-motion changes. Hide selection when the route has no matching destination.
- URL changes can precede React's selected-tab commit; browser tests should wait for actual `aria-current` before asserting a separate transition. Wait for badges/fonts before hover hit-area comparisons, particularly in WebKit touch profiles resized to desktop widths.
- Backdrop blur can change Chromium text antialiasing outside its own element. Preserve raw comparisons and use a separately recorded, test-only no-backdrop control to distinguish renderer effects from content changes. Never claim exact desktop pixels when only geometry/source or controlled comparisons match.
- Identity-switch fixtures depend on development-only controls; optimized builds intentionally omit them. Keep identity/authority regression coverage in the local development composition and separately verify optimized persistence/session paths without exposing those controls in production.

## 2026-10-14 — Phone implementation and desktop preservation

- Scope phone overrides in a separate stylesheet below the existing 640px breakpoint and compare decoded screenshot pixels against a fresh desktop baseline. Extracted JSX must preserve the original text-node composition: splitting `August 2026` into adjacent nodes changed one glyph's rasterization despite identical copy and geometry; restoring the original single-string label restored exact pixels.
- A full-height phone sheet must clear both `transform` and Tailwind's individual `translate` variables inherited from a centered dialog. Visibility alone did not detect an off-screen Card sheet; assert its actual rectangle and reachable actions.
- Keep financial form trees mounted across viewport changes. Presentation-only filter sheets may own local open state, while their controlled query stays above the responsive branch. Verify draft identity, percentage values, reset defaults and financial-history locks through actual interactions.
- Pair Radix modal menu semantics with native inert on the background shell where needed, restore its prior state on close/unmount, and keep the portal outside that shell. Check opened states, keyboard dismissal and restored trigger focus without unmounting the draft.
- Sparse phone chart labels must not remove any calendar-day data or bars. Normalize tick/bar geometry by numeric day distance, rather than assuming adjacent visible labels represent adjacent days. Wrapped metadata should preserve status/comments-before-date ordering by visual rows, not require one horizontal line.


## 2026-10-14 — Mobile identity must use actual web references

- Broad style labels and hex colors alone did not keep generated concepts aligned with the accepted web UI. Supply actual application screenshots and explicitly preserve its grouped/inset surfaces, black pill actions, avatar/icon treatment and chart palette; change mobile composition rather than proposing a separate brand.
- Record an owner's matching correction as a design constraint, not implementation authorization. Version replacements, mark rejected proposals superseded and retain source-based contracts for generated navigation/category/attribution inaccuracies and below-viewport content.

## 2026-10-13 — Mobile UX inspection beyond responsive fit

- No horizontal overflow and clean page-level Axe checks do not establish mobile usability. Measure where the first list result, current balance, form actions and charts appear relative to the usable viewport; desktop panel framing stacked on mobile can bury them several screens down.
- Audit opened menus/calendars as separate states. A raw interactive button inside a menu needs appropriate menu-item semantics, and selectable adjacent-month days cannot be treated like unreadable disabled days. Record shared desktop/mobile findings separately from mobile-only styling scope.
- Measure settled effective hit areas, including associated labels, rather than flagging a 20px radio inside a 44px label or hidden 1px upload input. Finish page/dialog animations before geometry, keep screen-reader summaries out of visible clipping reports, and distinguish fixed-element full-page screenshot composition from real scrolling position.
- Generated UI boards are illustrative, not business specifications. Review status claims, permission-only controls, immutable fields, exact nine-digit codes, category assets/attribution and sample chart values. Retain a written contract for omitted continuation content and remaining illustration errors; never implement invented validation or authority from a picture.

## 2026-10-13 — WebKit profile storage and release fixtures

- A native Blob probe failed in WebKit's ephemeral context and passed in its persistent context. This supersedes the earlier assumption that only Windows WebKit lacked receipt persistence. Give each fixture test its own disposable persistent profile, bound its path to the test output directory, close before removal, and retain full native receipt/seed coverage on every platform instead of a platform skip. This is a testing limitation, not evidence that Appwrite Storage is broken.
- Initialize an empty local runtime on the independent Household route before seeding. Starting on Dashboard can queue a membership redirect that interrupts post-seed navigation in WebKit. Preserve strict navigation assertions and actual financial checks.
- Live fixture mutation tests must wait for a completed bootstrap after bringing the page forward. A real focus check can correctly block a save before the simulated expired/forbidden/uncertain outcome is reached. Wait for the response and ready UI, retaining the blocked-write outage tests and all mutation assertions.

## 2026-10-12 — U3 independent shell alignment

- Center header navigation with symmetric flexible side columns; measure its center independently of actual wordmark/account widths and check intrinsic text bounds at laptop/mobile widths. Center a sticky menu against the screen by accounting for header height; keep development controls separate and preserve reachability in short viewports.
- When the owner removes duplicate rail Profile, retain identity/role descriptions on the header Profile control and move existing identity/authority selectors there. Wait for page-entry animation completion before measuring physical touch targets. No-overflow checks should reject positive width differences, allowing the negative difference produced by a reserved scrollbar gutter during navigation.

## 2026-10-12 — U2 page motion and scrollbar polish

- Reserve the viewport scrollbar gutter on short and long pages. When using Radix scroll locking, remove only redundant body-margin compensation under stable-gutter support; retain the real wheel/focus lock and verify panel/header geometry plus attempted background scrolling.
- Entry animation must yield immediately to pointer/focus interaction. Animate the persistent arriving surface once, wait for loading content, retain opacity and native event delivery, and cancel the observer/animation on navigation or reduced-motion changes. Use instant native scrolling: global smooth scrolling moved Firefox click targets during automatic scroll-to-control; traced Household checks pass after removing it. Do not key financial forms or keep private exit snapshots.
- New navigation/footer text can reveal substring-based test selectors (`Edit` also matches `Credits`). Use exact accessible control names or scoped roles, keeping financial/privacy assertions unchanged. Capture settled visual layouts with finite animations disabled only for screenshots; verify real motion separately.
- Read installed Next.js conventions before adding fallback files. Root/fatal errors must use sanitized content; fatal errors need their own document/styles. Preserve existing `reset` semantics when restyling an existing error boundary. Keep attribution available separately when the owner removes it from Profile.

## 2026-10-12 — Presentation redesign with preserved behavior

- Compare redesign scope with a hashed starting working tree, not just HEAD, when approved maintenance is already uncommitted. Keep domain/application/persistence/API/runtime hashes unchanged and identify presentation/test/documentation changes separately.
- Route motion is progressive enhancement: animate the arriving persistent surface, respect reduced motion, feature-detect browser animation/media APIs, and keep authorization clearing independent of animation. Do not key/remount drafts or retain private-content exit snapshots.
- Update geometry/default-layout assertions when an appearance change is explicitly approved; keep financial, authority, persistence and keyboard assertions intact. The owner now requires a permanently compact rail: verify identity/role through the Profile link's accessible description and hover title, without restoring expansion controls. Visual captures must wait for both lazy-loaded charts, exclude focus changes introduced by accessibility instrumentation and return to the page top before full-page capture so fixed navigation/skip links are rendered at the intended origin.
- Center constrained page containers with automatic inline margins and symmetric padding at every breakpoint. Keep mobile avatar notches below their headings; reduced-motion rules must not disable the static transforms required for centering. Moving navigation decoration must preserve native link navigation, active text contrast and keyboard focus; ignore ResizeObserver's unchanged initial notification so it does not cancel the selection animation.
- A notification dropdown moved into a persistent shell must reset on viewer/Household access-context changes. Keep its existing recipient-filtered actions, use one instance, and isolate its reads in runtime-command unit fixtures while testing the real dropdown in intercepted browser journeys. Disable the development launcher when it covers mobile navigation; compile/runtime error reporting remains enabled.

## 2026-10-11 — Maintenance and current-state reconciliation

- Keep current status and execution authorization short and separate from dated checkpoint history. Preserve original evidence in linked archives, but do not treat historical pending states or approvals as current gates. Distinguish recorded production acceptance from a fresh live verification.
- Split feature application services behind a stable public composition facade. Compare moved declaration bodies and public exports with the original source, check import cycles, and retain existing financial/privacy integration tests; module movement does not justify changing validation order or persistence behavior.
- React component tests must wrap direct focus/click interactions and manually resolved asynchronous updates through Testing Library/act. Next Link doubles must consume framework-only props such as prefetch before spreading native anchor props. Fix the test boundary rather than silencing console warnings.

## 2026-10-03 — Unpatched tooling dependency remediation

- An unpatched advisory cannot be resolved by changing audit severity, impersonating a patched upstream version, or applying a forced downgrade that changes CSS/lint behavior. When retaining a small licensed local fork, identify its source and private identity, patch every recursive entry point and direct-library path, retain licensing, prove exploit rejection and ordinary caller compatibility, and document removal when upstream is patched.
- npm local-file overrides need a canonical root dependency reference (`braces: "$braces"` plus the local file dependency). Verify the lockfile and a clean install: a relative override alone can produce a nested unresolved vendor link rather than the intended root source. Keep the unchanged strict audit plus security regressions as separate gates.

## 2026-10-03 - Session and idle-return recovery

- Session invalidation belongs at the protected transport boundary, including binary reads and password updates. A 401 must invalidate mounted private UI immediately; a 403 is not proof of expiry, and provider/network failures must not clear a valid session.
- Bound both fetch and response-body consumption. Retry only safe reads within one total deadline; timed-out, lost, or unreadable mutation responses represent unknown outcomes and must retain existing idempotency keys for explicit retries.
- A successful command and its following projection refresh are distinct outcomes. Preserve committed success through refresh failure, preserve Receipt partial-success semantics, and guard late responses so they cannot restore an expired/logout runtime.
- Resume events can arrive together. Coalesce focus/visible-tab/pageshow/online checks, retain mounted dirty forms through transient outages, and keep generated retry IDs outside rebuilt action closures.
- Newly published dependency advisories can invalidate an earlier zero-audit release checkpoint. An unpatched tool dependency still fails a strict audit gate; document it and honor the owner's release decision rather than silently weakening the gate.

Durable project learnings only. Add entries when a discovery or correction should influence future work.

## 2026-09-13 — v1.5 Expense category assets and Schema V9

- Supplied Flaticon pages must be checked individually: this set has multiple authors, every page currently reports free personal/commercial use with attribution required, and the visible SVG control is Premium-gated while the 512px PNG export is available for the free path. Bundle the exact local PNG exports only after the license check, strip non-visual metadata, and keep one Profile credit location linked to every source page.
- Safe enum expansion is an explicitly authorized migration shape, not permission to accept arbitrary enum drift. The Schema V9 planner matches the exact V8 Expense `iconCategory` values, requires the desired V9 values to preserve their order, and refuses unknown, renamed, removed, reordered, type, and required-state changes before the metadata-last applier can run.

## 2026-08-12 — AIDOS initialization

- The product requirements and UI/UX design are frozen, but their approved context is not present in the workspace yet.
- Treat that missing context as a planning gate; do not infer screens or domain behavior.
- Keep poisha values as integers throughout domain calculations and test the boundary explicitly.

## 2026-08-12 - Frozen context reconciliation

- The approved context is now consolidated in `REQUIREMENTS.md`; the missing-context planning gate is closed.
- Financial determinism requires explicit tie-break rules, not merely exact totals.
- Card privacy constrains data shape and edit workflows, including leader actions; hiding fields visually is insufficient.
- Pending settlements and historical-member edits are temporal financial cases that need approved rules before their domain phases.
- Canonical desktop screens define the reusable visual language; responsive and remaining screens extend that baseline during implementation.

## 2026-08-12 - Phase 1 foundation

- Next.js 16.3 appends a managed, version-aware guidance block to the existing root `AGENTS.md` during development; it preserved the AIDOS instructions and points agents to bundled local framework docs.
- Clean-checkout typechecking must not depend on generated Next route types; the root layout uses an explicit `ReactNode` contract.
- Vite 8 resolves TypeScript paths natively, so `vite-tsconfig-paths` is unnecessary.
- Architecture guards now enforce that domain/application code cannot import framework, Appwrite, or inward-facing layers.

## 2026-08-12 - Phase 2 exact finance engine

- A safe-integer `number` API can retain ergonomic poisha values while BigInt intermediates protect parsing, totals, division, multiplication, and remainder allocation from precision loss and overflow.
- The repository's ES2017 TypeScript target supports BigInt operations through constructor syntax but rejects BigInt literal syntax; use `BigInt(...)` unless the target is deliberately changed in a later approved phase.
- Exact allocation membership is independent of positive share value: zero-share selected participants must remain explicit so recalculation, validation, and later persistence preserve the original participant set.
- Canonical domain conversion stops at ungrouped decimal money text. Currency symbols, grouping, and localization belong to presentation and cannot feed financial calculations.

## 2026-08-12 - Phase 3 temporal finance and permissions

- Model external settlement claims as immutable snapshots: staleness is advisory, while confirmation applies the original exact amount and may legitimately reverse a later balance.
- Household balance aggregation and recommendation simulation both need BigInt working values and independently validated zero-sum boundaries; TypeScript types alone are not sufficient for persisted-looking financial records.
- Unordered-pair Pending uniqueness prevents crossing stale claims without rewriting history; terminal records remain historical evidence and do not block a later exact recommendation.
- Former-member safety is strongest as an invariant over a canonical financial fingerprint, allowing only changes that provably preserve amount, payer, participants, shares, date, payment history, and deletion state.
- Card privacy is a data-shape rule: non-owners receive no private reference, while leader edit intents can preserve an opaque reference internally or explicitly detach it without exposing it.

## 2026-08-13 - Phase 4 local application and persistence

- IndexedDB conditional uniqueness is best represented by optional, deterministic derived keys under ordinary unique indexes; inactive and terminal records omit the key so history remains without blocking future actions.
- Private card history requires physical data separation as well as projection rules. A non-owner leader can preserve an existing private expense record transactionally without loading its contents into that application operation.
- Household soft deletion must atomically convert active memberships to retained former records; otherwise active-membership uniqueness would strand users after the explicit household exit flow.
- Browser Blob objects may cross realms in test environments, so validate their observable metadata and readable bytes rather than relying on `instanceof Blob`. Test receipt signatures against actual bytes, not filename or MIME text alone.
- IndexedDB transaction callbacks must prepare validation and binary input before opening the transaction and keep participating stores on one transaction. Failed request/unique-index operations require explicit transaction rejection handling to avoid false success or unhandled aborts.
- A client-only local runtime plus application-owned current-session port preserves Next.js Server Component boundaries and leaves future Appwrite authentication/persistence replaceable.

## 2026-08-13 - Phase 5 application shell and design system

- A module-scoped runtime acquisition guard plus deferred zero-holder close survives React Strict Mode remounts without leaking duplicate IndexedDB connections; abandoned initialization must close a late connection before rejecting.
- Keep the React runtime context narrower than the infrastructure object: presentation needs current session view state and later feature-facing service hooks, not repositories, database handles, or reset controls.
- Frozen muted and semantic colors may be valid tokens without meeting small-text contrast in every pairing. Preserve the palette, but use the stronger approved text color where Axe or manual contrast review shows a token is unsuitable for readable copy.
- Bottom-navigation safety needs both safe-area padding on the fixed bar and matching content-bottom clearance; responsive tests should compare computed values instead of relying on screenshots alone.
- Development identity switching remains easiest to replace when one composition gate owns the environment branch and the product shell consumes only the ordinary current-session view.

## 2026-08-13 - Phase 6 local session and household onboarding

- Pre-acceptance privacy is strongest as an application projection: Pending/requester UI receives only an opaque household ID, name, and code, so private household records never enter React state to be accidentally rendered.
- One-house and Pending-request checks must be repeated inside the named IndexedDB transaction. Application prechecks improve errors, while transaction-time index checks close the cross-tab race window and rollback tests prove no partial request/membership/audit state.
- Client-only membership routing needs a deterministic loading gate for household-dependent routes, while independent routes remain explicitly outside the gate. Mutation handlers should retain their local pending state until authoritative runtime reconstruction and success navigation finish.
- Injected household-code candidates make the 32-collision limit deterministic in tests; the browser generator can use unbiased cryptographic randomness without coupling application services to browser APIs.

## 2026-08-18 - Phase 7 financial source persistence

- Persist user-entered financial source data together with its derived result whenever the source cannot be uniquely reconstructed. Domain reconstruction must prove the two representations agree instead of silently preferring one.
- Legacy derived-only financial records can remain effective history without fabricated source inputs: identify the limitation explicitly, preserve their stored result, and block workflows that require reconstruction while retaining provably non-financial edits.
- Receipt edits are safest as draft additions/removals committed with the expense and audit events in one transaction; expense soft deletion is a separate historical state and must not destroy retained receipt evidence.
- Permission and former-member checks need a transaction-time membership recheck as well as application prevalidation, because a local cross-tab membership change can occur between form load and Save.

## 2026-08-18 - Phase 8 settlement workflows

- Exact-current settlement creation cannot rely on application prevalidation. The authoritative IndexedDB write transaction must lock and reread every financial source store, rerun the domain balance/recommendation/Pending-pair policies, and append the claim plus audit only after the requested recommendation still matches.
- Pending settlement staleness is a fresh presentation concern over immutable historical source: refresh it before receiver confirmation, translate it outside React, and never let it alter or block the original-amount lifecycle.
- Current-user settlement views and attention badges are derived projections, not persisted state. Reconstruct them after every mutation and identity switch so sender waiting, receiver actions, and navigation attention remain consistent.
- Date-only expense values and settlement instants need separate presentation paths: expense dates never pass through timezones, while settlement/audit ISO instants render in the viewer's local timezone.

## 2026-08-18 - Phase 9 owner-private Cards

- A private user resource should not be forced into a Household audit model: when the existing audit store is broadly Household-scoped, omitting Card lifecycle events is safer than duplicating private IDs or inventing a Household relationship.
- Historical snapshots must be derived inside the authoritative write transaction from a selected private identity, not accepted as metadata from React. This both closes Card edit/archive races and keeps presentation projections narrow.
- Informed destructive consent is part of the transaction contract: pass the previewed Delete/Archive consequence, recompute reference status at commit, and reject drift so a physical Delete can never silently become Archive.
- IndexedDB versionchange migrations can safely reject unsupported private data when the first typed, sanitized failure is retained and the whole transaction is explicitly aborted; tests must reopen the old version to prove that even earlier cursor writes rolled back.
- Owner-keying the private feature subtree is a robust identity-switch boundary: it discards form, dialog, request, and Card-list state immediately instead of relying on an effect to clear prior-user data after render.

## 2026-08-19 - Phase 10 Household management

- Historical role and current authority must be separate predicates: preserving `role = leader` on a former membership is safe only when every authorization path also requires `status = active`.
- Conditional IndexedDB uniqueness keys are lifecycle resources. Leave, Remove, deletion, and Pending-request closure must omit their active/Pending derived keys in the same transaction that retains the historical record, or future Create/Join actions remain incorrectly blocked.
- Type unions are not runtime authorization. A deletion-only terminal state needs an explicit allowlist on every ordinary transition boundary so malformed JavaScript cannot manufacture it by bypassing TypeScript.
- A destructive transaction's store list is a privacy and preservation contract: Household deletion can prove Cards, private snapshots, receipts, and terminal financial history are untouched when those stores are absent from the write transaction and raw before/after records are compared.
- Initial avatars next to visible identity text should be decorative. Adding `aria-label` to a roleless avatar span duplicates the name and violates current Axe ARIA rules; hide the avatar from assistive technology and keep the adjacent text authoritative.

## 2026-08-19 - Phase 11 derived analytics

- Expense month analytics and Settlement activity require deliberately separate calendars: group canonical Expense Date text directly by `YYYY-MM`, while bucketing Settlement instants with the viewer's local `Date` fields at the client application boundary.
- A Pending Settlement has no balance effect, so current recommendations may retain the same pair. Factual health counts must suppress recommendation edges for unordered pairs with active Pending claims instead of double-counting one unresolved relationship.
- Display percentages can exceed JavaScript's safe-integer range even when every poisha total is safe. Keep signed month-change basis points as BigInt through calculation and formatting; bounded Payment Mix basis points may remain safe integers.
- Recharts is safest as a narrow client rendering boundary over already-derived immutable datasets. Exact textual summaries, Cash/Card rows, status words, and disabled chart animation make the financial meaning independent of SVG geometry, color, or motion.
- Native month inputs expose browser-specific picker glyphs. When the canonical control supplies its own Calendar and Chevron, hide only the native glyph and invoke `showPicker()` from the user gesture so keyboard/native picker behavior remains available without duplicated visuals.

## 2026-08-20 - Canonical UI parity

- Treat Figma dimensions as breakpoint targets rather than universal fixed sizes: explicit desktop grid tracks can reproduce the 1440px frame, while bounded flexible tracks and deliberate stack breakpoints prevent the same geometry from overflowing at 1280px and below.
- Presentation pagination belongs after the application-owned filter/sort result. Clamp or reset the visual page whenever that source result changes so pagination cannot manufacture an empty data state.
- Canonical custom controls must retain native semantics in their interactive hit area. Visually transparent radio/checkbox inputs can cover the styled tile or segment, preserving keyboard behavior, focus indication, and reliable label activation without decorative div semantics.
- Receipt preview failure is a presentation state, not data corruption. Keep the stored Blob untouched and replace only the failed image rendering with a controlled, dimensionally stable fallback tile.
- Cross-provider binary retention is recoverable when content deletion happens before a conditional metadata transition, missing content is idempotent success only inside the authorized workflow, and terminal states are compare-and-set outcomes that no concurrent actor may overwrite.
- Visual parity needs measured browser geometry and direct screenshots in addition to green tests; canonical, intermediate, and narrow widths expose different failures, particularly implicit grid minimums and action-row overflow.

## 2026-08-22 - Dashboard analytics hierarchy correction

- A full-width primary chart needs both the outer grid span and explicit `min-width: 0` on grid children; otherwise an inner chart minimum can still create a desktop scrollbar even when the parent appears fluid.
- Supporting analytics cards need breakpoint-specific composition: two columns with the compact Payment Mix spanning below at tablet/laptop widths, then `1fr 1fr 0.8fr` on wide desktop. A compact legend should stack percentages under amounts when the payment card becomes narrow, preserving readable exact values without changing the analytics result.
- Visual inspection exposed issues automated geometry alone missed, including clipped Payment Mix percentages and mobile tick collisions. Screenshot review plus bounding-box assertions are both needed for responsive financial cards.

## 2026-08-22 - Attention badges, filter sizing, hydration resilience

- Shell attention counts must derive from the household access projection at the shell boundary instead of one session counter hard-coded to one href; the frozen badge rule already covered leader join requests, and hard-coding silently dropped them. Generalize count/label per destination when adding badges.
- Canonical fixed-pixel desktop tracks truncate variable-length financial labels while over-sizing short ones. Control rows should use content-driven `minmax()` tracks with an intrinsic (`auto`) action button so every control hugs its text.
- This machine force-loads browser extensions into every Chromium instance (including Playwright's clean profile), which injects pre-hydration DOM attributes such as `style="translate: ..."` on fixed elements and `cz-shortcut-listen` on `<body>`. No app code can prevent this; the React-endorsed mitigation is a narrowly scoped `suppressHydrationWarning` on exactly the affected elements (mobile nav bar, root body), keeping all child checking intact.
- A manually started dev server and tooling that assumes another origin (Playwright config uses `127.0.0.1`, default `next dev` serves `localhost`) collide: Next.js 16 blocks "cross-origin" dev chunks, pages render HTML but never hydrate, and every readiness-gated e2e test fails with the runtime stuck on `loading`. Let Playwright manage its own server or match hostnames exactly.

## 2026-08-22 - Canonical frame heights vs dynamic form panels

- Pinning variable-content panels to canonical-frame pixel `height`s reproduces the mock exactly for one state but fails every other state: shorter content leaves dead space inside the surface while taller content draws outside its border because overflow stays visible. Form panels whose children depend on user choices (payment method, receipt count, participant count) must size from content; treat Figma geometry as a breakpoint target, never as a fixed height.
- Geometric regression checks catch this class deterministically: compare every descendant rect against its panel rect at the canonical width in both toggle states, and assert the panel height responds to state changes instead of asserting one snapshot value.
- `rounded-xl` resolves to `--radius-card` (20px), which reads as a circle on small icon controls. Small controls need `rounded-md` (12px), which also matches the brand tile when a revealed control must adopt the logo's exact rectangle geometry in place.
- Reveal interactions that animate scale or transform drift visually from their anchor. In-place hover/focus reveals over a fixed element should crossfade opacity only and share the anchor's box, so nothing appears to move; assert with computed styles (`transform`, offsets versus the anchor rect) rather than screenshots alone.

## 2026-08-23 - Phase 12 re-hardening pass

- Enter animations that lower opacity (`animate-in` + `fade-in-*`) make text fail WCAG contrast for their duration: an Axe snapshot racing a 300ms metric fade measured #cccccc-on-white at 1.6:1 on an otherwise AA palette. For text values, keep entrance motion transform-only (`slide-in-from-*` without `fade-in-*`, whose absence leaves enter opacity at 1); never treat "the animation finishes quickly" as compliance.
- Post-checkpoint feature drift accumulates silently against frozen gates: one summary card missed the fixed-height-to-floor conversion because the conversion was applied per-edit rather than swept by selector. When a pass changes a mechanical pattern, enumerate all occurrences first (grep) instead of editing known instances.
- Row-direction flex wrappers shrink block children to content width, silently breaking inner grid right-edge alignment (expense amounts). When converting a container to flex for centering, switch to `flex-col` so existing children keep stretching horizontally.

## 2026-08-22 - Review-driven hardening corrections

- Every mutating application service path must route through the atomic persistence port; even "simple" profile edits need transaction-time re-reads, OCC, and uniqueness checks because IndexedDB unique indexes alone surface raw ConstraintError instead of typed conflicts.
- Error-code vocabulary is API surface: format-validation failures deserve their own typed code so callers can distinguish bad input from state conflicts without parsing English messages; when widening codes, sweep every test asserting the old generic code.
- When an owner requests work that contradicts a documented lesson (Card audit omission), surface the lesson and obtain an explicit decision first; the reaffirmed skip is cheaper than unwinding a model change to the Household-scoped audit store.
- A frozen "no browser-triggered cleanup" rule can be amended by owner approval into a narrow bootstrap sweep: keep the trigger inside privileged infrastructure, reuse the deterministic idempotent workflow unchanged, log failures non-fatally, and record the amendment in REQUIREMENTS.md before implementing.

## 2026-08-26 - R2 provider-transaction semantics (live-verified)

- Appwrite TablesDB transactions assign their own handles: `createTransaction` ignores client-supplied ids. Commands must adopt the returned `$id` per request; deriving handles from command ids is meaningless.
- Staged writes are visible only through transaction-scoped reads (`transactionId` on get/list); outside observers see committed state. Read-your-own-writes is the basis for in-transaction revalidation.
- Commit-time conflict detection exists and is optimistic-first-committer-wins: a second transaction touching an underlying row changed since staging fails with 409 `transaction_conflict`. This composes with - never replaces - application-level OCC, guard pre-checks, and idempotency.
- Unique-index violations surface at COMMIT as the same 409 `transaction_conflict`, not at staging; typed errors therefore need in-tx pre-checks plus post-conflict outcome re-reads (e.g., idempotent replay) to translate precisely.
- TTL is bounded (60-3600 s); expired handles reject staged ops and commits with 410 `transaction_expired`. Keep transactions short, retry expired units once with a fresh handle, and stage nothing across user interaction.
- The operation limit (exactly 100 on Free) is enforced fail-fast when staging the 101st operation, so deletion-math safety can be asserted structurally as well as measured (`tx.stagedOperations()`).

## 2026-08-27 - R3 financial command delivery

- Lost-response replay lookup must precede stale-version, missing-row, deleted-row, or terminal-state prechecks. Otherwise a committed delete or transition can no longer return its original outcome when the same command is retried.
- Membership and leadership transitions that change financial authorization must touch the same per-Household financial guard as Expense and Settlement writes. Transaction-scoped membership rereads alone do not serialize a concurrently staged authorization change.
- Private Card association identity belongs in the internal Expense financial fingerprint even though it must not appear in shared presentation. Without it, switching between two private Cards can be misclassified as a non-financial edit.
- Measure transaction write envelopes with the provider-faithful test double, including upserts and every guard, private row, audit, and outcome. R3's observed maximum is seven operations for Card A -> Card B Expense edit, not the nominal business-row count.

## 2026-08-30 - v1.1 allowlisted authentication

- Ordinary self-signup belongs on a keyless Appwrite Account client behind the trusted same-origin boundary; adding a Users-admin credential to the Site runtime would unnecessarily broaden authority and couple normal account ownership to provisioning tooling.
- Appwrite Auth account creation and TablesDB Profile bootstrap cannot be atomic. Create Auth first, immediately attempt the existing idempotent `ensureProfile`, and preserve trusted login/restore repair so a transient Profile failure never motivates deleting or recreating a production identity.
- Password mutation is actor classification, not just credential validation: derive the session only from the HttpOnly cookie, re-check the approved email before mutation, call `Account.updatePassword` on the session client, and clear the local cookie afterward regardless of provider session-invalidation policy.
- Authentication error logging should record only a safe failure class/name. Even when request payloads are never logged directly, forwarding raw provider messages creates an avoidable path for credential-like values to enter operational logs.
- A production throttle proof consumes the real proxy-derived source-IP bucket even when the test sends a synthetic `x-forwarded-for`; Appwrite Sites correctly replaces the untrusted value. If a release stop boundary requires a later signup from that source, identify and remove only the newly created HMAC-opaque QA guard after proving 429, with exact-row assertions and post-cleanup verification.

## 2026-08-30 - Profile Display Name mutation

- Provider string capacity is infrastructure, not product validation. A no-arbitrary-maximum Display Name rule can coexist with Appwrite only after an explicit non-destructive capacity widening; metadata must remain at the old schema version until the widened column is reported available and verified.
- Current identity labels should resolve from the narrow live Profile projection at read time. Editing `profiles.displayName` must never fan out writes into memberships, Expenses, Settlements, Join Requests, audits, or private snapshots; deliberately stored historical text retains its original value.
- A Profile no-op is detected against the authoritative reread before OCC, performs no Profile/outcome/audit write, and does not increment version. A committed mutation still needs actor/type/command-id/canonical-intent idempotency so lost-response replay returns the original success exactly once.

## 2026-08-31 - Profile/Auth control refinement

- A form action aligned to a field wrapper that also contains help/error text aligns to the message block rather than the input. Keep the label and help/error association intact, but place the input and action in their own `align-items: end` grid row so equal control heights produce a true baseline without pixel nudges.
- Password visibility is safest as a shared Input-composing control: independent local state per instance, `type="button"`, changing accessible name/pressed state, a 44px target, reserved input padding, and pointer focus preservation. This centralizes password-manager semantics without coupling visibility to form value, dirty, touched, validation, or persistence state.

## 2026-09-01 - Resumable production-data reset

- A verified pre-reset backup is a monotonic coverage contract, not an equality contract after deletion begins. Initial execution should require exact inventory parity; a safe resume must accept only the same verified backup whose per-table/file counts are greater than or equal to every remaining live count, while still refusing any post-backup growth.
- Maintenance restoration belongs in `finally` and must verify the same active deployment, enabled state, schedule, and empty client execute permissions even when deletion fails midway. A partial reset is recoverable only when infrastructure is restored before diagnosis or retry.
- Destructive operator diagnostics should identify the fixed operation stage (Storage, table name, or Auth) without printing row identifiers, emails, payloads, provider messages, or secret material. This keeps failures actionable without turning the reset log into a production-data export.

## 2026-09-01 - Shared private Storage resource classes

- A private bucket shared by features needs an explicit provider-safe ID namespace before the second resource class is enabled. Orphan scans that interpret every untracked file as a Receipt can silently apply the wrong lifecycle even when table-driven retention itself is correct.
- External binary replacement is safest as upload, transactional/OCC pointer swap plus idempotent outcome, then best-effort old-file deletion. Cleanup must re-read the pointer before deleting a losing upload; a short orphan grace handles failures without racing in-flight commands.
- Private infrastructure pointers belong in narrow server-only row parsing. Normal Profile/member mappers should continue constructing allowlisted projections so adding a provider column cannot expand browser JSON accidentally.
- Backup integrity for pointer-based binaries is bidirectional: every pointer needs exactly one decoded/checksummed binary, and every manifest binary needs one pointer. Restore the binary and verify it before writing the pointer.

## 2026-09-02 - Expense metadata and append-only child aggregates

- A semantic category belongs in domain vocabulary while icon components belong in one presentation mapping. Optional persistence plus read-time normalization gives legacy compatibility without a write-heavy backfill; the financial fingerprint must remain an explicit allowlist so new metadata cannot silently become financial identity.
- Conversation records are independent child aggregates, not fields on Expense. Creating one should transact only the child row and idempotency outcome: no Expense revision/timestamp, financial guard, audit event, or derived counter write. That separation lets concurrent comments survive and settled history remain byte/value-equivalent.
- For the current bounded list, Appwrite's live-verified array-valued equality query can fetch comments for all visible Expense ids in one read; counts are then derived in memory. Keep stable detail ordering provider-side with `expenseId + createdAt` plus comment id as the tie-break, and resist counters/caches until measured scale requires them.
- Operational backup/reset inventories must advance with every additive table even when the table initially has zero rows. A post-schema backup is the quickest proof that the new table participates in recovery rather than existing only in the application runtime.

## 2026-09-04 - Receipt read authority and compact semantic controls

- Receipt read, upload, and removal are separate capabilities. Household-wide read access should authorize from the Receipt through its Expense to the Expense's authoritative Household and current active membership; uploader identity and Leader role are neither read prerequisites nor mutation grants. Binary delivery adds an independent `available`-state gate and keeps Storage identity server-only.
- An icon-only semantic radio group still needs durable text semantics: ordered accessible names, checked state, visible non-color-only selection, focus indication, and optional focus/hover tooltips. Keep touch targets large while glyphs remain visually subordinate; at narrow widths, a fixed-size non-wrapping row belongs in an internally scrollable strip rather than shrinking or expanding the page.

## 2026-09-12 - In-app notification center

- Notification rows must be produced inside the existing trusted business mutation transaction, after the authoritative business checks and alongside the command outcome. A deterministic row id keyed by event/command, recipient, and notification type makes lost-response retries safe without introducing a second event bus.
- IndexedDB cannot use a nullable `readAt` value as a reliable compound-key component. Keep `readAt` as the sole authoritative state, use a recipient-oriented lookup index, and apply the null/time filters in the provider-independent repository.
- Retention is a calendar policy, not a duration: calculate the first day of the current Dhaka month minus two calendar months once in the domain and reproduce that exact UTC boundary in maintenance. Read filtering remains authoritative while physical cleanup is resumable.
- Household notifications are cached context, not permission. Always query by the server-derived recipient first, then suppress household-scoped rows for former members while allowing minimal account-scoped membership-change rows to remain visible. Store an existing safe parent entity id for comment/receipt deep links instead of leaking child/provider identifiers.
- An explicit recipient rule deserves its own policy function even when it currently equals a broad audience: comment notifications add the authoritative active Expense creator first, then other active members except the commenter, through a Set. Mark-all read state is a naturally idempotent mutation, but still needs a hard provider batch ceiling, one server timestamp per request, and a retryable partial result so a 100-operation transaction limit never becomes a hidden scalability assumption.

## 2026-10-11 - Maintenance, browser CI and measured history reads

- Atomic adapter feature modules must share one internal context per adapter. Compare moved command bodies and public signatures, and preserve transaction stores, guard/OCC/idempotency ordering, rollback and diagnostic counters. Composition makes feature boundaries explicit without coupling application/domain logic to providers.
- Expense form sections can move without moving hooks, registration, mutation state or Receipt URL ownership. Typed props and module-scoped components preserve the existing controls while making the sections readable independently.
- Fixed-date financial fixtures need a fixed browser Date while timers continue normally. CI fixture journeys must require local composition, reject remote base URLs, and retain failure artifacts through global teardown. Browser clipboard permissions are engine-specific. Windows WebKit's IndexedDB Blob failure was reproduced separately; keep a narrow Windows Receipt skip and retain receipt-free percentage coverage plus the complete Linux CI journey.
- A request-local Settlement index removes repeated history validation/scans from Expense lists while preserving whole-snapshot validation, strict-before comparisons and first-row tie behavior. Keep individual/mutation paths authoritative and compare optimized projections with the original scans. Record synthetic timing limits explicitly; provider request counts do not measure network latency or server limits.
- A row-count cap must detect overflow before returning financial history. A loop stopping at exactly the cap paired with a later `count > cap` guard can silently truncate. The 5,001-to-5,000 synthetic reproduction and proposed fail-closed resolution are recorded in [HISTORY_READ_BENCHMARK_2026-10-11.md](work/HISTORY_READ_BENCHMARK_2026-10-11.md); changing overflow behavior needs separate owner approval.

## 2026-10-12 - Dropdown dismissal and modal browser checks

- Radix Presence keeps closed popup content mounted until its CSS exit animation ends. A measured 150ms dismissal wait can be removed by removing only closed-state animation utilities, preserving opening animation, modal semantics and existing focus/selection handlers.
- Modal popups hide background triggers from accessibility queries while open. Capture trigger attributes/geometry before opening when testing native repeat-click dismissal. Nonmodal calendar triggers can use locator clicks, which account for focus-driven scroll and page-entry movement. Test real close paths and retained values rather than class names alone.

## 2026-10-12 - Shared click motion and floating popup geometry

- Keep floating-popup anchors stationary during press feedback. Radix Select uses the implicit popup semantics of `role="combobox"` without an explicit `aria-haspopup` attribute; checking only that attribute misses Select triggers. Applying scale to those triggers produced repeated WebKit ResizeObserver warnings during filtering. Highlight feedback for explicit popup/combobox triggers and menu items preserves animation without destabilizing anchor measurements. Test held pointer geometry, reduced motion, focus and real filter commands; do not suppress observer errors.

## 2026-10-12 - Single metric counts and browser mutation completion

- When removing repeated count text beneath a visible metric, expose the remaining number to assistive technology instead of leaving its former `aria-hidden` attribute in place.
- A browser click resolves before an asynchronous command necessarily finishes. Await the existing success status before navigating away from Settlement confirmation; immediate navigation reproduced a stale pending count in WebKit, while the synchronized journey passes across all three engines.

## 2026-10-12 - Optimization with protected production data

- Record the current working tree, not only Git HEAD, before refactoring an uncommitted redesign. Compare protected business/persistence/API/runtime/operational hashes and preserve maintenance entry points that an import-only scan cannot discover.
- Separate the UI scaffolding CLI from production dependencies. Import only the CSS states the generated components actually use; broad tooling styles can add unused global properties even when JavaScript tree-shaking works. Audit the full development graph as well as production, and use a fresh registry audit rather than treating offline cached results as current security evidence.
- Maintain a fixture-only API barrier for intercepted production browser tests. Explicit fixtures override the abort route; unmocked calls never fall through to live handlers. Keep production-mode test servers separate from the local review port.
- Verify chart labels as visible glyphs, not merely DOM text. Fixed card heights can clip them when mobile headers wrap; reclaiming internal padding and allowing intrinsic panel growth preserves full fonts and data. Transform native SVG glyph bounds into screen coordinates instead of including Firefox's extra screen-rectangle padding.
- Keep the app source and test inputs stable during a broad browser run. Diagnose failed navigation/assertions with retained traces and isolated replays; fix selectors/synchronization while retaining financial, privacy and keyboard assertions. Document aggregate failures and corrected passes instead of claiming one uninterrupted green run.
