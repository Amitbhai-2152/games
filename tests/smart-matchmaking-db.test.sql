-- Disposable test database only. Clock boundaries are simulated by editing
-- test tickets as the database owner, never as a browser user.
begin;
do $$
declare
 ids uuid[]:=array(select ('90000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,20) i);
 tickets uuid[]:=array(select ('91000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,20) i);
 room uuid;
 result jsonb;
 i integer;
begin
 insert into auth.users(id) select unnest(ids);
 if has_function_privilege('authenticated','public.royal_find_smart_match(uuid,uuid,text,text)','execute') or
    has_function_privilege('anon','public.royal_find_smart_match(uuid,uuid,text,text)','execute') or
    has_table_privilege('authenticated','public.royal_smart_match_tickets','select')
 then raise exception 'Public access to smart queue';end if;
 result:=public.royal_find_smart_match(ids[1],tickets[1],'search','अमित');
 if result->>'status'<>'waiting' then raise exception 'One player must wait: %',result;end if;
 result:=public.royal_find_smart_match(ids[1],tickets[2],'search','Duplicate');
 if result->>'status'<>'busy' then raise exception 'Duplicate ticket accepted';end if;
 -- First player has waited 145 seconds; a fresh second player must still get the full 45-second collection window.
 update public.royal_smart_match_tickets set created_at=clock_timestamp()-interval '145 seconds',expires_at=clock_timestamp()+interval '5 seconds' where user_id=ids[1];
 for i in 2..8 loop
  result:=public.royal_find_smart_match(ids[i],tickets[i],'search','Trader '||i);
  if i<8 and result->>'status'<>'collecting' then raise exception 'Collecting expected %',result;end if;
  if i=2 and ((result->>'remainingMs')::int<44000 or (result->>'remainingMs')::int>45000 or (select expires_at from public.royal_smart_match_tickets where user_id=ids[1])<clock_timestamp()+interval '65 seconds') then raise exception '45 second collection or expiry extension wrong: %',result;end if;
 end loop;
 if result->>'status'<>'confirming' or (result->>'players')::int<>8 then raise exception '8 must confirm immediately %',result;end if;
 if exists(select 1 from public.royal_rooms where public_match) then raise exception 'Room before consent';end if;
 for i in 1..3 loop
  result:=public.royal_find_smart_match(ids[i],tickets[i],case when i=1 then 'ready-ai' else 'ready' end,'Ignored changed name');
  if result->>'status'<>'confirming' then raise exception 'Waiting for readiness';end if;
 end loop;
 result:=public.royal_find_smart_match(ids[4],tickets[4],'cancel','');
 if result->>'status'<>'cancelled' then raise exception 'Cancel failed';end if;
 -- A confirmed but disconnected player must not occupy the new game.
 update public.royal_smart_match_tickets set last_seen_at=clock_timestamp()-interval '26 seconds' where user_id=ids[3];
 update public.royal_smart_match_tickets set ready_until=clock_timestamp()-interval '1 second' where state='waiting';
 result:=public.royal_find_smart_match(ids[1],tickets[1],'search','');
 if result->>'status'<>'matched' or result->>'autoStart'<>'true' then raise exception 'Confirmed pair must advance %',result;end if;
 room:=(result->>'roomId')::uuid;
 if (select count(*) from public.royal_members where room_id=room and ready)<>2 then raise exception 'Invalid ready roster';end if;
 if (select count(*) from public.royal_members where room_id=room and public_ai_consent)<>1 or not exists(select 1 from public.royal_members where room_id=room and user_id=ids[1] and public_ai_consent) then raise exception 'Consent lost or inherited by old client';end if;
 if (select config->>'playerCount' from public.royal_rooms where id=room)<>'2' then raise exception 'Config count incorrect';end if;
 if not exists(select 1 from public.royal_members where room_id=room and display_name='अमित') then raise exception 'Name lost';end if;
 if (public.royal_find_smart_match(ids[2],tickets[2],'cancel','')->>'roomId')::uuid<>room then raise exception 'Late cancel lost committed seat';end if;
 if public.royal_find_smart_match(ids[5],tickets[5],'search','')->>'status'<>'expired' then raise exception 'Unready player admitted';end if;
 -- New cohort: two accept and start immediately after collecting deadline.
 for i in 9..10 loop
  result:=public.royal_find_smart_match(ids[i],tickets[i],'search','Trader '||i);
 end loop;
 update public.royal_smart_match_tickets set collect_until=clock_timestamp()-interval '1 second' where state='waiting';
 result:=public.royal_find_smart_match(ids[9],tickets[9],'search','');
 if result->>'status'<>'confirming' then raise exception 'Collecting deadline failed';end if;
 result:=public.royal_find_smart_match(ids[9],tickets[9],'ready','');
 if result->>'status'<>'confirming' then raise exception 'One acceptance is not enough';end if;
 result:=public.royal_find_smart_match(ids[10],tickets[10],'ready','');
 if result->>'status'<>'matched' or result->>'roomId'=room::text then raise exception 'Second group failed %',result;end if;
 -- A pair where neither accepts must expire without a room.
 for i in 11..12 loop
  result:=public.royal_find_smart_match(ids[i],tickets[i],'search','');
 end loop;
 update public.royal_smart_match_tickets set collect_until=clock_timestamp()-interval '1 second' where state='waiting';
 result:=public.royal_find_smart_match(ids[11],tickets[11],'search','');
 update public.royal_smart_match_tickets set ready_until=clock_timestamp()-interval '1 second' where state='waiting';
 result:=public.royal_find_smart_match(ids[11],tickets[11],'search','');
 if result->>'status'<>'expired' or (select count(*) from public.royal_rooms where public_match)<>2 then raise exception 'Unready group made a room';end if;
 -- Eight ready players create one exact eight-player roster.
 for i in 13..20 loop
  result:=public.royal_find_smart_match(ids[i],tickets[i],'search','Trader '||i);
 end loop;
 for i in 13..20 loop
  result:=public.royal_find_smart_match(ids[i],tickets[i],'ready','');
 end loop;
 if result->>'status'<>'matched' then raise exception 'Full eight-player cohort not matched';end if;
 room:=(result->>'roomId')::uuid;
 if (select count(*) from public.royal_members where room_id=room and ready)<>8
 or (select config->>'playerCount' from public.royal_rooms where id=room)<>'8'
 then raise exception 'Eight seats not committed';end if;
end $$;
rollback;
