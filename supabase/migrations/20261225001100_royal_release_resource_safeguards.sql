-- Bounded history-read throttling and safe operational-record retention.
create or replace function public.royal_read_match_history(
  p_room_id uuid,
  p_before_revision bigint default null,
  p_before_event_index smallint default null,
  p_page_size integer default 50
)
returns table(applied_revision bigint,event_index smallint,event_type text,event_data jsonb)
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_room_id is null then raise exception 'Room is required'; end if;
  if p_page_size is null or p_page_size < 1 or p_page_size > 50 then
    raise exception 'History page size must be between 1 and 50';
  end if;
  if (p_before_revision is null) <> (p_before_event_index is null) then
    raise exception 'History cursor is incomplete';
  end if;
  if p_before_revision is not null and
    (p_before_revision < 1 or p_before_event_index < 0 or p_before_event_index > 255) then
    raise exception 'History cursor is invalid';
  end if;
  if not exists (
    select 1 from public.royal_members m
    where m.room_id=p_room_id and m.user_id=auth.uid()
  ) then raise exception 'Match membership required'; end if;
  perform public.royal_check_rate_limit(auth.uid(),'history-read',120,interval '1 minute');

  return query
  select h.applied_revision,h.event_index,h.event_type,h.event_data
  from public.royal_match_history h
  where h.room_id=p_room_id
    and h.event_type in ('ledger','dice')
    and (p_before_revision is null or
      (h.applied_revision,h.event_index) < (p_before_revision,p_before_event_index))
  order by h.applied_revision desc,h.event_index desc
  limit p_page_size;
end;
$$;
revoke all on function public.royal_read_match_history(uuid,bigint,smallint,integer) from public,anon,authenticated;
grant execute on function public.royal_read_match_history(uuid,bigint,smallint,integer) to authenticated;

create or replace function public.royal_cleanup_release_operational_rows()
returns table(expired_rate_limit_rows integer, abandoned_lobby_rows integer)
language plpgsql security definer set search_path='' as $$
declare rate_rows integer := 0;
declare lobby_rows integer := 0;
begin
  delete from public.royal_rpc_rate_limits
  where window_started_at < now() - interval '1 day';
  get diagnostics rate_rows = row_count;

  with stale_lobbies as (
    select r.id
    from public.royal_rooms r
    where r.status = 'LOBBY'
      and r.created_at < now() - interval '24 hours'
      and not exists (
        select 1 from public.royal_members m
        where m.room_id = r.id
          and m.connected is true
          and m.last_seen_at > now() - interval '5 minutes'
      )
    order by r.created_at
    limit 100
    for update skip locked
  )
  delete from public.royal_rooms r using stale_lobbies s where r.id = s.id;
  get diagnostics lobby_rows = row_count;
  return query select rate_rows, lobby_rows;
end;
$$;
revoke all on function public.royal_cleanup_release_operational_rows() from public,anon,authenticated;
grant execute on function public.royal_cleanup_release_operational_rows() to service_role;

do $$
begin
  if has_function_privilege('anon','public.royal_read_match_history(uuid,bigint,smallint,integer)','EXECUTE')
    or not has_function_privilege('authenticated','public.royal_read_match_history(uuid,bigint,smallint,integer)','EXECUTE')
    or has_function_privilege('authenticated','public.royal_cleanup_release_operational_rows()','EXECUTE')
    or has_function_privilege('service_role','public.royal_cleanup_release_operational_rows()','EXECUTE') is false
  then raise exception 'Release RPC effective grants are invalid'; end if;
end;
$$;
