-- Staging only: private action ledger for a future authoritative game engine.
-- Requires 002_match_state.sql. No client insert/update/delete or read access.
begin;
create table public.royal_match_actions (
 room_id uuid not null references public.royal_matches(room_id) on delete cascade,
 action_id uuid not null,
 actor_id uuid not null,
 expected_revision bigint not null check(expected_revision>=0),
 action_type text not null check(char_length(action_type) between 1 and 80),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 applied_revision bigint not null check(applied_revision=expected_revision+1),
 created_at timestamptz not null default now(),
 primary key(room_id,action_id),
 unique(room_id,applied_revision)
);
alter table public.royal_match_actions enable row level security;
revoke all on public.royal_match_actions from public,anon,authenticated;
-- Future trusted engine must atomically lock match row, check membership and
-- turn/phase permissions, validate original rules, update state and private views,
-- and insert ledger record. Duplicate IDs must match original actor and payload.
-- No action submission RPC until authoritative validation exists.
commit;
