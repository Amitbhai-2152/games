-- Phase 6B staged authoritative submission primitive.
-- NOT DEPLOYED. Only the service-role/Edge-Function role may execute this RPC.
-- The frontend and anon/authenticated roles receive no execute privilege.
begin;

create or replace function public.royal_apply_authoritative_transition(
  p_room_id uuid,
  p_actor_id uuid,
  p_action_id uuid,
  p_expected_revision bigint,
  p_action_type text,
  p_payload jsonb,
  p_private_state jsonb,
  p_public_revision_state jsonb,
  p_player_views jsonb
)
returns bigint language plpgsql security definer set search_path='' as $$
declare
  m public.royal_matches%rowtype;
  duplicate public.royal_match_actions%rowtype;
  new_revision bigint;
  view_row jsonb;
begin
  if auth.uid() is not null then
    raise exception 'Direct authoritative transition is restricted';
  end if;
  if p_actor_id is null or p_action_id is null then raise exception 'Missing actor or action'; end if;
  if p_expected_revision < 0 then raise exception 'Invalid expected revision'; end if;
  if char_length(p_action_type) not between 1 and 80 then raise exception 'Invalid action type'; end if;
  if jsonb_typeof(p_payload) <> 'object' or jsonb_typeof(p_private_state) <> 'object'
    or jsonb_typeof(p_public_revision_state) <> 'object' or jsonb_typeof(p_player_views) <> 'array'
  then raise exception 'Invalid transition payload'; end if;

  select * into m from public.royal_matches where room_id=p_room_id for update;
  if m.room_id is null then raise exception 'Match not found'; end if;
  if not exists (
    select 1 from public.royal_members
    where room_id=p_room_id and user_id=p_actor_id
  ) then raise exception 'Actor is not a room member'; end if;

  select * into duplicate from public.royal_match_actions
    where room_id=p_room_id and action_id=p_action_id;
  if duplicate.room_id is not null then
    if duplicate.actor_id <> p_actor_id or duplicate.action_type <> p_action_type
      or duplicate.payload <> p_payload or duplicate.expected_revision <> p_expected_revision
    then raise exception 'Conflicting duplicate action'; end if;
    return duplicate.applied_revision;
  end if;

  if m.revision <> p_expected_revision then raise exception 'Stale revision'; end if;
  new_revision := m.revision + 1;

  update public.royal_matches
  set revision=new_revision,
      private_state=p_private_state,
      updated_at=now()
  where room_id=p_room_id;

  insert into public.royal_match_actions(
    room_id, action_id, actor_id, expected_revision,
    action_type, payload, applied_revision
  ) values (
    p_room_id,p_action_id,p_actor_id,p_expected_revision,
    p_action_type,p_payload,new_revision
  );

  for view_row in select * from jsonb_array_elements(p_player_views)
  loop
    insert into public.royal_player_views(room_id,user_id,revision,view_state)
    values (
      p_room_id,
      (view_row->>'userId')::uuid,
      new_revision,
      view_row->'view'
    )
    on conflict(room_id,user_id) do update
    set revision=excluded.revision, view_state=excluded.view_state;
  end loop;

  update public.royal_rooms
  set revision=new_revision
  where id=p_room_id;

  return new_revision;
end;
$$;

revoke all on function public.royal_apply_authoritative_transition(
  uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb
) from public,anon,authenticated;
grant execute on function public.royal_apply_authoritative_transition(
  uuid,uuid,uuid,bigint,text,jsonb,jsonb,jsonb,jsonb
) to service_role;
commit;
