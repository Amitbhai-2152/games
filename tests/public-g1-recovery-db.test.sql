-- Requires the full migration chain on the disposable CI database.
begin;
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000005');
insert into public.royal_rooms(id,host_id,code,status)
values('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','PUBLICRECOVERYTEST','IN_MATCH');
insert into public.royal_members(room_id,user_id,display_name,seat,ready,last_seen_at)
values
 ('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','Host',0,true,now()),
 ('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002','Guest',1,true,now()-interval '3 minutes');
insert into public.royal_matches(room_id,revision,rules_version,private_state)
values('10000000-0000-4000-8000-000000000004',1,'test',
 '{"revision":1,"status":"IN_MATCH","phase":"PRE_ROLL","currentPlayerIndex":0,"players":[{"id":"10000000-0000-4000-8000-000000000001","cash":2000,"isAI":false,"bankrupt":false},{"id":"10000000-0000-4000-8000-000000000002","cash":3000,"isAI":false,"bankrupt":false}],"ownership":{"1":{"ownerId":"10000000-0000-4000-8000-000000000002"}},"ledger":[],"rollAuditLog":[]}'::jsonb);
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
declare guest uuid := '10000000-0000-4000-8000-000000000002';
declare outsider uuid := '10000000-0000-4000-8000-000000000005';
declare next_state jsonb;
declare next_views jsonb;
begin
  update public.royal_rooms set public_match=true where id=room;
  insert into public.royal_smart_match_tickets(user_id,ticket_id,display_name,group_id,state,accepted,room_id,created_at,last_seen_at,expires_at,ai_consent)
  values(host,gen_random_uuid(),'Host',gen_random_uuid(),'matched',true,room,now(),now(),now(),true);
  if has_column_privilege('authenticated','public.royal_members','public_ai_consent','UPDATE') or
     has_column_privilege('anon','public.royal_members','public_ai_consent','UPDATE') then raise exception 'Client can forge consent';end if;
  update public.royal_members set last_seen_at=now()-interval '3 minutes' where room_id=room and user_id=host;
  update public.royal_members set last_seen_at=now(),connected=true where room_id=room and user_id=guest;
  next_state:=pg_temp.next_state(room,0,true);next_views:=pg_temp.views(room,null,null);
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,null,null,1,%L,%L)',room,guest,host,'takeover',next_state,next_views),'Takeover not permitted');
  update public.royal_members set public_ai_consent=true where room_id=room and user_id=host;
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,null,null,1,%L,%L)',room,outsider,host,'takeover',next_state,next_views),'Takeover not permitted');
  update public.royal_members set last_seen_at=now()-interval '50 seconds' where room_id=room and user_id=guest;
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,null,null,1,%L,%L)',room,guest,host,'takeover',next_state,next_views),'Takeover not permitted');
  update public.royal_members set last_seen_at=now() where room_id=room and user_id=guest;
  update public.royal_members set last_seen_at=now()-interval '119 seconds' where room_id=room and user_id=host;
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,null,null,1,%L,%L)',room,guest,host,'takeover',next_state,next_views),'Takeover not permitted');
  update public.royal_members set last_seen_at=now()-interval '3 minutes' where room_id=room and user_id=host;
  update public.royal_matches set private_state=jsonb_set(private_state,'{phase}','"AUCTION"') where room_id=room;
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,null,null,1,%L,%L)',room,guest,host,'takeover',pg_temp.next_state(room,0,true),next_views),'Takeover not permitted');
  update public.royal_matches set private_state=jsonb_set(private_state,'{phase}','"PRE_ROLL"') where room_id=room;
  perform public.royal_apply_seat_control(room,guest,host,'takeover',null,null,1,next_state,next_views);
  if (select private_state from public.royal_matches where room_id=room) is distinct from next_state then raise exception 'Public host takeover state incorrect';end if;
  perform pg_temp.must_fail(format('select public.royal_apply_seat_control(%L,%L,%L,%L,null,null,1,%L,%L)',room,guest,host,'takeover',next_state,next_views),'Stale revision');
  perform public.royal_apply_seat_control(room,host,host,'resume',null,null,2,pg_temp.next_state(room,0,false),next_views);
  if (select private_state->'players'->0->>'isAI' from public.royal_matches where room_id=room) is distinct from 'false' then raise exception 'Public host resume failed';end if;
end; $$;
rollback;
