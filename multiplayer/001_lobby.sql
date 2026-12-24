-- Royal multiplayer: isolated lobby foundation, not gameplay authority.
begin;
create table public.royal_rooms (
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 host_id uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create table public.royal_members (
 room_id uuid not null references public.royal_rooms(id) on delete cascade,
 user_id uuid not null references auth.users(id),
 display_name text not null check (char_length(display_name) between 1 and 40),
 joined_at timestamptz not null default now(),
 primary key(room_id,user_id)
);
alter table public.royal_rooms enable row level security;
alter table public.royal_members enable row level security;
revoke all on public.royal_rooms,public.royal_members from anon,authenticated;
grant select on public.royal_rooms,public.royal_members to authenticated;
create function public.royal_is_member(r uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.royal_members where room_id=r and user_id=auth.uid());
$$;
revoke all on function public.royal_is_member(uuid) from public;
grant execute on function public.royal_is_member(uuid) to authenticated;
create policy royal_room_read on public.royal_rooms for select to authenticated using(public.royal_is_member(id));
create policy royal_member_read on public.royal_members for select to authenticated using(public.royal_is_member(room_id));
create function public.royal_create_room(player_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare r uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 insert into public.royal_rooms(host_id,code) values(auth.uid(),upper(replace(gen_random_uuid()::text,'-',''))) returning id into r;
 insert into public.royal_members(room_id,user_id,display_name) values(r,auth.uid(),trim(player_name));
 return r;
end; $$;
create function public.royal_join_room(invite text,player_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare r uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select id into r from public.royal_rooms where code=upper(trim(invite)) for update;
 if r is null then raise exception 'Invalid invitation'; end if;
 insert into public.royal_members(room_id,user_id,display_name) values(r,auth.uid(),trim(player_name)) on conflict(room_id,user_id) do nothing;
 return r;
end; $$;
revoke all on function public.royal_create_room(text),public.royal_join_room(text,text) from public;
grant execute on function public.royal_create_room(text),public.royal_join_room(text,text) to authenticated;
commit;
