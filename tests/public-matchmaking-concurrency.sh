#!/usr/bin/env bash
# CI-only disposable PostgreSQL container. Never use with production.
set -euo pipefail
: "${PG_CONTAINER:?Disposable CI container required}"
psql_ci() { docker exec -i "$PG_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 "$@"; }
psql_ci -c "insert into auth.users(id) select ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,4) i;"
pids=()
for i in 1 2 3 4; do
  actor=$(printf '30000000-0000-4000-8000-%012d' "$i")
  psql_ci -c "set role service_role; select public.royal_find_public_match('$actor','40000000-0000-4000-8000-000000000001','search');" >"/tmp/public-match-$i.log" 2>&1 &
  pids+=("$!")
done
ok=1
for pid in "${pids[@]}"; do wait "$pid" || ok=0; done
cat /tmp/public-match-{1,2,3,4}.log
[[ "$ok" == 1 ]]
psql_ci <<'SQL'
do $$
begin
 if (select count(*) from public.royal_matchmaking_tickets where state='matched')<>4 or
    (select count(distinct room_id) from public.royal_matchmaking_tickets where state='matched')<>2 or
    exists(select 1 from public.royal_rooms r where r.public_match and
      (select count(*) from public.royal_members m where m.room_id=r.id)<>2) or
    exists(select 1 from public.royal_members m join public.royal_rooms r on r.id=m.room_id
      where r.public_match group by m.user_id having count(*)<>1)
 then raise exception 'Simultaneous requests did not produce exactly two isolated pairs';end if;
end $$;
SQL
