begin;

-- Existing legacy rows may still contain '{}'; new committed rows must be replayable.
alter table public.royal_match_actions
  add constraint royal_match_action_result_matches_request
  check (
    jsonb_typeof(result) is not distinct from 'object'
    and jsonb_typeof(result->'revision') is not distinct from 'number'
    and jsonb_typeof(result->'actionId') is not distinct from 'string'
    and jsonb_typeof(result->'actionType') is not distinct from 'string'
    and result->>'revision' is not distinct from applied_revision::text
    and result->>'actionId' is not distinct from action_id::text
    and result->>'actionType' is not distinct from action_type
  ) not valid;

create or replace function public.royal_room_config_is_valid(p_config jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare player_count integer;
declare ai_count integer;
begin
  if jsonb_typeof(p_config) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_config)) <> 5
    or not (p_config ?& array['playerCount','startingCash','jailRentAllowed','progressiveElimination','aiSeats'])
  then return false; end if;

  if jsonb_typeof(p_config->'playerCount') is distinct from 'number'
    or (p_config->>'playerCount') !~ '^[2-8]$'
    or jsonb_typeof(p_config->'startingCash') is distinct from 'number'
    or p_config->>'startingCash' not in ('15000','25000','40000')
    or jsonb_typeof(p_config->'jailRentAllowed') is distinct from 'boolean'
    or jsonb_typeof(p_config->'progressiveElimination') is distinct from 'boolean'
    or jsonb_typeof(p_config->'aiSeats') is distinct from 'array'
  then return false; end if;

  if exists(
    select 1 from jsonb_array_elements(p_config->'aiSeats') as seats(value)
    where jsonb_typeof(seats.value) is distinct from 'number'
      or seats.value::text !~ '^(0|[1-9][0-9]*)$'
  ) then return false; end if;

  if exists(
    select 1 from jsonb_array_elements_text(p_config->'aiSeats') as seats(value)
    group by seats.value having count(*) > 1
  ) then return false; end if;

  player_count := (p_config->>'playerCount')::integer;
  ai_count := jsonb_array_length(p_config->'aiSeats');
  if ai_count >= player_count or exists(
    select 1 from jsonb_array_elements_text(p_config->'aiSeats') as seats(value)
    where seats.value::integer < 0 or seats.value::integer >= player_count
  ) then return false; end if;
  return true;
exception when others then
  return false;
end;
$$;
revoke all on function public.royal_room_config_is_valid(jsonb) from public,anon,authenticated;
grant execute on function public.royal_room_config_is_valid(jsonb) to authenticated,service_role;

create or replace function public.royal_set_config(p_room_id uuid, p_config jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare room public.royal_rooms%rowtype;
declare player_count integer;
declare ai_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform public.royal_check_rate_limit(auth.uid(), 'set-config', 10, interval '1 minute');
  select * into room from public.royal_rooms where id=p_room_id for update;
  if room.id is null or room.host_id is distinct from auth.uid() then
    raise exception 'Only the host can configure the room';
  end if;
  if room.status is distinct from 'LOBBY' then raise exception 'Room is not in lobby'; end if;
  if not public.royal_room_config_is_valid(p_config) then raise exception 'Invalid configuration'; end if;

  player_count := (p_config->>'playerCount')::integer;
  ai_count := jsonb_array_length(p_config->'aiSeats');
  if (select count(*) from public.royal_members where room_id=p_room_id) > player_count-ai_count
    or exists(
      select 1 from public.royal_members m
      where m.room_id=p_room_id and (
        m.seat is null or m.seat < 0 or m.seat >= player_count or
        exists(select 1 from jsonb_array_elements_text(p_config->'aiSeats') as seats(value)
          where seats.value::integer=m.seat)
      )
    )
    or exists(
      select 1 from public.royal_members m
      where m.room_id=p_room_id group by m.seat having count(*) > 1
    )
  then raise exception 'Configuration conflicts with occupied human seats'; end if;

  update public.royal_rooms set config=p_config,revision=revision+1 where id=p_room_id;
  update public.royal_members set ready=false where room_id=p_room_id;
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
    or jsonb_typeof(p_private_state->'config') is distinct from 'object'
    or p_private_state->>'status' is distinct from 'IN_MATCH'
    or p_private_state->>'version' is distinct from '1'
    or (p_private_state->>'revision')::bigint is distinct from 0
    or octet_length(p_private_state::text) > 262144 or octet_length(p_player_views::text) > 262144
  then raise exception 'Invalid match initialization'; end if;

  select * into room from public.royal_rooms where id=p_room_id for update;
  if room.id is null or room.status is distinct from 'LOBBY' or room.host_id is distinct from p_host_id then
    raise exception 'Room cannot be started';
  end if;
  if not public.royal_room_config_is_valid(room.config) then raise exception 'Invalid room configuration'; end if;
  perform public.royal_check_rate_limit(p_host_id,'start-match',5,interval '1 minute');

  select count(*) into member_total from public.royal_members where room_id=p_room_id;
  if member_total <> ((room.config->>'playerCount')::integer - jsonb_array_length(room.config->'aiSeats'))
    or exists(select 1 from public.royal_members where room_id=p_room_id and ready is distinct from true)
  then raise exception 'Room is not ready'; end if;
  if exists(
      select 1 from public.royal_members m
      where m.room_id=p_room_id and (
        m.seat is null or m.seat < 0 or m.seat >= (room.config->>'playerCount')::integer or
        exists(select 1 from jsonb_array_elements_text(room.config->'aiSeats') as seats(value)
          where seats.value::integer=m.seat)
      )
    ) or (select count(distinct seat) from public.royal_members where room_id=p_room_id) <> member_total
  then raise exception 'Room seats are invalid'; end if;

  if p_private_state->>'rulesVersion' is distinct from 'royal-original-v1'
    or p_private_state->'config'->>'startingCash' is distinct from room.config->>'startingCash'
    or p_private_state->'config'->>'jailRentAllowed' is distinct from room.config->>'jailRentAllowed'
    or p_private_state->'config'->>'progressiveElimination' is distinct from room.config->>'progressiveElimination'
  then raise exception 'Match rules do not match lobby configuration'; end if;
  select jsonb_array_length(p_private_state->'players') into player_total;
  if player_total <> (room.config->>'playerCount')::integer
    or player_total <> member_total + jsonb_array_length(room.config->'aiSeats')
  then raise exception 'Invalid player roster'; end if;
  if exists(select 1 from jsonb_array_elements(p_private_state->'players') as players(value)
      where jsonb_typeof(players.value->'seat') is distinct from 'number'
        or players.value->>'seat' !~ '^(0|[1-7])$'
        or (players.value->>'seat')::integer >= player_total
        or jsonb_typeof(players.value->'isAI') is distinct from 'boolean')
  then raise exception 'Player seat types are invalid'; end if;
  if exists(select 1 from public.royal_members m where m.room_id=p_room_id
    and not exists(select 1 from jsonb_array_elements(p_private_state->'players') as players(value)
      where players.value->>'id'=m.user_id::text and (players.value->>'seat')::integer=m.seat and players.value->>'isAI'='false'))
  then raise exception 'Match membership does not match room'; end if;
  if exists(select 1 from jsonb_array_elements_text(room.config->'aiSeats') as ai_seat(value)
      where not exists(select 1 from jsonb_array_elements(p_private_state->'players') as players(value)
        where players.value->>'id'='ai:'||ai_seat.value and (players.value->>'seat')::integer=ai_seat.value::integer and players.value->>'isAI'='true'))
    or exists(select 1 from jsonb_array_elements(p_private_state->'players') as players(value)
      where players.value->>'isAI'='true' and not (room.config->'aiSeats' @> to_jsonb((players.value->>'seat')::integer)))
    or (select count(distinct (players.value->>'seat')::integer)
        from jsonb_array_elements(p_private_state->'players') as players(value)) <> player_total
  then raise exception 'AI seats do not match lobby configuration'; end if;

  if jsonb_array_length(p_player_views) <> member_total then raise exception 'Invalid player views'; end if;
  if exists(select 1 from jsonb_array_elements(p_player_views) as views(value)
      where not exists(select 1 from public.royal_members m
        where m.room_id=p_room_id and m.user_id=(views.value->>'userId')::uuid))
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

do $$
begin
  if exists(
    select 1 from pg_class c
    where c.oid in (
      'public.royal_rooms'::regclass,'public.royal_members'::regclass,
      'public.royal_matches'::regclass,'public.royal_player_views'::regclass,
      'public.royal_match_actions'::regclass,'public.royal_match_history'::regclass,
      'public.royal_rpc_rate_limits'::regclass
    ) and not c.relrowsecurity
  ) then raise exception 'Row-level security must remain enabled on every multiplayer table'; end if;
  if has_table_privilege('anon','public.royal_rooms','SELECT')
    or has_table_privilege('anon','public.royal_members','SELECT')
    or has_table_privilege('anon','public.royal_player_views','SELECT')
    or has_table_privilege('anon','public.royal_matches','SELECT')
    or has_table_privilege('anon','public.royal_match_actions','SELECT')
    or has_table_privilege('anon','public.royal_match_history','SELECT')
    or has_any_column_privilege('anon','public.royal_rooms','SELECT')
    or has_any_column_privilege('anon','public.royal_members','SELECT')
    or has_any_column_privilege('anon','public.royal_player_views','SELECT')
    or has_any_column_privilege('anon','public.royal_matches','SELECT')
    or has_any_column_privilege('anon','public.royal_match_actions','SELECT')
    or has_any_column_privilege('anon','public.royal_match_history','SELECT')
  then raise exception 'Anonymous multiplayer table access is not permitted'; end if;
  if not has_table_privilege('authenticated','public.royal_rooms','SELECT')
    or not has_table_privilege('authenticated','public.royal_members','SELECT')
    or not has_table_privilege('authenticated','public.royal_player_views','SELECT')
    or has_table_privilege('authenticated','public.royal_matches','SELECT')
    or has_table_privilege('authenticated','public.royal_match_actions','SELECT')
    or has_table_privilege('authenticated','public.royal_match_history','SELECT')
    or has_any_column_privilege('authenticated','public.royal_matches','SELECT')
    or has_any_column_privilege('authenticated','public.royal_match_actions','SELECT')
    or has_any_column_privilege('authenticated','public.royal_match_history','SELECT')
  then raise exception 'Authenticated multiplayer table privileges do not match the access model'; end if;
  if has_table_privilege('authenticated','public.royal_rooms','INSERT')
    or has_table_privilege('authenticated','public.royal_rooms','UPDATE')
    or has_table_privilege('authenticated','public.royal_rooms','DELETE')
    or has_table_privilege('authenticated','public.royal_members','INSERT')
    or has_table_privilege('authenticated','public.royal_members','UPDATE')
    or has_table_privilege('authenticated','public.royal_members','DELETE')
    or has_table_privilege('authenticated','public.royal_player_views','INSERT')
    or has_table_privilege('authenticated','public.royal_player_views','UPDATE')
    or has_table_privilege('authenticated','public.royal_player_views','DELETE')
    or has_table_privilege('authenticated','public.royal_matches','INSERT')
    or has_table_privilege('authenticated','public.royal_matches','UPDATE')
    or has_table_privilege('authenticated','public.royal_matches','DELETE')
    or has_table_privilege('authenticated','public.royal_match_actions','INSERT')
    or has_table_privilege('authenticated','public.royal_match_actions','UPDATE')
    or has_table_privilege('authenticated','public.royal_match_actions','DELETE')
    or has_table_privilege('authenticated','public.royal_match_history','INSERT')
    or has_table_privilege('authenticated','public.royal_match_history','UPDATE')
    or has_table_privilege('authenticated','public.royal_match_history','DELETE')
    or has_table_privilege('authenticated','public.royal_rpc_rate_limits','INSERT')
    or has_table_privilege('authenticated','public.royal_rpc_rate_limits','UPDATE')
    or has_table_privilege('authenticated','public.royal_rpc_rate_limits','DELETE')
    or has_any_column_privilege('authenticated','public.royal_rooms','INSERT')
    or has_any_column_privilege('authenticated','public.royal_rooms','UPDATE')
    or has_any_column_privilege('authenticated','public.royal_members','INSERT')
    or has_any_column_privilege('authenticated','public.royal_members','UPDATE')
    or has_any_column_privilege('authenticated','public.royal_player_views','INSERT')
    or has_any_column_privilege('authenticated','public.royal_player_views','UPDATE')
    or has_any_column_privilege('authenticated','public.royal_matches','INSERT')
    or has_any_column_privilege('authenticated','public.royal_matches','UPDATE')
    or has_any_column_privilege('authenticated','public.royal_match_actions','INSERT')
    or has_any_column_privilege('authenticated','public.royal_match_actions','UPDATE')
    or has_any_column_privilege('authenticated','public.royal_match_history','INSERT')
    or has_any_column_privilege('authenticated','public.royal_match_history','UPDATE')
  then raise exception 'Authenticated direct multiplayer writes are not permitted'; end if;
  if not has_table_privilege('service_role','public.royal_matches','SELECT')
    or not has_table_privilege('service_role','public.royal_match_actions','SELECT')
    or not has_table_privilege('service_role','public.royal_match_history','SELECT')
  then raise exception 'Service-role authoritative reads are missing'; end if;

  if has_function_privilege('anon','public.royal_set_config(uuid,jsonb)','EXECUTE')
    or not has_function_privilege('authenticated','public.royal_set_config(uuid,jsonb)','EXECUTE')
    or has_function_privilege('anon','public.royal_read_match_history(uuid,bigint,smallint,integer)','EXECUTE')
    or not has_function_privilege('authenticated','public.royal_read_match_history(uuid,bigint,smallint,integer)','EXECUTE')
    or has_function_privilege('authenticated','public.royal_start_authoritative_match(uuid,uuid,jsonb,jsonb)','EXECUTE')
    or not has_function_privilege('service_role','public.royal_start_authoritative_match(uuid,uuid,jsonb,jsonb)','EXECUTE')
    or has_function_privilege('authenticated','public.royal_commit_authoritative_transition(uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb,jsonb)','EXECUTE')
    or not has_function_privilege('service_role','public.royal_commit_authoritative_transition(uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb,jsonb)','EXECUTE')
  then raise exception 'Effective multiplayer RPC grants do not match the access model'; end if;
  if has_function_privilege('service_role','public.royal_apply_authoritative_transition(uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb)','EXECUTE')
  then raise exception 'Obsolete transition RPC must remain unavailable'; end if;
end;
$$;

commit;
