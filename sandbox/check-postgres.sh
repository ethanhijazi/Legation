#!/usr/bin/env bash
# Synthetic tests only. No remote Docker contexts, bind mounts, ports or pulls.
set -euo pipefail
cd "$(dirname "$0")/.."
local_docker() { docker --host unix:///run/docker.sock "$@"; }
if [[ $# -gt 1 || ( $# -eq 1 && $1 != --adapter && $1 != --evidence ) ]]; then exit 2; fi
tag=$(cat /proc/sys/kernel/random/uuid)
image=$(local_docker image inspect postgres:17 --format '{{.Id}}')
container=$(local_docker run --pull=never --rm -d --network none --label "legation.fixture=$tag" \
  --tmpfs /var/lib/postgresql/data:rw,size=256m -e POSTGRES_HOST_AUTH_METHOD=trust \
  "$image" -c listen_addresses='')
trap 'local_docker stop -t 3 "$container" >/dev/null' EXIT
inside() { local_docker exec -i "$container" "$@"; }
sql() { inside psql -X -qAt -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
# Wait for the final server, not the image's temporary init server.
for ((i=0;i<60;i++)); do
  if inside grep -qx postgres /proc/1/comm && inside pg_isready -q -U postgres; then break; fi
  sleep 1
done
inside pg_isready -U postgres
tar cf - supabase/tests/{bootstrap,items,access,reviewers,run,archive-plan,recurring-hash-proof}.sql \
  supabase/tests/occurrence-indexes.inc supabase/tests/{ordered-evidence,no-action-compatibility}.sql \
  supabase/migrations/20261230000{1,2,3,4}00_*.sql supabase/seed.sql | inside tar xf - -C /tmp
sql -c 'show server_version' -f /tmp/supabase/tests/run.sql -f /tmp/supabase/tests/archive-plan.sql
echo 'Baseline, role checks, recurring hash rejection and atomic retry passed'
sql -f /tmp/supabase/tests/recurring-hash-proof.sql
echo 'Proposed occurrence schema and rollback passed'

if [[ ${1:-} == --evidence ]]; then
  node scripts/test-ordered-evidence.mts | sql
  sql -f /tmp/supabase/tests/no-action-compatibility.sql
  exit 0
fi

if [[ ${1:-} == --adapter ]]; then
  # Only this short-lived container needs the indexes across multiple connections.
  sql <<'SQL'
begin;
\i /tmp/supabase/tests/occurrence-indexes.inc
commit;
SQL
  node scripts/test-archive-adapter.mts "$container" "$tag"
  exit 0
fi

# Original schema restored. Two clients use the same synthetic lock key.
# Wait for actual SQL readback instead of estimating an overlap with sleeps.
coproc FIRST { sql; }
writer=$FIRST_PID
printf '%s\n' "begin; set local role service_role;
  set local idle_in_transaction_session_timeout = '20s';
  do \$\$ begin perform pg_advisory_xact_lock(9020, 1); end \$\$;
  insert into legation.document_versions
    (id, meeting_id, external_id, kind, source_url, content_type, sha256, byte_size, retrieved_at, supersedes_id)
    select '00000000-0000-4000-8000-000000000091', meeting_id, external_id, kind,
      source_url, content_type, repeat('b',64), 1, '2000-01-02Z', id
    from legation.document_versions where id = '00000000-0000-0000-0000-000000000002'
    returning 'staged';" >&"${FIRST[1]}"
read -r -t 10 marker <&"${FIRST[0]}"
[[ $marker == staged ]]
sql <<'SQL'
begin;
set local role service_role;
do $$
begin
  if pg_try_advisory_xact_lock(9020, 1) or (select count(*) from legation.document_versions) <> 1
    then raise exception 'Second writer saw uncommitted state or acquired busy lock'; end if;
end $$;
rollback;
SQL
printf 'commit;\n\\q\n' >&"${FIRST[1]}"
wait "$writer"
sql <<'SQL'
begin;
set local role service_role;
do $$
begin
  if not pg_try_advisory_xact_lock(9020, 1) then raise exception 'Lock still held'; end if;
  if (select count(*) from legation.document_versions) <> 2 or not exists (
    select from legation.document_versions d join legation.evidence_spans e
      on d.supersedes_id = e.document_version_id
      where d.id = '00000000-0000-4000-8000-000000000091'
        and d.supersedes_id = '00000000-0000-0000-0000-000000000002')
    then raise exception 'Retry did not observe winner and original citation'; end if;
  -- The old expected head now has a successor. The losing writer must replan.
end $$;
rollback;
SQL
echo 'Contention, commit visibility, retry readback and stable citation passed'
