-- Additive staged migration. Never apply until integration acceptance passes.
begin;
alter table public.royal_members add column seat_player_id uuid;
create unique index royal_members_stable_seat_unique on public.royal_members(room_id,(coalesce(seat_player_id,user_id)));
create table public.royal_seat_recovery_keys (
  room_id uuid not null references public.royal_rooms(id) on delete cascade,
  player_id uuid not null,
  key_hash text not null check(key_hash ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz not null default now(),
  primary key(room_id,player_id),
  unique(room_id,key_hash)
);
alter table public.royal_seat_recovery_keys enable row level security;
revoke all on public.royal_seat_recovery_keys from public,anon,authenticated;
grant select,insert,update,delete on public.royal_seat_recovery_keys to service_role;

create function public.royal_register_seat_recovery(p_room_id uuid,p_actor_id uuid,p_key_hash text)
returns void language plpgsql security definer set search_path='' as $$
declare member public.royal_members%rowtype;
begin
  if auth.uid() is not null or p_actor_id is null or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid recovery request'; end if;
  -- Same lock order as authoritative commits; serialize registration and transfer.
  perform 1 from public.royal_matches where room_id=p_room_id for update;
  if not found then raise exception 'Match unavailable'; end if;
  if not exists(select 1 from public.royal_rooms where id=p_room_id and status='IN_MATCH') then raise exception 'Match unavailable'; end if;
  select * into member from public.royal_members where room_id=p_room_id and user_id=p_actor_id for update;
  if not found then raise exception 'Match unavailable'; end if;
  insert into public.royal_seat_recovery_keys(room_id,player_id,key_hash)
    values(p_room_id,coalesce(member.seat_player_id,member.user_id),p_key_hash)
    on conflict(room_id,player_id) do update set key_hash=excluded.key_hash,updated_at=now();
end;
$$;
revoke all on function public.royal_register_seat_recovery(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.royal_register_seat_recovery(uuid,uuid,text) to service_role;

create function public.royal_apply_seat_control(
  p_room_id uuid,p_actor_id uuid,p_target_id uuid,p_kind text,p_old_hash text,p_next_hash text,
  p_expected_revision bigint,p_private_state jsonb,p_player_views jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.royal_matches%rowtype;
declare r public.royal_rooms%rowtype;
declare target public.royal_members%rowtype;
declare key_row public.royal_seat_recovery_keys%rowtype;
declare player_index integer;
declare current_player jsonb;
declare desired_ai boolean;
declare expected_state jsonb;
declare action_id uuid := gen_random_uuid();
declare action_type text;
begin
  if auth.uid() is not null or p_actor_id is null or p_target_id is null or p_expected_revision is null
    or p_kind is null or p_kind not in ('claim','takeover','resume') then raise exception 'Invalid seat control'; end if;
  select * into m from public.royal_matches where room_id=p_room_id for update;
  if not found or m.revision is distinct from p_expected_revision then raise exception 'Stale revision'; end if;
  select * into r from public.royal_rooms where id=p_room_id for update;
  if not found or r.status is distinct from 'IN_MATCH' or m.private_state->>'status' is distinct from 'IN_MATCH' then raise exception 'Match unavailable'; end if;
  select * into target from public.royal_members
    where room_id=p_room_id and coalesce(seat_player_id,user_id)=p_target_id for update;
  if not found then raise exception 'Seat unavailable'; end if;
  select (elem.ordinality-1)::integer into player_index
    from jsonb_array_elements(m.private_state->'players') with ordinality as elem(value,ordinality)
    where elem.value->>'id'=p_target_id::text;
  if player_index is null then raise exception 'Seat unavailable'; end if;
  current_player := m.private_state->'players'->player_index;
  desired_ai := p_kind='takeover';
  if p_kind='claim' then
    if p_old_hash is null or p_next_hash is null or p_old_hash !~ '^[0-9a-f]{64}$'
      or p_next_hash !~ '^[0-9a-f]{64}$' or p_old_hash=p_next_hash then raise exception 'Recovery unavailable'; end if;
    select * into key_row from public.royal_seat_recovery_keys
      where room_id=p_room_id and player_id=p_target_id for update;
    if not found or key_row.key_hash is distinct from p_old_hash then raise exception 'Recovery unavailable'; end if;
    if exists(select 1 from public.royal_members where room_id=p_room_id and user_id=p_actor_id and user_id<>target.user_id)
      then raise exception 'Recovery unavailable'; end if;
    -- Deleting the former membership cascades deletion of its private view.
    -- The existing commit RPC creates the replacement private view atomically.
    if target.user_id<>p_actor_id then
      delete from public.royal_members where room_id=p_room_id and user_id=target.user_id;
      insert into public.royal_members(room_id,user_id,seat_player_id,display_name,joined_at,seat,ready,connected,last_seen_at)
      values(p_room_id,p_actor_id,p_target_id,target.display_name,target.joined_at,target.seat,target.ready,true,now());
      update public.royal_rooms set host_id=p_actor_id where id=p_room_id and host_id=target.user_id;
    else
      update public.royal_members set connected=true,last_seen_at=now() where room_id=p_room_id and user_id=p_actor_id;
    end if;
    update public.royal_seat_recovery_keys set key_hash=p_next_hash,updated_at=now()
      where room_id=p_room_id and player_id=p_target_id;
    action_type := 'RECOVER_SEAT';
  elsif p_kind='takeover' then
    if r.host_id is distinct from p_actor_id or target.user_id=p_actor_id
      or target.last_seen_at > now()-interval '2 minutes'
      or current_player->>'isAI' is distinct from 'false'
      or current_player->>'bankrupt' is distinct from 'false'
      or m.private_state->>'phase' not in ('PRE_ROLL','POST_ROLL','ACTION_DECISION')
      or (m.private_state->>'currentPlayerIndex')::integer is distinct from player_index
      then raise exception 'Takeover not permitted'; end if;
    action_type := 'TEMPORARY_AI_TAKEOVER';
  else
    if target.user_id is distinct from p_actor_id or current_player->>'isAI' is distinct from 'true'
      then raise exception 'Seat unavailable'; end if;
    update public.royal_members set connected=true,last_seen_at=now() where room_id=p_room_id and user_id=p_actor_id;
    action_type := 'RESUME_HUMAN_SEAT';
  end if;
  -- The service may change exactly the mode flag and revision, never money,
  -- ownership, action history, cards, turn or phase during a controller transfer.
  expected_state := jsonb_set(jsonb_set(m.private_state,'{revision}',to_jsonb(m.revision+1)),
    array['players',player_index::text,'isAI'],to_jsonb(desired_ai));
  if p_private_state is distinct from expected_state then raise exception 'Invalid seat state transition'; end if;
  return public.royal_commit_authoritative_transition(p_room_id,p_actor_id,action_id,p_expected_revision,action_type,
    jsonb_build_object('playerId',p_target_id),p_private_state,p_player_views,'[]'::jsonb,
    jsonb_build_object('revision',p_expected_revision+1,'actionId',action_id,'actionType',action_type));
end;
$$;
revoke all on function public.royal_apply_seat_control(uuid,uuid,uuid,text,text,text,bigint,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.royal_apply_seat_control(uuid,uuid,uuid,text,text,text,bigint,jsonb,jsonb) to service_role;
-- Bind every ordinary action to the controller mapping observed by the Edge;
-- an account transferred/reassigned between read and commit cannot act as its former seat.
create function public.royal_commit_controlled_transition(
  p_room_id uuid,p_actor_id uuid,p_player_id uuid,p_action_id uuid,p_expected_revision bigint,
  p_action_type text,p_payload jsonb,p_private_state jsonb,p_player_views jsonb,p_history_entries jsonb,p_result jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null or p_actor_id is null or p_player_id is null then raise exception 'Invalid controller'; end if;
  perform 1 from public.royal_matches where room_id=p_room_id for update;
  if not found or not exists(select 1 from public.royal_members where room_id=p_room_id and user_id=p_actor_id
    and coalesce(seat_player_id,user_id)=p_player_id) then raise exception 'Controller changed'; end if;
  return public.royal_commit_authoritative_transition(p_room_id,p_actor_id,p_action_id,p_expected_revision,
    p_action_type,p_payload,p_private_state,p_player_views,p_history_entries,p_result);
end;
$$;
revoke all on function public.royal_commit_controlled_transition(uuid,uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.royal_commit_controlled_transition(uuid,uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb,jsonb) to service_role;
do $$
begin
  if not (select relrowsecurity from pg_class where oid='public.royal_seat_recovery_keys'::regclass)
    or has_table_privilege('authenticated','public.royal_seat_recovery_keys','SELECT,INSERT,UPDATE,DELETE')
    or has_table_privilege('anon','public.royal_seat_recovery_keys','SELECT,INSERT,UPDATE,DELETE')
    or has_function_privilege('authenticated','public.royal_apply_seat_control(uuid,uuid,uuid,text,text,text,bigint,jsonb,jsonb)','EXECUTE')
    or has_function_privilege('anon','public.royal_apply_seat_control(uuid,uuid,uuid,text,text,text,bigint,jsonb,jsonb)','EXECUTE')
    or has_function_privilege('authenticated','public.royal_register_seat_recovery(uuid,uuid,text)','EXECUTE')
    or has_function_privilege('anon','public.royal_register_seat_recovery(uuid,uuid,text)','EXECUTE')
    or has_function_privilege('authenticated','public.royal_commit_controlled_transition(uuid,uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb,jsonb)','EXECUTE')
    or has_function_privilege('anon','public.royal_commit_controlled_transition(uuid,uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb,jsonb)','EXECUTE')
    then raise exception 'Unsafe recovery privileges'; end if;
end;
$$;
commit;
