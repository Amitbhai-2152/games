# Multiplayer Development Progress

## Acceptance status

**Release acceptance: NOT COMPLETE.** The owner reports Phase 7A/7A.1 passed
30/30 live checks and Phase 7B passed 14/15. Phase 7B.1 fixed the end-turn
handler locally; its live retest is pending. The server-authoritative AI path,
engine automation, Edge AI-turn authorization, view mapping, lobby AI-seat
selection and migration 008 are present locally and covered by focused tests,
but 008 is not applied and the Edge/engine updates are not deployed; live AI
verification and complete original-rule parity remain open.

## Safety and environment

- Current branch: `feature/royal-multiplayer` (verified during this work).
- The worktree contains uncommitted local changes; prior Phase 7B/7B.1 edits
  were preserved.
- Original single-player rules and save flow are preserved. The game HTML now
  has a multiplayer entry link and an authoritative multiplayer adapter.
- The owner reports migrations 001, 002, 003, 004, 006, 007 and the
  `royal-action` function are deployed. This work did not deploy, push, merge,
  or modify the hosted database.
- The local engine changes still require an approved Edge Function redeploy
  before they are present in the hosted match runtime.

## Completed local work in this pass

- Expanded `RULE_PARITY_MATRIX.md` with status/evidence for setup, movement,
  board locations, properties, rent, auctions, trade, buildings, mortgages,
  debt, RBI, bankruptcy, cards, AI, victory, privacy and backend.
- Updated this plan with staged architecture, migration order, missing-005
  explanation, local testing, environment variables, SQL security queries,
  recovery and explicitly assumed Free-tier estimates.
- Hardened SQL start/commit staging to validate initial status/version/revision,
  valid transition status/revision and to mark finished rooms atomically.
- Routed room creation/join through authenticated Edge operations; added
  HMAC-pseudonymized per-IP limits in addition to per-user limits and revoked
  direct client execution of the old room-create/join RPCs.
- Added a member-readable, non-Realtime history table. Each transition archives
  financial/dice history atomically while the match snapshot retains only the
  most recent 100 entries of each.
- Added action payload schema validation, 2 KiB payload bounds, nesting limits,
  and a bounded 128-entry in-memory action history. The durable SQL action
  ledger remains the production idempotency source.
- Added focused tests for unknown action fields, malicious client flags,
  bounded/archive history, per-IP limit routing and SQL staging assertions.
- Added lobby AI-seat selection (host-only, empty seats only) and wired it
  through the config/start path so the implemented AI seats are usable.
- Fixed engine parity for mortgaged-property bankruptcy transfers (reset
  `mortgageInterestPaid`, clear the transfer fee only when paid) and for
  structure sales when build-cost history is short, truncated, or contains a
  valid zero cost.
- Added focused regression tests for both and for lobby AI-seat wiring; the
  engine suite is 47 checks and board integration is 17.
- Fixed the Phase 7B `handleEndTurn` route to authoritative `END_TURN`; live
  retest remains pending.
- Added an original-game lobby entry, host controls for both original rule
  toggles, accessible seat-token roster/status indicators, and single-flight
  ready toggles.
- Integrated the original board with private authoritative match views,
  guarded human gameplay actions, synchronized confirmed dice/movement
  presentation, and reconnect recovery. Unsupported interactions remain
  blocked with an explanation rather than changing game rules.

## Automated tests

Final local run executed all **12** scripts in `tests/`:

```text
ai-strategy-regression.test.js
gameplay-regression.test.js
indexeddb-save-resume.test.js
mobile-layout-regression.test.js
multiplayer-backend-hardening.test.mjs
multiplayer-board-integration.test.mjs
multiplayer-engine.test.mjs
rbi-workout-regression.test.js
rule-preservation-regression.test.js
situational-dialogue-regression.test.js
trade-consent-regression.test.js
victory-celebration-regression.test.js
```

Result: **12/12 scripts passed; 0 failures.** Script-reported checks total
**190**: 117 original-game/AI/RBI, 9 backend-static, 17 board-integration and
47 multiplayer-engine checks.

These are local Node tests. Backend hardening tests inspect source text and do
not execute PostgreSQL, RLS, Edge Functions or network requests.

## Current security review summary

Previously identified issues were addressed in local staged changes:

- Authenticated match initialization now checks the verified host, current
  lobby status, readiness, configured player count and roster under a SQL lock.
- SQL checks committed-action duplicates before rejecting a `FINISHED` room,
  so a concurrent retry of the terminal action can still replay its result.
- Auction resolution occurs only after eligible human bids are submitted; the
  committed state reveals all bids together. Timing/animation is presentation,
  not authority. Browser acceptance is owner-reported as 14/15 for Phase 7B.
- Player views redact other players' sealed bids and power cards until reveal /
  for the lifetime of the match, respectively.
- Arbitrary extra action payload fields are rejected; request/action size and
  nesting are bounded; transaction/dice history is archived outside bounded
  private state.
- Room creation, join, start and gameplay actions have HMAC-pseudonymized
  per-IP rate checks in addition to per-user checks; forwarded-header behavior
  has not been runtime-verified.

Live status above is owner-reported. Local source checks do not prove the
currently deployed function includes these un-deployed local engine updates.
IP-header trust, anonymous-account abuse/CAPTCHA, SQL transaction fault
recovery and long-term storage retention still need production verification.

## Changed files

Changed files:

- `MULTIPLAYER_DEVELOPMENT_PLAN.md`
- `MULTIPLAYER_PROGRESS.md`
- `RULE_PARITY_MATRIX.md`
- `bharatiya_vyapari_FINAL (2).html`
- `multiplayer/board-state.mjs`
- `multiplayer/board.js`
- `multiplayer/engine.mjs`
- `multiplayer/index.html`
- `supabase/functions/royal-action/index.ts`
- `tests/multiplayer-board-integration.test.mjs`
- `tests/multiplayer-engine.test.mjs`

Pre-existing local edits in these files remain intact.

## Migration and integration status

The owner reports all six required migrations (`001`, `002`, `003`, `004`,
`006`, `007`) applied; `005` is intentionally absent because its draft was
removed. No schema change was required for this local UI/engine work. Remote
verification of migration history was not repeated here.

## Remaining blockers

1. Apply migration 008 and redeploy the updated `royal-action`/engine, then
   run the owner's live AI-seat verification (host configures empty seats as
   AI, start, consecutive AI turns, sealed auctions/trades/RBI/power cards).
   The local AI implementation and tests are complete; deployment and live
   verification remain. Do not enable AI seats in the hosted lobby until 008
   is applied.
2. Complete direct parity tests for remaining partial/unverified gift,
   special-location, bankruptcy and pending-action sequences.
3. Perform the owner's consolidated live retest, especially the fixed end-turn
   control, after publishing the frontend and redeploying `royal-action`.
4. Define an approved retention period for archived financial/dice history and
   action results before adding cleanup; deleting audit history is a product
   decision. Rate-limit bucket cleanup is also not scheduled.
5. Verify trusted gateway IP headers, configure production CAPTCHA/abuse
   controls, measure Supabase Free-tier usage, and run transaction/RLS/Edge
   fault-injection tests.

No production or GitHub action is pending or authorized.
