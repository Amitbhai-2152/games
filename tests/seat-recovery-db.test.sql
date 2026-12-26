-- Requires the full migration chain on the disposable CI database.
begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000005');
insert into public.royal_rooms(id,host_id,code,status)
values('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','RECOVERYTEST','IN_MATCH');
insert into public.royal_members(room_id,user_id,display_name,seat,ready,last_seen_at)
values
 ('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','Host',0,true,now()),
 ('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002','Guest',1,true,now()-interval '3 minutes');
insert into public.royal_matches(room_id,revision,rules_version,private_state)
values('10000000-0000-4000-8000-000000000004',1,'test',
 '{"revision":1,"status":"IN_MATCH","phase":"PRE_ROLL","currentPlayerIndex":1,"players":[{"id":"10000000-0000-4000-8000-000000000001","cash":2000,"isAI":false,"bankrupt":false},{"id":"10000000-0000-4000-8000-000000000002","cash":3000,"isAI":false,"bankrupt":false}],"ownership":{"1":{"ownerId":"10000000-0000-4000-8000-000000000002"}},"ledger":[],"rollAuditLog":[]}'::jsonb);
insert into public.royal_player_views(room_id,user_id,revision,view_state)
select room_id,user_id,1,jsonb_build_object('privateFixture',user_id) from public.royal_members;
create function pg_temp.next_state(room uuid, seat_index int, ai boolean) returns jsonb language sql as $$
 select jsonb_set(jsonb_set(private_state,'{revision}',to_jsonb(revision+1)),array['players',seat_index::text,'isAI'],to_jsonb(ai))
 from public.royal_matches where room_id=room;
$$;
create function pg_temp.views(room uuid, old_user uuid, new_user uuid) returns jsonb language sql as $$
 select jsonb_agg(jsonb_build_object('userId',case when user_id=old_user then new_user else user_id end,
  'view',jsonb_build_object('viewerUserId',case when user_id=old_user then new_user else user_id end,
  'viewerPlayerId',coalesce(seat_player_id,user_id)))) from public.royal_members where room_id=room;
$$;
create function pg_temp.must_fail(statement text, expected text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Unexpected success: %',expected;
exception when others then
  if position(expected in sqlerrm)=0 or sqlerrm like 'Unexpected success:%' then raise; end if;
end; $$;
do $$
declare room uuid := '10000000-0000-4000-8000-000000000004';
declare host uuid := '10000000-0000-4000-8000-000000000001';
declare old_user uuid := '10000000-0000-4000-8000-000000000002';
declare new_user uuid := '10000000-0000-4000-8000-000000000003';
declare outsider uuid := '10000000-0000-4000-8000-000000000005';
declare old_hash text := repeat('a',64);
declare next_hash text := repeat('b',64);
declare next_state jsonb;
declare next_views jsonb;
begin
  perform public.royal_register_seat_recovery(room,old_user,old_hash);
  next_state := pg_temp.next_state(room,1,false);
  next_views := pg_temp.views(room,old_user,new_user);
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,%L,%L,1,%L,%L)',room,new_user,old_user,'claim',repeat('c',64),next_hash,next_state,next_views),'Recovery unavailable');
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,%L,%L,1,%L,%L)',room,host,old_user,'claim',old_hash,next_hash,next_state,next_views),'Recovery unavailable');
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,%L,%L,1,%L,%L)',room,new_user,old_user,'claim',old_hash,next_hash,jsonb_set(next_state,'{players,1,cash}','99999'::jsonb),next_views),'Invalid seat state transition');
  if not exists(select 1 from public.royal_members where room_id=room and user_id=old_user)
    or not exists(select 1 from public.royal_seat_recovery_keys where room_id=room and key_hash=old_hash) then raise exception 'Rejected claim mutated data'; end if;
  perform public.royal_apply_seat_control(room,new_user,old_user,'claim',old_hash,next_hash,1,next_state,next_views);
  if exists(select 1 from public.royal_members where room_id=room and user_id=old_user)
    or exists(select 1 from public.royal_player_views where room_id=room and user_id=old_user)
    or not exists(select 1 from public.royal_members where room_id=room and user_id=new_user and seat_player_id=old_user and seat=1)
    or not exists(select 1 from public.royal_seat_recovery_keys where room_id=room and key_hash=next_hash)
    or (select private_state from public.royal_matches where room_id=room) is distinct from next_state then raise exception 'Invalid transfer'; end if;
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,%L,%L,2,%L,%L)',room,outsider,old_user,'claim',old_hash,repeat('d',64),pg_temp.next_state(room,1,false),pg_temp.views(room,new_user,outsider)),'Recovery unavailable');
  perform pg_temp.must_fail(format('select public.royal_commit_controlled_transition(%L,%L,%L,%L,2,%L,%L,%L,%L,%L,%L)',room,old_user,old_user,gen_random_uuid(),'ROLL_DICE','{}','{}','[]','[]','{}'),'Controller changed');
  next_state := pg_temp.next_state(room,1,true);
  next_views := pg_temp.views(room,null,null);
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,null,null,2,%L,%L)',room,host,old_user,'takeover',next_state,next_views),'Takeover not permitted');
  update public.royal_members set last_seen_at=now()-interval '3 minutes' where room_id=room and user_id=new_user;
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,null,null,2,%L,%L)',room,outsider,old_user,'takeover',next_state,next_views),'Takeover not permitted');
  update public.royal_matches set private_state=jsonb_set(private_state,'{phase}','"AUCTION"') where room_id=room;
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,null,null,2,%L,%L)',room,host,old_user,'takeover',pg_temp.next_state(room,1,true),next_views),'Takeover not permitted');
  update public.royal_matches set private_state=jsonb_set(private_state,'{phase}','"PRE_ROLL"') where room_id=room;
  perform public.royal_apply_seat_control(room,host,old_user,'takeover',null,null,2,next_state,next_views);
  perform public.royal_apply_seat_control(room,new_user,old_user,'resume',null,null,3,pg_temp.next_state(room,1,false),next_views);
  if (select private_state->'players'->1->>'isAI' from public.royal_matches where room_id=room) is distinct from 'false' then raise exception 'Resume failed'; end if;
end; $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.royal_player_views) or exists(select 1 from public.royal_rooms) then raise exception 'Former controller still has room access'; end if;
end; $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 if (select count(*) from public.royal_player_views)<>1 then raise exception 'Replacement private view access failed'; end if;
 if has_table_privilege('public.royal_seat_recovery_keys','SELECT') then raise exception 'Key hashes readable by client'; end if;
end; $$;
reset role;
rollback;
