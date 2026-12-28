-- Flexible public queue: a room is not created until at least two humans confirm.
begin;
create table public.royal_smart_match_tickets (
 user_id uuid not null references auth.users(id) on delete cascade,
 ticket_id uuid not null,
 display_name text not null check(char_length(display_name) between 1 and 20 and display_name !~ '[<>[:cntrl:]]'),
 group_id uuid not null,
 state text not null check(state in ('waiting','matched','cancelled','expired')),
 accepted boolean not null default false,
 collect_until timestamptz,
 ready_until timestamptz,
 room_id uuid references public.royal_rooms(id) on delete set null,
 created_at timestamptz not null,
 last_seen_at timestamptz not null,
 expires_at timestamptz not null,
 primary key(user_id,ticket_id)
);
alter table public.royal_smart_match_tickets enable row level security;
revoke all on public.royal_smart_match_tickets from public,anon,authenticated;
grant select,insert,update,delete on public.royal_smart_match_tickets to service_role;
grant update(ready) on public.royal_members to service_role;
create unique index royal_smart_one_waiter on public.royal_smart_match_tickets(user_id) where state='waiting';
create index royal_smart_group on public.royal_smart_match_tickets(group_id) where state='waiting';
create index royal_smart_retention on public.royal_smart_match_tickets(last_seen_at);
create index royal_smart_room on public.royal_smart_match_tickets(room_id) where room_id is not null;

create function public.royal_find_smart_match(p_actor_id uuid,p_ticket_id uuid,p_mode text,p_name text)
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
   or p_mode is null or p_mode not in ('search','ready','cancel') then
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
   if p_mode='ready' then return jsonb_build_object('status','expired'); end if;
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
     collect_deadline:=stamp+interval '20 seconds';
     update public.royal_smart_match_tickets set collect_until=collect_deadline where group_id=cohort and state='waiting';
   end if;
   if live_count<8 and collect_deadline>stamp then
     return jsonb_build_object('status','collecting','players',live_count,'remainingMs',greatest(0,ceil(extract(epoch from collect_deadline-stamp)*1000)));
   end if;
   ready_deadline:=stamp+interval '20 seconds';
   update public.royal_smart_match_tickets set ready_until=ready_deadline where group_id=cohort and state='waiting';
   -- A ready request sent before seeing the server confirmation phase is not consent.
   return jsonb_build_object('status','confirming','players',live_count,'ready',0,'accepted',false,'remainingMs',20000);
 end if;
 if p_mode='ready' and stamp<ready_deadline then
   update public.royal_smart_match_tickets set accepted=true where user_id=p_actor_id and ticket_id=p_ticket_id;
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
 update public.royal_members set ready=true where room_id=new_room;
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
commit;
