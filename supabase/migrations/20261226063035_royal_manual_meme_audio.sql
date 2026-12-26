-- Extend existing authenticated manual dialogue delivery: 0-5 original taunts, 6-11 manual memes.
begin;

alter table public.royal_match_dialogues
  drop constraint royal_match_dialogues_dialogue_id_check;
alter table public.royal_match_dialogues
  add constraint royal_match_dialogues_dialogue_id_check check (dialogue_id between 0 and 11);

create or replace function public.royal_send_manual_dialogue(
  p_room_id uuid,p_actor_id uuid,p_event_id uuid,p_dialogue_id integer
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare match_row public.royal_matches%rowtype;
declare room_status text;
declare sender_name text;
declare existing_event public.royal_match_dialogues%rowtype;
declare inserted_event public.royal_match_dialogues%rowtype;
begin
  if p_room_id is null or p_actor_id is null or p_event_id is null or
    p_dialogue_id is null or p_dialogue_id not between 0 and 11 then
    raise exception 'Invalid manual dialogue';
  end if;

  -- Match then room lock order matches authoritative commits and avoids cycles.
  select * into match_row from public.royal_matches where room_id=p_room_id for update;
  if not found then raise exception 'Match not found'; end if;
  select status into room_status from public.royal_rooms where id=p_room_id for update;
  if room_status is distinct from 'IN_MATCH' or match_row.private_state->>'status' is distinct from 'IN_MATCH' or
    match_row.private_state->>'phase' is null or match_row.private_state->>'phase' = 'GAME_OVER' then
    raise exception 'Match is inactive';
  end if;

  select display_name into sender_name from public.royal_members
    where room_id=p_room_id and user_id=p_actor_id;
  if not found then raise exception 'Room membership required'; end if;

  select * into existing_event from public.royal_match_dialogues
    where room_id=p_room_id and event_id=p_event_id;
  if found then
    if existing_event.sender_id<>p_actor_id or existing_event.dialogue_id<>p_dialogue_id then
      raise exception 'Conflicting dialogue retry';
    end if;
    return to_jsonb(existing_event);
  end if;

  perform public.royal_check_rate_limit(p_actor_id,'manual-dialogue',12,interval '1 minute');
  insert into public.royal_match_dialogues(room_id,event_id,dialogue_id,sender_id,sender_name)
    values(p_room_id,p_event_id,p_dialogue_id,p_actor_id,sender_name)
    returning * into inserted_event;

  delete from public.royal_match_dialogues old_event
  where old_event.room_id=p_room_id and old_event.event_id in (
    select recent.event_id from public.royal_match_dialogues recent
    where recent.room_id=p_room_id and recent.event_id<>p_event_id
    order by recent.created_at desc,recent.event_id desc
    offset 127
  );
  return to_jsonb(inserted_event);
end;
$$;
revoke all on function public.royal_send_manual_dialogue(uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.royal_send_manual_dialogue(uuid,uuid,uuid,integer) to service_role;

commit;
