-- Optional after tests/run.sql in the SAME disposable PostgreSQL 17 database.
-- Synthetic seed only. No schema changes. Current constraints must reject A -> B -> A.
\set ON_ERROR_STOP on
begin;
do $$
declare
  client text;
begin
  if not exists (select from legation.meetings
      where id = '00000000-0000-0000-0000-000000000001' and external_id = 'synthetic:clip:0')
    then raise exception 'Expected disposable seed'; end if;
  foreach client in array array['anon','authenticated'] loop
    if has_any_column_privilege(client,'legation.document_versions','SELECT,INSERT,UPDATE')
       or has_table_privilege(client,'legation.document_versions','DELETE,TRUNCATE')
      then raise exception 'Unexpected document privileges for %', client; end if;
  end loop;
end $$;

set local role service_role;
do $$
declare
  failed_constraint text;
  meeting constant uuid := '00000000-0000-0000-0000-000000000001';
  original constant uuid := '00000000-0000-0000-0000-000000000002';
  revision constant uuid := '00000000-0000-4000-8000-000000000091';
  reverted constant uuid := '00000000-0000-4000-8000-000000000092';
begin
  if has_any_column_privilege(current_user,'legation.document_versions','UPDATE')
     or has_table_privilege(current_user,'legation.document_versions','DELETE,TRUNCATE')
    then raise exception 'Backend may mutate archived versions'; end if;

  -- The nested exception block rolls back both operations on the second insert's failure.
  begin
    insert into legation.document_versions
      (id, meeting_id, external_id, kind, source_url, content_type, sha256, byte_size, retrieved_at, supersedes_id)
    select revision, meeting, external_id, kind, source_url, content_type, repeat('b',64), 2,
      '2000-01-02T00:00:00Z', original from legation.document_versions where id = original;
    if not found then raise exception 'Missing seed revision'; end if;

    insert into legation.document_versions
      (id, meeting_id, external_id, kind, source_url, content_type, sha256, byte_size, retrieved_at, supersedes_id)
    select reverted, meeting, external_id, kind, source_url, content_type, sha256, byte_size,
      '2000-01-03T00:00:00Z', revision from legation.document_versions where id = original;
    raise exception 'Expected recurring hash conflict under current schema';
  exception when unique_violation then
    get stacked diagnostics failed_constraint = constraint_name;
    if not exists (select from pg_constraint
        where conrelid = 'legation.document_versions'::regclass and conname = failed_constraint
          and pg_get_constraintdef(oid) = 'UNIQUE (meeting_id, external_id, sha256)')
      then raise; end if;
  end;

  if exists (select from legation.document_versions where id in (revision,reverted) or supersedes_id = original)
    then raise exception 'Partial batch survived'; end if;

  insert into legation.document_versions
    (id, meeting_id, external_id, kind, source_url, content_type, sha256, byte_size, retrieved_at, supersedes_id)
  select revision, meeting, external_id, kind, source_url, content_type, repeat('b',64), 2,
    '2000-01-02T00:00:00Z', original from legation.document_versions where id = original;

  if not exists (select from legation.document_versions
      where id = revision and supersedes_id = original and object_path = 'sha256/' || repeat('b',64))
    then raise exception 'Retry readback failed'; end if;
  if not exists (select from legation.evidence_spans
      where id = '00000000-0000-0000-0000-000000000003' and document_version_id = original)
    then raise exception 'Citation moved'; end if;
end $$;
rollback;
