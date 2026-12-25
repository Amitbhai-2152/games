-- Phase 6 staging: lobby lifecycle controls. No deployment performed.
begin;

alter table public.royal_rooms add column if not exists status text not null default 'LOBBY'
  check (status in ('LOBBY','STARTING','IN_MATCH','FINISHED','CLOSED'));
alter table public.royal_rooms add column if not exists config jsonb not null default
  '{"playerCount":2,"startingCash":15000,"jailRentAllowed":true,"progressiveElimination":true,"aiSeats":[]}'::jsonb;
alter table public.royal_rooms add column if not exists revision bigint not null default 0 check (revision >= 0);

alter table public.royal_members add column if not exists ready boolean not null default false;
alter table public.royal_members add column if not exists seat integer;
alter table public.royal_members add column if not exists connected boolean not null default true;
alter table public.royal_members add column if not exists last_seen_at timestamptz not null default now();

create or replace function public.royal_set_ready(p_room_id uuid, p_ready boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.royal_is_member(p_room_id) then raise exception 'Not a room member'; end if;
  if (select status from public.royal_rooms where id=p_room_id) <> 'LOBBY' then raise exception 'Room is not in lobby'; end if;
  update public.royal_members
    set ready=coalesce(p_ready,false), last_seen_at=now()
    where room_id=p_room_id and user_id=auth.uid();
end;
$$;

create or replace function public.royal_set_config(p_room_id uuid, p_config jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare r public.royal_rooms%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into r from public.royal_rooms where id=p_room_id for update;
  if r.id is null then raise exception 'Room not found'; end if;
  if r.host_id <> auth.uid() then raise exception 'Only the host can configure the room'; end if;
  if r.status <> 'LOBBY' then raise exception 'Room is not in lobby'; end if;
  if jsonb_typeof(p_config) <> 'object' then raise exception 'Invalid configuration'; end if;
  if (p_config->>'playerCount')::integer not between 2 and 8 then raise exception 'Invalid player count'; end if;
  if p_config->>'startingCash' not in ('15000','25000','40000') then raise exception 'Invalid starting cash'; end if;
  if jsonb_typeof(p_config->'jailRentAllowed') <> 'boolean' then raise exception 'Invalid jail-rent configuration'; end if;
  if jsonb_typeof(p_config->'progressiveElimination') <> 'boolean' then raise exception 'Invalid elimination configuration'; end if;
  update public.royal_rooms set config=p_config, revision=revision+1 where id=p_room_id;
end;
$$;

create or replace function public.royal_leave_room(p_room_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare r public.royal_rooms%rowtype;
declare next_host uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into r from public.royal_rooms where id=p_room_id for update;
  if r.id is null then raise exception 'Room not found'; end if;
  delete from public.royal_members where room_id=p_room_id and user_id=auth.uid();
  if r.host_id=auth.uid() then
    select user_id into next_host from public.royal_members where room_id=p_room_id order by joined_at limit 1;
    if next_host is null then
      update public.royal_rooms set status='CLOSED', revision=revision+1 where id=p_room_id;
    else
      update public.royal_rooms set host_id=next_host, revision=revision+1 where id=p_room_id;
    end if;
  end if;
end;
$$;

revoke all on function public.royal_set_ready(uuid,boolean), public.royal_set_config(uuid,jsonb), public.royal_leave_room(uuid) from public;
grant execute on function public.royal_set_ready(uuid,boolean), public.royal_set_config(uuid,jsonb), public.royal_leave_room(uuid) to authenticated;
commit;
