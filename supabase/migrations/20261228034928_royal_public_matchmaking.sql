-- Draft for a disposable database first. Do not apply to production automatically.
begin;

alter table public.royal_rooms add column public_match boolean not null default false;
grant update(public_match,config) on public.royal_rooms to service_role;

create table public.royal_matchmaking_tickets (
  user_id uuid not null references auth.users(id) on delete cascade,
  ticket_id uuid not null,
  state text not null check (state in ('waiting','matched','cancelled','expired')),
  room_id uuid references public.royal_rooms(id) on delete set null,
  created_at timestamptz not null,
  last_seen_at timestamptz not null,
  expires_at timestamptz not null,
  primary key (user_id,ticket_id)
);
alter table public.royal_matchmaking_tickets enable row level security;
revoke all on public.royal_matchmaking_tickets from public,anon,authenticated;
grant select,insert,update,delete on public.royal_matchmaking_tickets to service_role;
create unique index royal_matchmaking_one_waiter on public.royal_matchmaking_tickets(user_id) where state='waiting';
create index royal_matchmaking_wait_order on public.royal_matchmaking_tickets(created_at,user_id) where state='waiting';
create index royal_matchmaking_ticket_cleanup on public.royal_matchmaking_tickets(last_seen_at);
create index royal_matchmaking_room on public.royal_matchmaking_tickets(room_id) where room_id is not null;
create index if not exists royal_matchmaking_member_lookup on public.royal_members(user_id,room_id);
create index royal_active_public_rooms on public.royal_rooms(created_at,id) where public_match and status in ('LOBBY','STARTING','IN_MATCH');

-- Existing private configuration remains unrestricted by this trigger. Public
-- rooms always have the two matched seats and standard rules.
create function public.royal_guard_public_match_config()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if old.public_match then
    raise exception 'Public match settings are fixed';
  end if;
  return new;
end;
$$;
revoke all on function public.royal_guard_public_match_config() from public,anon,authenticated;
create trigger royal_guard_public_match_config before update of config,public_match on public.royal_rooms
for each row execute function public.royal_guard_public_match_config();

-- No invite-code bypass into a matched public lobby after somebody leaves.
-- Original seat recovery inserts are permitted in an already-started match.
create function public.royal_guard_public_match_join()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if exists(select 1 from public.royal_rooms r where r.id=new.room_id and r.public_match and r.status='LOBBY') then
    raise exception 'Public lobby seats are assigned by matchmaking';
  end if;
  return new;
end;
$$;
revoke all on function public.royal_guard_public_match_join() from public,anon,authenticated;
create trigger royal_guard_public_match_join before insert on public.royal_members
for each row execute function public.royal_guard_public_match_join();

-- Service role only: the Edge Function verifies the caller's JWT. Queue
-- tickets never become visible to other browser users or the Realtime feed.
create function public.royal_find_public_match(p_actor_id uuid,p_ticket_id uuid,p_mode text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  current_ticket public.royal_matchmaking_tickets%rowtype;
  other_ticket public.royal_matchmaking_tickets%rowtype;
  active_room uuid;
  new_room uuid;
  new_code text;
  stamp timestamptz;
  standard_config constant jsonb := '{"playerCount":2,"startingCash":15000,"jailRentAllowed":true,"progressiveElimination":true,"aiSeats":[]}'::jsonb;
begin
  if auth.uid() is not null or p_actor_id is null or p_ticket_id is null
    or p_mode is null or p_mode not in ('search','cancel') then
    raise exception 'Invalid matchmaking request';
  end if;
  -- Serialize ONLY this small queue transaction, not normal gameplay. No
  -- network call occurs while the lock is held; both seat inserts are atomic.
  perform pg_advisory_xact_lock(16435791,15001);
  stamp := clock_timestamp();

  -- Bounded opportunistic retention; old abandoned tickets cannot match.
  delete from public.royal_matchmaking_tickets q
  using (select t.user_id,t.ticket_id from public.royal_matchmaking_tickets t
    where t.last_seen_at < stamp - interval '1 day'
      and (t.state <> 'matched' or not exists (
        select 1 from public.royal_rooms r join public.royal_members m on m.room_id=r.id
        where r.id=t.room_id and r.status in ('LOBBY','STARTING','IN_MATCH') and m.user_id=t.user_id))
    order by t.last_seen_at limit 100) old
  where q.user_id=old.user_id and q.ticket_id=old.ticket_id;

  update public.royal_matchmaking_tickets set state='expired'
  where user_id=p_actor_id and state='waiting'
    and (expires_at<=stamp or last_seen_at<=stamp-interval '25 seconds');
  select * into current_ticket from public.royal_matchmaking_tickets
  where user_id=p_actor_id and ticket_id=p_ticket_id;

  -- Never resurrect an expired/cancelled ticket. A lost successful response
  -- is replayed only while the caller is still a member of that room.
  if current_ticket.state='matched' then
    if exists(select 1 from public.royal_rooms r join public.royal_members m on m.room_id=r.id
      where r.id=current_ticket.room_id and r.status in ('LOBBY','STARTING','IN_MATCH') and m.user_id=p_actor_id) then
      return jsonb_build_object('status','matched','roomId',current_ticket.room_id);
    end if;
    update public.royal_matchmaking_tickets set state='expired',last_seen_at=stamp
      where user_id=p_actor_id and ticket_id=p_ticket_id;
    return jsonb_build_object('status','expired');
  end if;
  if current_ticket.state in ('cancelled','expired') then
    return jsonb_build_object('status',current_ticket.state);
  end if;
  if p_mode='cancel' then
    if current_ticket.state='waiting' then
      update public.royal_matchmaking_tickets set state='cancelled',last_seen_at=stamp
      where user_id=p_actor_id and ticket_id=p_ticket_id;
    else
      -- Cancellation wins even if a delayed search has not arrived yet.
      perform public.royal_check_rate_limit(p_actor_id,'public-new-ticket',5,interval '1 minute');
      insert into public.royal_matchmaking_tickets
        values(p_actor_id,p_ticket_id,'cancelled',null,stamp,stamp,stamp);
    end if;
    return jsonb_build_object('status','cancelled');
  end if;

  -- Reopening from another tab may only resume the same authenticated seat;
  -- it can never create a second active public match for that identity.
  select r.id into active_room from public.royal_rooms r join public.royal_members m on m.room_id=r.id
    where r.public_match and r.status in ('LOBBY','STARTING','IN_MATCH') and m.user_id=p_actor_id
    order by r.created_at desc limit 1;
  if active_room is not null then
    if current_ticket.state is null then
      perform public.royal_check_rate_limit(p_actor_id,'public-new-ticket',5,interval '1 minute');
      insert into public.royal_matchmaking_tickets
        values(p_actor_id,p_ticket_id,'matched',active_room,stamp,stamp,stamp);
    else
      update public.royal_matchmaking_tickets set state='matched',room_id=active_room,last_seen_at=stamp
        where user_id=p_actor_id and ticket_id=p_ticket_id;
    end if;
    return jsonb_build_object('status','matched','roomId',active_room);
  end if;
  if current_ticket.state is null then
    if exists(select 1 from public.royal_matchmaking_tickets where user_id=p_actor_id and state='waiting') then
      return jsonb_build_object('status','busy');
    end if;
    perform public.royal_check_rate_limit(p_actor_id,'public-new-ticket',5,interval '1 minute');
    if (select count(*) from public.royal_matchmaking_tickets
        where state='waiting' and expires_at>stamp and last_seen_at>stamp-interval '25 seconds') >= 40 then
      return jsonb_build_object('status','capacity');
    end if;
    insert into public.royal_matchmaking_tickets
      values(p_actor_id,p_ticket_id,'waiting',null,stamp,stamp,stamp+interval '90 seconds');
  else
    update public.royal_matchmaking_tickets set last_seen_at=stamp
      where user_id=p_actor_id and ticket_id=p_ticket_id;
  end if;

  -- Conservative pilot admission cap (not a guarantee of the whole project's
  -- free-tier quota). Old inactive rooms don't block all future waiting users.
  if (select count(*) from public.royal_rooms r
      where r.public_match and r.status in ('LOBBY','STARTING','IN_MATCH')
      and (r.created_at>stamp-interval '2 minutes' or exists(
        select 1 from public.royal_members m where m.room_id=r.id and m.connected
          and m.last_seen_at>stamp-interval '5 minutes'))) >= 8 then
    return jsonb_build_object('status','waiting');
  end if;

  select * into other_ticket from public.royal_matchmaking_tickets t
  where t.state='waiting' and t.user_id<>p_actor_id and t.expires_at>stamp
    and t.last_seen_at>stamp-interval '25 seconds'
    and not exists(select 1 from public.royal_members m join public.royal_rooms r on r.id=m.room_id
      where m.user_id=t.user_id and r.public_match and r.status in ('LOBBY','STARTING','IN_MATCH'))
  order by t.created_at,t.user_id limit 1;
  if other_ticket.user_id is null then return jsonb_build_object('status','waiting'); end if;

  -- Reuse the already-hardened creation/join functions and rate limits.
  -- Generate short neutral aliases rather than accepting stranger chat/names.
  new_room := public.royal_create_room_from_edge(other_ticket.user_id,'Trader '||upper(substr(other_ticket.user_id::text,1,8)));
  select code into new_code from public.royal_rooms where id=new_room;
  update public.royal_rooms set config=standard_config where id=new_room;
  perform public.royal_join_room_from_edge(p_actor_id,new_code,'Trader '||upper(substr(p_actor_id::text,1,8)));
  update public.royal_rooms set public_match=true where id=new_room;
  update public.royal_matchmaking_tickets set state='matched',room_id=new_room,last_seen_at=stamp
    where (user_id=other_ticket.user_id and ticket_id=other_ticket.ticket_id)
      or (user_id=p_actor_id and ticket_id=p_ticket_id);
  return jsonb_build_object('status','matched','roomId',new_room);
end;
$$;
revoke all on function public.royal_find_public_match(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.royal_find_public_match(uuid,uuid,text) to service_role;
commit;
