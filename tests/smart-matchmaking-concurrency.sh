#!/usr/bin/env bash
# Disposable CI database only.
set -euo pipefail
: "${PG_CONTAINER:?Disposable CI container required}"
psql_ci() { docker exec -i "$PG_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 "$@"; }
psql_ci -c "insert into auth.users(id) select ('80000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,8) i;"
for mode in search ready; do
  pids=()
  for i in {1..8}; do
    actor=$(printf '80000000-0000-4000-8000-%012d' "$i")
    psql_ci -c "set role service_role; select public.royal_find_smart_match('$actor','81000000-0000-4000-8000-000000000001','$mode','Trader $i');" >"/tmp/smart-match-$mode-$i.log" 2>&1 &
    pids+=("$!")
  done
  ok=1
  for pid in "${pids[@]}"; do wait "$pid" || ok=0; done
  cat /tmp/smart-match-"$mode"-*.log
  [[ "$ok" == 1 ]]
done
psql_ci <<'SQL'
do $$
declare room uuid;
begin
 if (select count(*) from public.royal_smart_match_tickets where state='matched')<>8 or
 (select count(distinct room_id) from public.royal_smart_match_tickets where state='matched')<>1
 then raise exception 'Concurrent requests did not create one eight-player group';end if;
 select room_id into room from public.royal_smart_match_tickets where state='matched' limit 1;
 if (select count(*) from public.royal_members where room_id=room and ready)<>8 then
 raise exception 'Wrong concurrent roster';end if;
end $$;
SQL
