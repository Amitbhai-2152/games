# Multiplayer Development Progress

## Acceptance status

**Phase 6C: NOT COMPLETE.** AI strategy/turn parity is incomplete; not every
original action sequence has direct source-to-engine tests; and Supabase SQL,
RLS, Edge runtime, Realtime and browser multiplayer have not been integration-
tested. Phase 7 must not begin on the assumption that this engine is complete.

## Safety and environment

- Current branch: `feature/royal-multiplayer` (verified during this work).
- The worktree contains staged local changes; existing changes were preserved.
- Original game HTML and single-player code were not modified.
- PR #14 was not merged. No push, migration deployment, Edge deployment,
  production change or merge was performed.
- `supabase`, `psql`, Docker and Deno are unavailable in this environment.
- No live database or browser multiplayer test was attempted.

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
- Preserved and documented remaining AI gaps rather than enabling an
  incomplete implementation.

## Automated tests

Final local test command:

```text
node --test tests/*.test.js tests/*.test.mjs
```

Latest complete run (after IP-limit and history archival edits):

- Original HTML regression tests: **117 passed**
  - AI strategy: 15
  - gameplay: 30
  - IndexedDB save/resume: 12
  - mobile layout: 7
  - RBI workout: 10
  - rule preservation: 8
  - situational dialogue: 14
  - trade consent: 13
  - victory presentation: 8
- Multiplayer engine: **37 passed**
- Static backend-hardening checks: **8 passed**
- Node test runner: **11/11 test modules passed**
- Total individual assertions reported by the project scripts: **162 passed**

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
  not authority. Full browser reveal UX remains unverified.
- Player views redact other players' sealed bids and power cards until reveal /
  for the lifetime of the match, respectively.
- Arbitrary extra action payload fields are rejected; request/action size and
  nesting are bounded; transaction/dice history is archived outside bounded
  private state.
- Room creation, join, start and gameplay actions have HMAC-pseudonymized
  per-IP rate checks in addition to per-user checks; forwarded-header behavior
  has not been runtime-verified.

No issue is considered live-verified because migrations and function remain
undeployed. See the final report's severity table for findings and file lines.

## Changed files

Local changed/untracked project files at this checkpoint:

- `.github/workflows/rbi-workout-regression.yml` — existing local workflow edit,
  preserved; not rewritten in this pass.
- `MULTIPLAYER_DEVELOPMENT_PLAN.md`
- `MULTIPLAYER_PROGRESS.md`
- `RULE_PARITY_MATRIX.md`
- `multiplayer/004_lobby_controls.sql`
- `multiplayer/006_authoritative_submission.sql`
- `multiplayer/007_authoritative_start_and_hardening.sql`
- `multiplayer/client.js`
- `multiplayer/engine.mjs`
- `multiplayer/index.html`
- `supabase/config.toml`
- `supabase/functions/royal-action/index.ts`
- `tests/multiplayer-backend-hardening.test.mjs`
- `tests/multiplayer-engine.test.mjs`
- `tests/rule-preservation-regression.test.js`

The original SQL files `001_lobby.sql`, `002_match_state.sql` and
`003_action_ledger.sql` are unchanged. All listed code remains local.

## Migration and integration status

Staged order for a disposable test project: `001`, `002`, `003`, `004`, `006`,
`007`. There is no `005` because the partial `005_authoritative_rpc.sql` draft
was removed; no local dependency on it is known. The actual remote migration
history and schema are unknown.

Migration parsing/compatibility, grants, RLS, atomic rollback, service-role
behavior, Edge import/runtime, Realtime publication/delivery, browser refresh,
mobile layout and actual free-tier consumption all remain unverified.

## Remaining blockers before Phase 7

1. Port and directly parity-test the complete original AI auction, trade,
   RBI liquidation, power-card and turn policies; keep AI seats disabled until
   then.
2. Add source-vs-engine outcome tests for every remaining original mechanic
   and pending-action continuation; resolve every partial/unverified matrix
   item or document an accepted blocker.
3. Add an approved retention/cleanup policy for action history,
   financial/dice history, finished matches and rate-limit buckets; archives
   can still exhaust the Free-tier database over time.
4. Use a disposable local Supabase stack to run migration parsing, RLS/grant
   queries, transaction failure/rollback tests, concurrency and Edge runtime
   checks.
5. Integrate the authoritative state into the original browser game, then test
   multi-client reconnect/refresh, animation recovery, accessibility and
   mobile/desktop behavior.
6. Measure realistic concurrent play, state/view bytes, ledger growth, Realtime
   egress and Free-tier use. Current calculations are illustrative only.

No production or GitHub action is pending or authorized.
