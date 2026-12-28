-- Disposable PostgreSQL integration. No remote database or real accounts.
begin;
insert into auth.users(id) select ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,30) i;
do $$
begin
 if has_table_privilege('authenticated','public.royal_matchmaking_tickets','SELECT')
 or has_table_privilege('anon','public.royal_matchmaking_tickets','INSERT')
 or has_function_privilege('authenticated','public.royal_find_public_match(uuid,uuid,text)','EXECUTE')
 or has_function_privilege('anon','public.royal_find_public_match(uuid,uuid,text)','EXECUTE')
 or not has_function_privilege('service_role','public.royal_find_public_match(uuid,uuid,text)','EXECUTE')
 then raise exception 'Queue API privileges failed'; end if;
end $$;
set local role service_role;
do $$
declare
 a constant uuid:='10000000-0000-4000-8000-000000000001';
 b constant uuid:='10000000-0000-4000-8000-000000000002';
 c constant uuid:='10000000-0000-4000-8000-000000000003';
 d constant uuid:='10000000-0000-4000-8000-000000000004';
 e constant uuid:='10000000-0000-4000-8000-000000000005';
 f constant uuid:='10000000-0000-4000-8000-000000000006';
 ticket constant uuid:='20000000-0000-4000-8000-000000000001';
 ticket2 constant uuid:='20000000-0000-4000-8000-000000000002';
 ticket3 constant uuid:='20000000-0000-4000-8000-000000000003';
 private_room uuid; matched_room uuid; pair2 uuid;
 result jsonb; code text; blocked boolean;
begin
 -- No room is created for a lone player. Same identity cannot pair itself.
 if public.royal_find_public_match(a,ticket,'search')->>'status'<>'waiting' then raise exception 'First user should wait'; end if;
 if exists(select 1 from public.royal_rooms where public_match) then raise exception 'Premature room'; end if;
 if public.royal_find_public_match(a,ticket,'search')->>'status'<>'waiting'
 or public.royal_find_public_match(a,ticket2,'search')->>'status'<>'busy' then raise exception 'Duplicate search not bounded'; end if;
 result:=public.royal_find_public_match(b,ticket,'search');matched_room:=(result->>'roomId')::uuid;
 if result->>'status'<>'matched' or matched_room is null then raise exception 'Pairing failed';end if;
 if (public.royal_find_public_match(a,ticket,'search')->>'roomId')::uuid is distinct from matched_room
 or (public.royal_find_public_match(b,ticket,'cancel')->>'roomId')::uuid is distinct from matched_room
 or (public.royal_find_public_match(a,ticket3,'search')->>'roomId')::uuid is distinct from matched_room
 or (select count(*) from public.royal_members where room_id=matched_room)<>2
 or not exists(select 1 from public.royal_rooms where id=matched_room and public_match and host_id=a
 and config='{"playerCount":2,"startingCash":15000,"jailRentAllowed":true,"progressiveElimination":true,"aiSeats":[]}'::jsonb)
 then raise exception 'Pair identity, replay or config failed';end if;
 if exists(select 1 from public.royal_members where room_id=matched_room and (ready or display_name not like 'Trader %')) then raise exception 'Ready or neutral alias failed'; end if;
 -- Cancellation before a delayed search creates a tombstone.
 if public.royal_find_public_match(c,ticket,'cancel')->>'status'<>'cancelled'
 or public.royal_find_public_match(c,ticket,'search')->>'status'<>'cancelled' then raise exception 'Cancelled ticket resurrected';end if;
 if public.royal_find_public_match(c,ticket2,'search')->>'status'<>'waiting' then raise exception 'New ticket refused';end if;
 update public.royal_matchmaking_tickets set last_seen_at=clock_timestamp()-interval '26 seconds' where user_id=c and ticket_id=ticket2;
 if public.royal_find_public_match(d,ticket,'search')->>'status'<>'waiting' then raise exception 'Stale waiter paired';end if;
 if public.royal_find_public_match(c,ticket2,'search')->>'status'<>'expired' then raise exception 'Stale ticket resurrected';end if;
 pair2:=(public.royal_find_public_match(e,ticket,'search')->>'roomId')::uuid;
 if pair2 is null or pair2=matched_room or (select count(*) from public.royal_members where room_id=pair2)<>2 then raise exception 'Second pair not isolated';end if;
 -- Private room path and settings are unchanged.
 private_room:=public.royal_create_room_from_edge(f,'Private Host');
 if exists(select 1 from public.royal_rooms where id=private_room and public_match) then raise exception 'Private room exposed';end if;
 update public.royal_rooms set config=jsonb_set(config,'{startingCash}','25000') where id=private_room;
 blocked:=false;
 begin
  update public.royal_rooms set config=jsonb_set(config,'{startingCash}','25000') where id=matched_room;
 exception when others then blocked:=true;end;
 if not blocked then raise exception 'Public configuration changed';end if;
 -- Simulate official lobby departure and attempt an invite-code bypass.
 delete from public.royal_members where room_id=matched_room and user_id=b;
 select r.code into code from public.royal_rooms r where id=matched_room;
 blocked:=false;
 begin
  perform public.royal_join_room_from_edge(f,code,'Uninvited');
 exception when others then blocked:=true;end;
 if not blocked then raise exception 'Public seat bypass';end if;
 if public.royal_find_public_match(b,ticket,'search')->>'status'<>'expired' then raise exception 'Departed user regained room';end if;
 -- A fresh ticket can search after leaving.
 if public.royal_find_public_match(b,ticket2,'search')->>'status'<>'waiting' then raise exception 'Requeue after departure failed';end if;
end $$;
-- Fill the remaining pilot admission slots with fresh fixture rooms.
do $$
declare user_id uuid; room_id uuid; i integer; result jsonb;
begin
 for i in 7..12 loop
  user_id:=('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid;
  room_id:=public.royal_create_room_from_edge(user_id,'Fixture');
  update public.royal_rooms r set public_match=true where r.id=room_id;
 end loop;
 result:=public.royal_find_public_match('10000000-0000-4000-8000-000000000013','20000000-0000-4000-8000-000000000001','search');
 if result->>'status'<>'waiting' or (select count(*) from public.royal_rooms where public_match)<>8
 then raise exception 'Pilot capacity guard failed';end if;
end $$;
reset role;
-- Authenticated strangers cannot see queue tickets or invoke its function.
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000030',true);
do $$
declare blocked boolean:=false;
begin
 begin perform public.royal_find_public_match('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','search');
 exception when insufficient_privilege then blocked:=true;end;
 if not blocked then raise exception 'Browser invoked service-only RPC';end if;
 if exists(select 1 from public.royal_rooms where public_match) then raise exception 'Stranger can see match';end if;
 blocked:=false;
 begin perform * from public.royal_matchmaking_tickets;
 exception when insufficient_privilege then blocked:=true;end;
 if not blocked then raise exception 'Queue tickets exposed';end if;
end $$;
reset role;
rollback;
