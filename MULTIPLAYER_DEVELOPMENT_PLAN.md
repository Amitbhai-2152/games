# भारतीय व्यापारी — Multiplayer Development Plan

## Current gate

**Phase 6C is not complete. Do not start Phase 7 or deploy this implementation.**
The original game remains the source of truth in
`bharatiya_vyapari_FINAL (2).html`. The authoritative engine, SQL migrations,
and Edge Function are local staged work only. The original HTML and single-
player implementation have not been changed.

Current branch is `feature/royal-multiplayer`. PR #14 remains unmerged. No
database migration, Edge Function, production configuration, push, or merge
was performed.

## Source audit and preservation strategy

The original game is a monolithic browser application. It owns the rules,
visual state, timers, asynchronous modals, save/resume, and AI policy in shared
global state. Rule transitions therefore cannot safely be replaced by a new
multiplayer implementation based on assumptions.

The local multiplayer engine is a server-oriented port, not a complete
extraction of the original engine. Its direct comparisons currently cover
board/chart/schedule data, selected rent outcomes, selected trade outcomes,
and creditor-bankruptcy transfers. See `RULE_PARITY_MATRIX.md` for each
mechanic and its evidence. A passing original-game suite is not proof of
multiplayer parity.

Single-player preservation approach:

1. Keep the original HTML and IndexedDB code unchanged.
2. Continue running the complete original regression suite after multiplayer
   changes.
3. Integrate multiplayer as a distinct UI/state path only after authoritative
   rule parity and browser integration are complete.
4. Use server commits to drive animations; never use animation timers to
   decide game outcomes.

## Architecture currently staged

- Supabase Auth verifies the request identity. The Edge Function derives the
  actor from `auth.getUser()` and ignores request-supplied actor IDs, state
  snapshots, and random outcomes.
- The Edge Function reads the private match row, applies a transition through
  `multiplayer/engine.mjs` with server RNG, builds one private view per member,
  then calls a service-role-only SQL RPC.
- The SQL RPC locks the match row, checks duplicate action identity/payload
  and expected revision, then atomically writes the private state, action
  ledger, bounded financial/dice histories, player views and room revision. A
  finished state also marks the room finished.
- The action ledger is the durable idempotency record. The in-memory engine
  retains at most 128 recent action entries, 100 financial ledger entries and
  100 dice-audit entries. Older financial/dice history is archived in a
  member-readable, non-Realtime table in the same SQL transaction.
- Room creation and joining route through the authenticated Edge Function. It
  derives a pseudonymous IP bucket from the Supabase gateway's
  `x-forwarded-for` value using HMAC; raw addresses are not stored. The SQL
  rate-limit RPC enforces per-IP and per-user limits. Migration 007 revokes
  direct client execution of the old create/join RPCs.
- RLS and grants are intended to keep clients from reading private match state
  or the action ledger and from writing authoritative tables. The separate
  financial/dice history is member-readable. Player views are row-per-user;
  sealed bids and opponents' power cards are redacted.
- Realtime is only for notifications/views; the original gameplay UI is not
  connected to the authoritative state yet.
- The Edge Function is a trusted server component. PostgreSQL atomically
  commits its transition but does not independently re-run JavaScript game
  rules. The service-role key must never be exposed to browser code.

This is a staged architecture, not a verified security boundary: SQL parsing,
database role/RLS behavior, transaction rollback, Edge runtime imports and
Realtime delivery have not been exercised against a local or remote Supabase
instance.

## Phase status and remaining work

### Phase 5A — repository and engine audit

Completed earlier: identified state, rule-mutating functions, RNG, timers,
browser persistence, AI, private state and existing multiplayer SQL/client.
The audit is maintained in this plan and the parity matrix.

### Phase 5B — baseline regression

Completed: existing original-game regression tests and additional
rule-preservation tests run unchanged against the HTML source. The original
game file remains unmodified.

### Phase 6B/6C — authoritative engine and backend hardening

Local pieces staged:

- Engine transitions for core gameplay, finance, cards, events, auctions,
  trades, RBI, bankruptcy and victory.
- Lobby configuration/readiness and host lifecycle controls.
- Authenticated match start and server-authoritative action function.
- Revision locking, idempotency, per-player views, payload bounds and rate
  limits.
- Local parity/security tests and updated parity matrix.

Acceptance remains blocked by:

1. **AI parity:** complete source AI auction, trade, RBI-liquidation,
   power-card and turn execution are not in the authoritative engine. AI seats
   are disabled rather than represented by a simplified substitute.
2. **Rule parity:** many action sequences still lack direct source-vs-engine
   outcome comparisons. The matrix marks these precisely.
3. **Integration:** no local Supabase/psql/Docker/Deno toolchain is available
   in the current environment. No SQL parsing, live transaction-failure test,
   Edge runtime check, RLS verification, browser multiplayer or Realtime test
   has run.
4. **Gameplay UI:** `multiplayer/client.js` and `multiplayer/index.html` are
   lobby-focused; authoritative gameplay is not integrated into the original
   board UI.
5. **Lifecycle/storage:** no approved retention/cleanup policy exists for the
   action ledger, history archive, finished matches and rate-limit buckets.
   Historical state no longer consumes the match JSONB limit, but unbounded
   archive growth can exhaust the database.
6. **IP boundary:** per-IP limits depend on the deployed Supabase gateway's
   forwarded-client-IP behavior; verify it in local Edge integration before
   relying on the header. Distributed proxies can still evade an IP limit.
7. **Free-tier capacity:** estimates below are scenario calculations, not
   measurement or a guarantee. No expected concurrent-user target was
   supplied.

### Phase 7 — synchronization (not started)

After Phase 6 acceptance: connect the original UI to authoritative views,
subscribe to per-player state, reconcile revisions after refresh/disconnect,
and make animations presentation-only.

### Phase 8 — premium UI (not started)

Integrate lobby entry without changing single-player flow; implement
responsive roster/configuration/status UI, turn notifications, accessible
controls, reduced-motion behavior and synchronized gameplay animations.

### Phase 9/10 — reliability, security and final verification (not accepted)

Run database-backed tests, concurrent clients, forged/stale/duplicate requests,
confidential bid checks, disconnect/refresh recovery, mobile/desktop, and
usage/performance tests on a disposable project before considering deployment.

## Migration and local test preparation

### Migration order

For a **disposable isolated test project only**, inspect migration history and
apply missing migrations in this order:

1. `multiplayer/001_lobby.sql`
2. `multiplayer/002_match_state.sql`
3. `multiplayer/003_action_ledger.sql`
4. `multiplayer/004_lobby_controls.sql`
5. `multiplayer/006_authoritative_submission.sql`
6. `multiplayer/007_authoritative_start_and_hardening.sql`

`005` is intentionally absent: a partial `005_authoritative_rpc.sql` draft was
removed before the current submission design. The local dependency chain has
no reference to it; no required migration is currently known to be missing.
Migration history and the actual remote schema have not been inspected, so
this is not evidence that a previously deployed database is compatible.

`007` assumes tables/columns/functions from `001`–`006`, adds rate-limit and
history tables, replaces lobby RPCs with Edge-only create/join operations,
installs start/commit RPCs, changes privileges and adds only safe lobby/view
tables to the Realtime publication. Do not rerun
`001` on a database where it was already applied. Before any future deployment,
compare `supabase_migrations.schema_migrations`, `pg_get_functiondef`, table
columns, RLS policies, grants and publication membership to the checked-in
files. No deployment is authorized here.

For the dedicated hosted development project, timestamped CLI copies are
staged under `supabase/migrations` (`20261225000100` baseline, then `002`,
`003`, `004`, `006`, `007`). The baseline copy preserves the manually applied
`001` SQL; after schema equivalence is verified, reconcile its version as
applied with `supabase migration repair` before using `supabase db push
--dry-run`. Baseline repair changes remote migration metadata and has not been
run. Table/function existence and RLS enablement alone do not prove schema
equivalence; inspect column types, constraints, function definitions and
policies first. No remote dry run or migration deployment has been performed.

### Local test procedure

1. Use a disposable local Supabase project/database; never point the local
   workflow at production.
2. Install/start Supabase CLI and Docker only in an environment where they are
   approved and available. The current environment has no `supabase`, `psql`,
   Docker or Deno executable.
3. Apply the ordered migrations to the disposable database after inspecting
   the migration log; do not use a destructive reset on any shared database.
4. Serve the function locally with JWT verification enabled and set the
   environment variables below. Use test users and synthetic game data.
5. Exercise start/action/retry/stale revision/concurrent requests, SQL
   rollback, unauthorized access, RLS, private views and reconnect.
6. Keep these results separate from Node-only tests; static source assertions
   are not SQL or integration tests.

### Edge Function environment

Required server-side values:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — server secret only; never put in
  `multiplayer/client.js`, HTML, public config or logs.
- `ROYAL_ALLOWED_ORIGINS` — comma-separated exact browser origins.
- `ROYAL_RATE_LIMIT_SECRET` — random high-entropy secret of at least 32
  characters for HMAC pseudonyms; do not reuse a Supabase key.

`supabase/config.toml` currently sets `verify_jwt = true` for `royal-action`.
Supabase's [Edge Function location example](https://github.com/supabase/supabase/tree/master/examples/edge-functions/supabase/functions/location)
uses the first `x-forwarded-for` value for the client address; verify this
header behavior in the project's gateway/local integration before deployment.
This config and the relative `.mjs` import have not been checked by Deno or the
Supabase CLI.

### Read-only security verification queries

Run only against the disposable test database after migrations:

```sql
select relname, relrowsecurity
from pg_class
where relname in ('royal_rooms','royal_members','royal_matches',
                  'royal_player_views','royal_match_actions',
                  'royal_match_history','royal_rpc_rate_limits');

select routine_name, security_type, external_language
from information_schema.routines
where routine_schema='public' and routine_name like 'royal_%'
order by routine_name;

select has_function_privilege('authenticated',
  'public.royal_commit_authoritative_transition(uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb,jsonb)',
  'EXECUTE') as authenticated_can_commit,
       has_function_privilege('service_role',
  'public.royal_commit_authoritative_transition(uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb,jsonb)',
  'EXECUTE') as service_role_can_commit;

select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema='public'
  and table_name in ('royal_matches','royal_player_views','royal_match_actions',
                     'royal_match_history','royal_rpc_rate_limits')
order by table_name,grantee,privilege_type;

select pubname, schemaname, tablename
from pg_publication_tables
where pubname='supabase_realtime' and schemaname='public'
  and tablename in ('royal_rooms','royal_members','royal_player_views',
                    'royal_matches','royal_match_actions','royal_match_history');
```

Inspect `pg_get_functiondef` for every `SECURITY DEFINER` function and confirm
fixed `search_path`, expected actor/host checks and execution grants. Confirm
`royal_matches`, `royal_match_actions` and `royal_match_history` are not published to Realtime. Query
results have not been obtained in this session.

### Rollback and recovery

- No down migration is provided. Do not drop tables, truncate data, or revert
  a shared/production database as a rollback.
- For local validation, discard only the disposable test project and recreate
  it from the reviewed migration sequence.
- If a future authorized test deployment fails, stop the function, preserve
  logs/state, and restore the test project from a verified backup/snapshot or
  rebuild that disposable project. Test restoration before resuming.
- Any production rollback requires a separately reviewed reverse migration,
  verified backup and explicit approval. No production action is authorized
  by this plan.

## Free-tier scenario estimate (unverified)

Supabase's [published Free plan](https://supabase.com/pricing) lists 50,000
monthly active users, 500 MB database, 5 GB egress, 5 GB cached egress and
inactivity pausing after one week. These are platform quotas, not a guarantee
that this design fits.

Illustrative load only: **20 matches/day × 100 committed actions/match =
2,000 actions/day**, or about **60,000 action rows/month**. At an assumed
average 2 KiB per action row including payload/result/index overhead, that is
about **117 MiB/month**. If each action also emits one 2 KiB financial/dice
history row, the archive adds another **117 MiB/month**. This excludes match
state, private views, room data, rate-limit buckets, database overhead and
retained prior months. With no retention/cleanup policy, this could consume a
500 MiB database in a few months. Actual row size and usage must be measured.

Realtime egress may also dominate: if each of four player views averages
10–50 KiB and all four are refreshed per action, 2,000 actions/day yields
roughly 2.4–12 GB/month of view traffic before other egress. This is a
conservative hypothetical; actual subscription filters and Supabase accounting
must be measured. Current gameplay UI does not yet consume these views.

Conclusion: a small, low-activity trial may fit, but the current code cannot
confirm intended usage or sustained Free-tier operation. Add retention,
measure payload sizes/egress, define concurrency/turn assumptions and run a
load test before making that claim.

## Risks and acceptance criteria

- Do not declare parity while any original rule is missing, partial or
  unverified, particularly AI, pending-action continuations and special
  interactions.
- Do not start Phase 7 until each source-derived behavior has a direct parity
  test or a documented exact blocker accepted by the owner.
- Do not enable AI seats until original decision functions are ported and
  tested, with server-controlled scheduling, idempotency and bounded recovery.
- Do not deploy until database integration verifies RLS, grants, transaction
  atomicity, duplicate retries, stale-state rejection, private views and
  migration compatibility.
- Preserve all original economics, probabilities, restrictions, AI policy and
  single-player behavior; no simplified replacement rules are acceptable.
- No deployment, production change, push or merge without separate approval.
