-- Additive G1 migration: originals remain unchanged. Only explicit new Ready consent permits public participant takeover.
begin;
alter table public.royal_smart_match_tickets add column ai_consent boolean not null default false;
alter table public.royal_members add column public_ai_consent boolean not null default false;
grant update(public_ai_consent) on public.royal_members to service_role;
create or replace function public.royal_find_smart_match(p_actor_id uuid,p_ticket_id uuid,p_mode text,p_name text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 t public.royal_smart_match_tickets%rowtype;
 candidate public.royal_smart_match_tickets%rowtype;
 stamp timestamptz;
 cohort uuid;
 collect_deadline timestamptz;
 ready_deadline timestamptz;
 live_count integer;
 ready_count integer;
 active_room uuid;
 new_room uuid;
 new_code text;
 safe_name text;
begin
 if auth.uid() is not null or p_actor_id is null or p_ticket_id is null
   or p_mode is null or p_mode not in ('search','ready','ready-ai','cancel') then
   raise exception 'Invalid smart matchmaking request';
 end if;
 safe_name:=coalesce(nullif(trim(p_name),''),'Trader '||upper(substr(p_actor_id::text,1,8)));
 if char_length(safe_name)>20 or safe_name ~ '[<>[:cntrl:]]' then raise exception 'Invalid player name'; end if;
 -- Same lock as legacy matching, so both versions serialize admissions.
 perform pg_advisory_xact_lock(16435791,15001);
 stamp:=clock_timestamp();
 delete from public.royal_smart_match_tickets q using (
  select x.user_id,x.ticket_id from public.royal_smart_match_tickets x
   where x.last_seen_at<stamp-interval '1 day'
   and (x.room_id is null or not exists(select 1 from public.royal_rooms r where r.id=x.room_id
      and r.status in ('LOBBY','STARTING','IN_MATCH')))
   order by x.last_seen_at limit 100
 ) old where q.user_id=old.user_id and q.ticket_id=old.ticket_id;
 update public.royal_smart_match_tickets set state='expired'
   where state='waiting' and (expires_at<=stamp or last_seen_at<=stamp-interval '25 seconds');
 select * into t from public.royal_smart_match_tickets where user_id=p_actor_id and ticket_id=p_ticket_id;
 if t.state='matched' then
   if exists(select 1 from public.royal_rooms r join public.royal_members m on m.room_id=r.id
      where r.id=t.room_id and r.status in ('LOBBY','STARTING','IN_MATCH') and m.user_id=p_actor_id) then
      return jsonb_build_object('status','matched','roomId',t.room_id,'autoStart',true);
   end if;
   update public.royal_smart_match_tickets set state='expired',last_seen_at=stamp where user_id=p_actor_id and ticket_id=p_ticket_id;
   return jsonb_build_object('status','expired');
 end if;
 if t.state in ('expired','cancelled') then return jsonb_build_object('status',t.state); end if;
 if p_mode='cancel' then
   if t.state='waiting' then
     update public.royal_smart_match_tickets set state='cancelled',last_seen_at=stamp where user_id=p_actor_id and ticket_id=p_ticket_id;
   else
     perform public.royal_check_rate_limit(p_actor_id,'smart-new-ticket',5,interval '1 minute');
     insert into public.royal_smart_match_tickets(user_id,ticket_id,display_name,group_id,state,created_at,last_seen_at,expires_at)
     values(p_actor_id,p_ticket_id,safe_name,gen_random_uuid(),'cancelled',stamp,stamp,stamp);
   end if;
   return jsonb_build_object('status','cancelled');
 end if;
 select r.id into active_room from public.royal_rooms r join public.royal_members m on m.room_id=r.id
 where r.public_match and r.status in ('LOBBY','STARTING','IN_MATCH') and m.user_id=p_actor_id
 order by r.created_at desc limit 1;
 if active_room is not null then
   return jsonb_build_object('status','matched','roomId',active_room,'autoStart',
     exists(select 1 from public.royal_smart_match_tickets x where x.room_id=active_room));
 end if;
 if t.state is null then
   if p_mode in ('ready','ready-ai') then return jsonb_build_object('status','expired'); end if;
   if exists(select 1 from public.royal_smart_match_tickets where user_id=p_actor_id and state='waiting') then
     return jsonb_build_object('status','busy');
   end if;
   perform public.royal_check_rate_limit(p_actor_id,'smart-new-ticket',5,interval '1 minute');
   if (select count(*) from public.royal_smart_match_tickets where state='waiting')>=40 then
     return jsonb_build_object('status','capacity');
   end if;
   -- Join only a still-collecting group with fewer than eight fresh players.
   select x.group_id,x.collect_until into cohort,collect_deadline
   from public.royal_smart_match_tickets x where x.state='waiting' and x.ready_until is null
   and (x.collect_until is null or x.collect_until>stamp)
   and (select count(*) from public.royal_smart_match_tickets y where y.group_id=x.group_id and y.state='waiting')<8
   order by x.created_at,x.user_id limit 1;
   insert into public.royal_smart_match_tickets(user_id,ticket_id,display_name,group_id,state,collect_until,created_at,last_seen_at,expires_at)
   values(p_actor_id,p_ticket_id,safe_name,coalesce(cohort,gen_random_uuid()),'waiting',collect_deadline,stamp,stamp,stamp+interval '150 seconds')
   returning * into t;
 else
   update public.royal_smart_match_tickets set last_seen_at=stamp where user_id=p_actor_id and ticket_id=p_ticket_id;
 end if;
 cohort:=t.group_id;
 select count(*),count(*) filter(where accepted),max(collect_until),max(ready_until)
 into live_count,ready_count,collect_deadline,ready_deadline
 from public.royal_smart_match_tickets where group_id=cohort and state='waiting';
 if ready_deadline is null then
   if live_count<2 then
     update public.royal_smart_match_tickets set collect_until=null where group_id=cohort and state='waiting';
     return jsonb_build_object('status','waiting','players',live_count);
   end if;
   if collect_deadline is null then
     collect_deadline:=stamp+interval '45 seconds';
     update public.royal_smart_match_tickets set collect_until=collect_deadline where group_id=cohort and state='waiting';
   end if;
   -- Keep a fresh player who waited alone near expiry alive through confirmation.
   update public.royal_smart_match_tickets set expires_at=greatest(expires_at,least(created_at+interval '220 seconds',collect_deadline+interval '30 seconds')) where group_id=cohort and state='waiting';
   if live_count<8 and collect_deadline>stamp then
     return jsonb_build_object('status','collecting','players',live_count,'remainingMs',greatest(0,ceil(extract(epoch from collect_deadline-stamp)*1000)));
   end if;
   ready_deadline:=stamp+interval '20 seconds';
   update public.royal_smart_match_tickets set ready_until=ready_deadline where group_id=cohort and state='waiting';
   -- A ready request sent before seeing the server confirmation phase is not consent.
   return jsonb_build_object('status','confirming','players',live_count,'ready',0,'accepted',false,'remainingMs',20000);
 end if;
 if p_mode in ('ready','ready-ai') and stamp<ready_deadline then
   update public.royal_smart_match_tickets set accepted=true, ai_consent=ai_consent or p_mode='ready-ai' where user_id=p_actor_id and ticket_id=p_ticket_id;
 end if;
 select count(*),count(*) filter(where accepted) into live_count,ready_count
 from public.royal_smart_match_tickets where group_id=cohort and state='waiting';
 if ready_deadline>stamp and (ready_count<live_count or ready_count<2) then
   return jsonb_build_object('status','confirming','players',live_count,'ready',ready_count,
      'accepted',(select accepted from public.royal_smart_match_tickets where user_id=p_actor_id and ticket_id=p_ticket_id),
      'remainingMs',greatest(0,ceil(extract(epoch from ready_deadline-stamp)*1000)));
 end if;
 if ready_count<2 or (select count(*) from public.royal_rooms r where r.public_match
   and r.status in ('LOBBY','STARTING','IN_MATCH')
   and (r.created_at>stamp-interval '2 minutes' or exists(select 1 from public.royal_members m where m.room_id=r.id
      and m.connected and m.last_seen_at>stamp-interval '5 minutes')))>=8 then
   update public.royal_smart_match_tickets set state='expired' where group_id=cohort and state='waiting';
   return jsonb_build_object('status','expired');
 end if;
 -- Exclude any player who joined another public room through a legacy client.
 if exists(select 1 from public.royal_smart_match_tickets x join public.royal_members m on m.user_id=x.user_id
    join public.royal_rooms r on r.id=m.room_id where x.group_id=cohort and x.state='waiting' and x.accepted
    and r.public_match and r.status in ('LOBBY','STARTING','IN_MATCH')) then
   update public.royal_smart_match_tickets set state='expired' where group_id=cohort and state='waiting';
   return jsonb_build_object('status','expired');
 end if;
 select * into candidate from public.royal_smart_match_tickets where group_id=cohort and state='waiting' and accepted
 order by created_at,user_id limit 1;
 new_room:=public.royal_create_room_from_edge(candidate.user_id,candidate.display_name);
 select code into new_code from public.royal_rooms where id=new_room;
 update public.royal_rooms set config=jsonb_build_object('playerCount',ready_count,'startingCash',15000,
   'jailRentAllowed',true,'progressiveElimination',true,'aiSeats',jsonb_build_array()) where id=new_room;
 for candidate in select * from public.royal_smart_match_tickets where group_id=cohort and state='waiting' and accepted
     and user_id<>(select host_id from public.royal_rooms where id=new_room) order by created_at,user_id loop
   perform public.royal_join_room_from_edge(candidate.user_id,new_code,candidate.display_name);
 end loop;
 update public.royal_members m set ready=true, public_ai_consent=x.ai_consent
 from public.royal_smart_match_tickets x where m.room_id=new_room and x.group_id=cohort and x.state='waiting' and x.accepted and x.user_id=m.user_id;
 update public.royal_rooms set public_match=true where id=new_room;
 update public.royal_smart_match_tickets set state=case when accepted then 'matched' else 'expired' end,
   room_id=case when accepted then new_room else null end,last_seen_at=stamp where group_id=cohort and state='waiting';
 if exists(select 1 from public.royal_smart_match_tickets where user_id=p_actor_id and ticket_id=p_ticket_id and state='matched') then
   return jsonb_build_object('status','matched','roomId',new_room,'autoStart',true);
 end if;
 return jsonb_build_object('status','expired');
end;
$$;
revoke all on function public.royal_find_smart_match(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.royal_find_smart_match(uuid,uuid,text,text) to service_role;

create or replace function public.royal_apply_seat_control(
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
declare smart_room boolean;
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
      insert into public.royal_members(room_id,user_id,seat_player_id,display_name,joined_at,seat,ready,connected,last_seen_at,public_ai_consent)
      values(p_room_id,p_actor_id,p_target_id,target.display_name,target.joined_at,target.seat,target.ready,true,now(),target.public_ai_consent);
      update public.royal_rooms set host_id=p_actor_id where id=p_room_id and host_id=target.user_id;
    else
      update public.royal_members set connected=true,last_seen_at=now() where room_id=p_room_id and user_id=p_actor_id;
    end if;
    update public.royal_seat_recovery_keys set key_hash=p_next_hash,updated_at=now()
      where room_id=p_room_id and player_id=p_target_id;
    action_type := 'RECOVER_SEAT';
  elsif p_kind='takeover' then
    smart_room := r.public_match and exists(select 1 from public.royal_smart_match_tickets x where x.room_id=p_room_id and x.state='matched');
    if (smart_room and (not target.public_ai_consent or not exists(select 1 from public.royal_members actor where actor.room_id=p_room_id and actor.user_id=p_actor_id and actor.connected and actor.last_seen_at>now()-interval '45 seconds')))
      or (not smart_room and r.host_id is distinct from p_actor_id) or target.user_id=p_actor_id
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

commit;
