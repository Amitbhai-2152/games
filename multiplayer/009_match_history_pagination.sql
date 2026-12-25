-- Member-authenticated, bounded cursor access to the existing full history archive.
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

-- Member reads go through the bounded RPC; server-owned transition code remains authoritative.
revoke all on table public.royal_match_history from public,anon,authenticated;
grant select on table public.royal_match_history to service_role;
do $$
begin
  if has_table_privilege('authenticated','public.royal_match_history','SELECT') then
    raise exception 'Authenticated users must use the bounded history RPC';
  end if;
  if not has_table_privilege('service_role','public.royal_match_history','SELECT') then
    raise exception 'Service role history access was not preserved';
  end if;
end;
$$;
