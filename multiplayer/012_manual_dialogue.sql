-- Room-scoped, bounded, non-gameplay manual taunt delivery.
begin;

create table if not exists public.royal_match_dialogues (
  room_id uuid not null references public.royal_rooms(id) on delete cascade,
  event_id uuid not null,
  dialogue_id smallint not null check (dialogue_id between 0 and 5),
  sender_id uuid not null references auth.users(id),
  sender_name text not null check (char_length(sender_name) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (room_id,event_id)
);
alter table public.royal_match_dialogues enable row level security;
revoke all on public.royal_match_dialogues from public,anon,authenticated;
grant select on public.royal_match_dialogues to authenticated;
create policy royal_member_dialogue_read on public.royal_match_dialogues
  for select to authenticated using (public.royal_is_member(room_id));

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
    p_dialogue_id is null or p_dialogue_id not between 0 and 5 then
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

do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') and
    not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='royal_match_dialogues') then
    execute 'alter publication supabase_realtime add table public.royal_match_dialogues';
  end if;
  if has_table_privilege('anon','public.royal_match_dialogues','SELECT') or
    not has_table_privilege('authenticated','public.royal_match_dialogues','SELECT') or
    has_table_privilege('authenticated','public.royal_match_dialogues','INSERT') or
    has_function_privilege('anon','public.royal_send_manual_dialogue(uuid,uuid,uuid,integer)','EXECUTE') or
    has_function_privilege('authenticated','public.royal_send_manual_dialogue(uuid,uuid,uuid,integer)','EXECUTE') or
    not has_function_privilege('service_role','public.royal_send_manual_dialogue(uuid,uuid,uuid,integer)','EXECUTE') then
    raise exception 'Manual dialogue effective privileges are invalid';
  end if;
end;
$$;

commit;
