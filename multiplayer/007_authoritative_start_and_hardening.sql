-- Phase 6C staging: guarded lobby lifecycle, atomic match creation, and
-- idempotent authoritative commits. Do not deploy without live-schema review.
begin;

with ranked_members as (
  select room_id, user_id,
    row_number() over (partition by room_id order by joined_at, user_id) - 1 as seat_number
  from public.royal_members
)
update public.royal_members members
set seat = ranked_members.seat_number
from ranked_members
where members.room_id = ranked_members.room_id
  and members.user_id = ranked_members.user_id
  and members.seat is null;

create unique index if not exists royal_members_room_seat_unique
  on public.royal_members(room_id, seat) where seat is not null;

create table if not exists public.royal_rpc_rate_limits (
  user_id uuid not null,
  scope text not null,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0),
  primary key (user_id, scope)
);
alter table public.royal_rpc_rate_limits enable row level security;
revoke all on public.royal_rpc_rate_limits from public, anon, authenticated;

create or replace function public.royal_check_rate_limit(p_user uuid, p_scope text, p_limit integer, p_window interval)
returns void language plpgsql security definer set search_path='' as $$
declare used integer;
begin
  if p_user is null or char_length(p_scope) not between 1 and 40 or p_limit < 1 then
    raise exception 'Invalid rate limit request';
  end if;
  insert into public.royal_rpc_rate_limits(user_id, scope, window_started_at, request_count)
    values(p_user, p_scope, now(), 1)
  on conflict(user_id, scope) do update set
    request_count = case
      when public.royal_rpc_rate_limits.window_started_at <= now() - p_window then 1
      else public.royal_rpc_rate_limits.request_count + 1
    end,
    window_started_at = case
      when public.royal_rpc_rate_limits.window_started_at <= now() - p_window then now()
      else public.royal_rpc_rate_limits.window_started_at
    end
  returning request_count into used;
  if used > p_limit then raise exception 'Rate limit exceeded'; end if;
end;
$$;
revoke all on function public.royal_check_rate_limit(uuid,text,integer,interval) from public,anon,authenticated;
grant execute on function public.royal_check_rate_limit(uuid,text,integer,interval) to service_role;

create table if not exists public.royal_match_history (
  room_id uuid not null references public.royal_matches(room_id) on delete cascade,
  applied_revision bigint not null check (applied_revision > 0),
  event_index smallint not null check (event_index between 0 and 255),
  event_type text not null check (event_type in ('ledger','dice')),
  event_data jsonb not null check (jsonb_typeof(event_data)='object'),
  created_at timestamptz not null default now(),
  primary key(room_id,applied_revision,event_index)
);
alter table public.royal_match_history enable row level security;
revoke all on public.royal_match_history from public, anon, authenticated;
grant select on public.royal_match_history to authenticated, service_role;
create policy royal_member_history_read on public.royal_match_history
  for select to authenticated using (public.royal_is_member(room_id));

create or replace function public.royal_create_room(player_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare room_id uuid;
declare safe_name text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  safe_name := trim(player_name);
  if safe_name is null or char_length(safe_name) not between 1 and 40
    or safe_name ~ '[<>[:cntrl:]]' then raise exception 'Invalid player name'; end if;
  perform public.royal_check_rate_limit(auth.uid(), 'create-room', 5, interval '1 minute');
  insert into public.royal_rooms(host_id, code)
    values(auth.uid(), upper(replace(gen_random_uuid()::text, '-', '')))
    returning id into room_id;
  insert into public.royal_members(room_id, user_id, display_name, seat)
    values(room_id, auth.uid(), safe_name, 0);
  return room_id;
end;
$$;

create or replace function public.royal_join_room(invite text, player_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare room public.royal_rooms%rowtype;
declare safe_name text;
declare next_seat integer;
declare human_capacity integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  safe_name := trim(player_name);
  if safe_name is null or char_length(safe_name) not between 1 and 40
    or safe_name ~ '[<>[:cntrl:]]' then raise exception 'Invalid player name'; end if;
  if upper(trim(invite)) !~ '^[A-F0-9]{32}$' then raise exception 'Invalid invitation'; end if;
  perform public.royal_check_rate_limit(auth.uid(), 'join-room', 10, interval '1 minute');
  select * into room from public.royal_rooms
    where code=upper(trim(invite)) for update;
  if room.id is null or room.status <> 'LOBBY' then raise exception 'Room is unavailable'; end if;
  human_capacity := (room.config->>'playerCount')::integer
    - jsonb_array_length(coalesce(room.config->'aiSeats', '[]'::jsonb));
  if exists(select 1 from public.royal_members where room_id=room.id and user_id=auth.uid()) then
    update public.royal_members set display_name=safe_name, connected=true, last_seen_at=now()
      where room_id=room.id and user_id=auth.uid();
    return room.id;
  end if;
  if (select count(*) from public.royal_members where room_id=room.id) >= human_capacity then
    raise exception 'Room is full';
  end if;
  select seats.seat_number into next_seat
    from generate_series(0, (room.config->>'playerCount')::integer - 1) as seats(seat_number)
    where not (coalesce(room.config->'aiSeats', '[]'::jsonb) @> to_jsonb(seats.seat_number))
      and not exists(select 1 from public.royal_members where room_id=room.id and seat=seats.seat_number)
    order by seats.seat_number limit 1;
  if next_seat is null then raise exception 'No available seat'; end if;
  insert into public.royal_members(room_id, user_id, display_name, seat)
    values(room.id, auth.uid(), safe_name, next_seat);
  update public.royal_rooms set revision=revision+1 where id=room.id;
  return room.id;
end;
$$;

create or replace function public.royal_set_ready(p_room_id uuid, p_ready boolean)
returns void language plpgsql security definer set search_path='' as $$
declare room_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform public.royal_check_rate_limit(auth.uid(), 'set-ready', 30, interval '1 minute');
  select status into room_status from public.royal_rooms where id=p_room_id for update;
  if room_status is distinct from 'LOBBY' then raise exception 'Room is not in lobby'; end if;
  if not public.royal_is_member(p_room_id) then raise exception 'Not a room member'; end if;
  update public.royal_members set ready=coalesce(p_ready,false), connected=true,last_seen_at=now()
    where room_id=p_room_id and user_id=auth.uid();
  update public.royal_rooms set revision=revision+1 where id=p_room_id;
end;
$$;

create or replace function public.royal_set_config(p_room_id uuid, p_config jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare room public.royal_rooms%rowtype;
declare ai_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform public.royal_check_rate_limit(auth.uid(), 'set-config', 10, interval '1 minute');
  select * into room from public.royal_rooms where id=p_room_id for update;
  if room.id is null or room.host_id <> auth.uid() then raise exception 'Only the host can configure the room'; end if;
  if room.status <> 'LOBBY' then raise exception 'Room is not in lobby'; end if;
  if jsonb_typeof(p_config) is distinct from 'object' then
    raise exception 'Invalid configuration';
  end if;
  if (select count(*) from jsonb_object_keys(p_config)) <> 5 then
    raise exception 'Invalid configuration';
  end if;
  if not (p_config ?& array['playerCount','startingCash','jailRentAllowed','progressiveElimination','aiSeats']) then
    raise exception 'Invalid configuration';
  end if;
  if (p_config->>'playerCount') !~ '^[2-8]$' then raise exception 'Invalid player count'; end if;
  if p_config->>'startingCash' not in ('15000','25000','40000') then raise exception 'Invalid starting cash'; end if;
  if jsonb_typeof(p_config->'jailRentAllowed') <> 'boolean'
    or jsonb_typeof(p_config->'progressiveElimination') <> 'boolean'
    or jsonb_typeof(p_config->'aiSeats') <> 'array'
  then raise exception 'Invalid rule configuration'; end if;
  if exists(select 1 from jsonb_array_elements(p_config->'aiSeats') as ai_seat(value) where jsonb_typeof(ai_seat.value) <> 'number')
    or exists(select 1 from jsonb_array_elements_text(p_config->'aiSeats') as ai_seat(value) group by ai_seat.value having count(*) > 1)
  then raise exception 'Invalid AI seats'; end if;
  ai_count := jsonb_array_length(p_config->'aiSeats');
  if ai_count > 0 then raise exception 'AI seats are not enabled until server AI execution is complete'; end if;
  if ai_count >= (p_config->>'playerCount')::integer
    or exists(select 1 from jsonb_array_elements_text(p_config->'aiSeats') as ai_seat(value)
      where ai_seat.value::integer < 0 or ai_seat.value::integer >= (p_config->>'playerCount')::integer)
    or exists(select 1 from public.royal_members m join jsonb_array_elements_text(p_config->'aiSeats') as ai_seat(value)
      on m.room_id=p_room_id and m.seat=ai_seat.value::integer)
  then raise exception 'AI seat conflicts with a human seat'; end if;
  if (select count(*) from public.royal_members where room_id=p_room_id)
    > (p_config->>'playerCount')::integer - ai_count then raise exception 'Not enough room for current members'; end if;
  update public.royal_rooms set config=p_config,revision=revision+1 where id=p_room_id;
  update public.royal_members set ready=false where room_id=p_room_id;
end;
$$;

create or replace function public.royal_leave_room(p_room_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare room public.royal_rooms%rowtype;
declare successor uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform public.royal_check_rate_limit(auth.uid(), 'leave-room', 10, interval '1 minute');
  select * into room from public.royal_rooms where id=p_room_id for update;
  if room.id is null or not public.royal_is_member(p_room_id) then raise exception 'Not a room member'; end if;
  if room.status in ('IN_MATCH','FINISHED') then
    update public.royal_members set connected=false,last_seen_at=now()
      where room_id=p_room_id and user_id=auth.uid();
    return;
  end if;
  delete from public.royal_members where room_id=p_room_id and user_id=auth.uid();
  if room.host_id=auth.uid() then
    select user_id into successor from public.royal_members
      where room_id=p_room_id order by connected desc,last_seen_at desc,joined_at,user_id limit 1;
    if successor is null then
      update public.royal_rooms set status='CLOSED',revision=revision+1 where id=p_room_id;
    else
      update public.royal_rooms set host_id=successor,revision=revision+1 where id=p_room_id;
    end if;
  else
    update public.royal_rooms set revision=revision+1 where id=p_room_id;
  end if;
end;
$$;

create or replace function public.royal_heartbeat(p_room_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.royal_is_member(p_room_id) then raise exception 'Not a room member'; end if;
  perform public.royal_check_rate_limit(auth.uid(), 'heartbeat', 60, interval '1 minute');
  update public.royal_members set connected=true,last_seen_at=now()
    where room_id=p_room_id and user_id=auth.uid();
end;
$$;

create or replace function public.royal_create_room_from_edge(p_actor_id uuid, player_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_room_id uuid;
declare safe_name text;
begin
  if auth.uid() is not null or p_actor_id is null then raise exception 'Trusted Edge identity required'; end if;
  safe_name := trim(player_name);
  if safe_name is null or char_length(safe_name) not between 1 and 40
    or safe_name ~ '[<>[:cntrl:]]' then raise exception 'Invalid player name'; end if;
  perform public.royal_check_rate_limit(p_actor_id,'create-room',5,interval '1 minute');
  insert into public.royal_rooms(host_id,code)
    values(p_actor_id,upper(replace(gen_random_uuid()::text,'-','')))
    returning id into new_room_id;
  insert into public.royal_members(room_id,user_id,display_name,seat)
    values(new_room_id,p_actor_id,safe_name,0);
  return new_room_id;
end;
$$;

create or replace function public.royal_join_room_from_edge(p_actor_id uuid, invite text, player_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare room public.royal_rooms%rowtype;
declare safe_name text;
declare next_seat integer;
declare human_capacity integer;
begin
  if auth.uid() is not null or p_actor_id is null then raise exception 'Trusted Edge identity required'; end if;
  safe_name := trim(player_name);
  if safe_name is null or char_length(safe_name) not between 1 and 40
    or safe_name ~ '[<>[:cntrl:]]' then raise exception 'Invalid player name'; end if;
  if upper(trim(invite)) !~ '^[A-F0-9]{32}$' then raise exception 'Invalid invitation'; end if;
  perform public.royal_check_rate_limit(p_actor_id,'join-room',10,interval '1 minute');
  select * into room from public.royal_rooms where code=upper(trim(invite)) for update;
  if room.id is null or room.status <> 'LOBBY' then raise exception 'Room is unavailable'; end if;
  if exists(select 1 from public.royal_members where room_id=room.id and user_id=p_actor_id) then
    update public.royal_members set display_name=safe_name,connected=true,last_seen_at=now()
      where room_id=room.id and user_id=p_actor_id;
    return room.id;
  end if;
  human_capacity := (room.config->>'playerCount')::integer
    - jsonb_array_length(coalesce(room.config->'aiSeats','[]'::jsonb));
  if (select count(*) from public.royal_members where room_id=room.id) >= human_capacity then
    raise exception 'Room is full';
  end if;
  select seats.seat_number into next_seat
    from generate_series(0,(room.config->>'playerCount')::integer-1) as seats(seat_number)
    where not (coalesce(room.config->'aiSeats','[]'::jsonb) @> to_jsonb(seats.seat_number))
      and not exists(select 1 from public.royal_members where room_id=room.id and seat=seats.seat_number)
    order by seats.seat_number limit 1;
  if next_seat is null then raise exception 'No available seat'; end if;
  insert into public.royal_members(room_id,user_id,display_name,seat)
    values(room.id,p_actor_id,safe_name,next_seat);
  update public.royal_rooms set revision=revision+1 where id=room.id;
  return room.id;
end;
$$;

create or replace function public.royal_start_authoritative_match(
  p_room_id uuid, p_host_id uuid, p_private_state jsonb, p_player_views jsonb
)
returns bigint language plpgsql security definer set search_path='' as $$
declare room public.royal_rooms%rowtype;
declare member_total integer;
declare view_total integer;
declare player_total integer;
begin
  if auth.uid() is not null then raise exception 'Direct match initialization is restricted'; end if;
  if p_host_id is null or jsonb_typeof(p_private_state) is distinct from 'object'
    or jsonb_typeof(p_player_views) is distinct from 'array'
    or jsonb_typeof(p_private_state->'players') is distinct from 'array'
    or p_private_state->>'status' is distinct from 'IN_MATCH'
    or p_private_state->>'version' is distinct from '1'
    or (p_private_state->>'revision')::bigint is distinct from 0
    or octet_length(p_private_state::text) > 262144 or octet_length(p_player_views::text) > 262144
  then raise exception 'Invalid match initialization'; end if;
  select * into room from public.royal_rooms where id=p_room_id for update;
  if room.id is null or room.status <> 'LOBBY' or room.host_id <> p_host_id then raise exception 'Room cannot be started'; end if;
  perform public.royal_check_rate_limit(p_host_id,'start-match',5,interval '1 minute');
  select count(*) into member_total from public.royal_members where room_id=p_room_id;
  if jsonb_array_length(coalesce(room.config->'aiSeats','[]'::jsonb)) > 0
    then raise exception 'AI seats are not enabled'; end if;
  if member_total <> (room.config->>'playerCount')::integer
      - jsonb_array_length(coalesce(room.config->'aiSeats','[]'::jsonb))
    or exists(select 1 from public.royal_members where room_id=p_room_id and not ready)
  then raise exception 'Room is not ready'; end if;
  if exists(select 1 from public.royal_members where room_id=p_room_id and seat is null)
    or (select count(distinct seat) from public.royal_members where room_id=p_room_id) <> member_total
  then raise exception 'Room seats are invalid'; end if;
  if p_private_state->>'rulesVersion' <> 'royal-original-v1'
    or p_private_state->'config'->>'startingCash' <> room.config->>'startingCash'
    or p_private_state->'config'->>'jailRentAllowed' <> room.config->>'jailRentAllowed'
    or p_private_state->'config'->>'progressiveElimination' <> room.config->>'progressiveElimination'
  then raise exception 'Match rules do not match lobby configuration'; end if;
  select jsonb_array_length(p_private_state->'players') into player_total;
  if player_total <> (room.config->>'playerCount')::integer
    or player_total <> member_total + jsonb_array_length(coalesce(room.config->'aiSeats','[]'::jsonb))
  then raise exception 'Invalid player roster'; end if;
  if exists(select 1 from public.royal_members m where m.room_id=p_room_id
    and not exists(select 1 from jsonb_array_elements(p_private_state->'players') as players(value)
      where players.value->>'id'=m.user_id::text and (players.value->>'seat')::integer=m.seat and players.value->>'isAI'='false'))
  then raise exception 'Match membership does not match room'; end if;
  if exists(select 1 from jsonb_array_elements_text(coalesce(room.config->'aiSeats','[]'::jsonb)) as ai_seat(value)
      where not exists(select 1 from jsonb_array_elements(p_private_state->'players') as players(value)
        where players.value->>'id'='ai:'||ai_seat.value and (players.value->>'seat')::integer=ai_seat.value::integer and players.value->>'isAI'='true'))
    or exists(select 1 from jsonb_array_elements(p_private_state->'players') as players(value)
      where players.value->>'isAI'='true' and not (coalesce(room.config->'aiSeats','[]'::jsonb) @> to_jsonb((players.value->>'seat')::integer)))
  then raise exception 'AI seats do not match lobby configuration'; end if;
  if jsonb_array_length(p_player_views) <> member_total then raise exception 'Invalid player views'; end if;
  if exists(select 1 from jsonb_array_elements(p_player_views) as views(value)
      where not exists(select 1 from public.royal_members m where m.room_id=p_room_id and m.user_id=(views.value->>'userId')::uuid))
    or (select count(distinct views.value->>'userId') from jsonb_array_elements(p_player_views) as views(value)) <> member_total
  then raise exception 'Player view membership mismatch'; end if;
  if exists(select 1 from public.royal_matches where room_id=p_room_id) then raise exception 'Match already exists'; end if;
  insert into public.royal_matches(room_id,revision,rules_version,private_state)
    values(p_room_id,0,p_private_state->>'rulesVersion',p_private_state);
  insert into public.royal_player_views(room_id,user_id,revision,view_state)
    select p_room_id,(views.value->>'userId')::uuid,0,views.value->'view'
    from jsonb_array_elements(p_player_views) as views(value);
  update public.royal_rooms set status='IN_MATCH',revision=revision+1 where id=p_room_id;
  return 0;
end;
$$;

alter table public.royal_match_actions add column if not exists result jsonb not null default '{}'::jsonb;

revoke all on public.royal_matches,public.royal_match_actions from public,anon,authenticated;
grant select on public.royal_rooms,public.royal_members,public.royal_matches,public.royal_match_actions to service_role;

do $$
begin
  if not exists(select 1 from pg_publication where pubname='supabase_realtime') then
    raise exception 'The Supabase Realtime publication is required';
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='royal_rooms') then
    execute 'alter publication supabase_realtime add table public.royal_rooms';
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='royal_members') then
    execute 'alter publication supabase_realtime add table public.royal_members';
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='royal_player_views') then
    execute 'alter publication supabase_realtime add table public.royal_player_views';
  end if;
end;
$$;

create or replace function public.royal_commit_authoritative_transition(
  p_room_id uuid, p_actor_id uuid, p_action_id uuid, p_expected_revision bigint,
  p_action_type text, p_payload jsonb, p_private_state jsonb, p_player_views jsonb,
  p_history_entries jsonb, p_result jsonb
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare match_row public.royal_matches%rowtype;
declare old_action public.royal_match_actions%rowtype;
declare next_revision bigint;
declare member_total integer;
declare view_total integer;
declare distinct_views integer;
declare entry jsonb;
declare history_index integer := 0;
begin
  if auth.uid() is not null then raise exception 'Direct authoritative transition is restricted'; end if;
  if p_actor_id is null or p_action_id is null or p_expected_revision is null or p_expected_revision < 0
    or p_action_type is null or char_length(p_action_type) not between 1 and 80
    or jsonb_typeof(p_payload) is distinct from 'object'
    or jsonb_typeof(p_private_state) is distinct from 'object'
    or jsonb_typeof(p_player_views) is distinct from 'array'
    or jsonb_typeof(p_history_entries) is distinct from 'array'
    or jsonb_typeof(p_result) is distinct from 'object'
    or octet_length(p_payload::text) > 2048 or octet_length(p_private_state::text) > 262144
    or octet_length(p_player_views::text) > 262144
    or octet_length(p_history_entries::text) > 65536
    or jsonb_array_length(p_history_entries) > 256
    or jsonb_typeof(p_private_state->'ledger') is distinct from 'array'
    or jsonb_typeof(p_private_state->'rollAuditLog') is distinct from 'array'
    or jsonb_array_length(p_private_state->'ledger') > 100
    or jsonb_array_length(p_private_state->'rollAuditLog') > 100
  then raise exception 'Invalid authoritative action'; end if;
  select * into match_row from public.royal_matches where room_id=p_room_id for update;
  if match_row.room_id is null then raise exception 'Match not found'; end if;
  if p_private_state->>'status' is distinct from 'IN_MATCH'
    and p_private_state->>'status' is distinct from 'FINISHED'
  then raise exception 'Invalid match status'; end if;
  if not exists(select 1 from public.royal_members where room_id=p_room_id and user_id=p_actor_id)
    then raise exception 'Actor is not a room member'; end if;
  select * into old_action from public.royal_match_actions where room_id=p_room_id and action_id=p_action_id;
  if old_action.room_id is not null then
    if old_action.actor_id <> p_actor_id or old_action.action_type <> p_action_type
      or old_action.payload <> p_payload or old_action.expected_revision <> p_expected_revision
    then raise exception 'Conflicting duplicate action'; end if;
    if old_action.result = '{}'::jsonb then raise exception 'Committed action result unavailable'; end if;
    return old_action.result;
  end if;
  if not exists(select 1 from public.royal_rooms where id=p_room_id and status='IN_MATCH')
    then raise exception 'Match is not active'; end if;
  perform public.royal_check_rate_limit(p_actor_id,'match-action',60,interval '1 minute');
  if match_row.revision <> p_expected_revision then raise exception 'Stale revision'; end if;
  next_revision := match_row.revision + 1;
  if (p_private_state->>'revision')::bigint is distinct from next_revision then raise exception 'Invalid transition revision'; end if;
  select count(*) into member_total from public.royal_members where room_id=p_room_id;
  select count(*), count(distinct views.value->>'userId') into view_total, distinct_views
    from jsonb_array_elements(p_player_views) as views(value);
  if view_total <> member_total or distinct_views <> member_total or exists(
    select 1 from jsonb_array_elements(p_player_views) as views(value)
    where not exists(select 1 from public.royal_members m
      where m.room_id=p_room_id and m.user_id=(views.value->>'userId')::uuid)
  ) then raise exception 'Player views do not match membership'; end if;
  if (p_result->>'revision')::bigint <> next_revision
    or p_result->>'actionId' <> p_action_id::text
    or p_result->>'actionType' <> p_action_type
  then raise exception 'Invalid action result'; end if;
  update public.royal_matches set revision=next_revision,private_state=p_private_state,updated_at=now()
    where room_id=p_room_id;
  insert into public.royal_match_actions(room_id,action_id,actor_id,expected_revision,action_type,payload,applied_revision,result)
    values(p_room_id,p_action_id,p_actor_id,p_expected_revision,p_action_type,p_payload,next_revision,p_result);
  for entry in select views.value from jsonb_array_elements(p_player_views) as views(value)
  loop
    insert into public.royal_player_views(room_id,user_id,revision,view_state)
      values(p_room_id,(entry->>'userId')::uuid,next_revision,entry->'view')
    on conflict(room_id,user_id) do update set revision=excluded.revision,view_state=excluded.view_state;
  end loop;
  for entry in select history.value from jsonb_array_elements(p_history_entries) as history(value)
  loop
    if jsonb_typeof(entry) is distinct from 'object'
      or (entry->>'eventType' is distinct from 'ledger' and entry->>'eventType' is distinct from 'dice')
      or jsonb_typeof(entry->'eventData') is distinct from 'object'
    then raise exception 'Invalid match history entry'; end if;
    insert into public.royal_match_history(room_id,applied_revision,event_index,event_type,event_data)
      values(p_room_id,next_revision,history_index::smallint,entry->>'eventType',entry->'eventData');
    history_index := history_index + 1;
  end loop;
  update public.royal_rooms
    set revision=revision+1,
        status=case when p_private_state->>'status'='FINISHED' then 'FINISHED' else status end
    where id=p_room_id;
  return p_result;
end;
$$;

revoke all on function public.royal_start_authoritative_match(uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.royal_start_authoritative_match(uuid,uuid,jsonb,jsonb) to service_role;
revoke all on function public.royal_commit_authoritative_transition(uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.royal_commit_authoritative_transition(uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb,jsonb) to service_role;
revoke all on function public.royal_apply_authoritative_transition(uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb) from service_role;
revoke all on function public.royal_create_room(text),public.royal_join_room(text,text) from public,anon,authenticated;
revoke all on function public.royal_create_room_from_edge(uuid,text),public.royal_join_room_from_edge(uuid,text,text) from public,anon,authenticated;
grant execute on function public.royal_create_room_from_edge(uuid,text),public.royal_join_room_from_edge(uuid,text,text) to service_role;
revoke all on function public.royal_create_room(text),public.royal_join_room(text,text),
  public.royal_set_ready(uuid,boolean),public.royal_set_config(uuid,jsonb),
  public.royal_leave_room(uuid),public.royal_heartbeat(uuid) from public;
grant execute on function public.royal_set_ready(uuid,boolean),public.royal_set_config(uuid,jsonb),
  public.royal_leave_room(uuid),public.royal_heartbeat(uuid) to authenticated;
commit;
