begin;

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

revoke all on function public.royal_set_config(uuid,jsonb) from public,anon;
grant execute on function public.royal_set_config(uuid,jsonb) to authenticated;
revoke all on function public.royal_start_authoritative_match(uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.royal_start_authoritative_match(uuid,uuid,jsonb,jsonb) to service_role;

commit;
