-- Phase 4 staging schema. Do not deploy until reviewed.
-- No client write privileges: a future authoritative rules engine must validate
-- actions and publish player-specific views. Never store sealed bids in public views.
begin;
create table public.royal_matches (
 room_id uuid primary key references public.royal_rooms(id) on delete cascade,
 revision bigint not null default 0 check(revision>=0),
 rules_version text not null,
 private_state jsonb not null check(jsonb_typeof(private_state)='object'),
 updated_at timestamptz not null default now()
);
create table public.royal_player_views (
 room_id uuid not null references public.royal_matches(room_id) on delete cascade,
 user_id uuid not null,
 revision bigint not null check(revision>=0),
 view_state jsonb not null check(jsonb_typeof(view_state)='object'),
 primary key(room_id,user_id),
 foreign key(room_id,user_id) references public.royal_members(room_id,user_id) on delete cascade
);
alter table public.royal_matches enable row level security;
alter table public.royal_player_views enable row level security;
revoke all on public.royal_matches,public.royal_player_views from public,anon,authenticated;
grant select on public.royal_player_views to authenticated;
create policy royal_own_view on public.royal_player_views for select to authenticated
using(user_id=auth.uid() and public.royal_is_member(room_id));
-- Deliberately no client mutation RPC. Server-side rule validation is a prerequisite.
commit;
