-- Optional proposal, never a migration. Run after run.sql and archive-plan.sql
-- only on a fresh, isolated vanilla PostgreSQL 17 instance with the synthetic seed.
\set ON_ERROR_STOP on
begin;
set local lock_timeout = '3s';
set local statement_timeout = '10s';
do $$
begin
  if current_setting('listen_addresses') <> ''
     or (select count(*) from legation.document_versions) <> 1
     or not exists (
       select from legation.document_versions d join legation.meetings m on m.id = d.meeting_id
       where d.id = '00000000-0000-0000-0000-000000000002'
       and m.external_id = 'synthetic:clip:0' and d.external_id = 'synthetic:agenda'
       and d.kind = 'agenda' and d.sha256 = repeat('0',64) and d.supersedes_id is null)
    then raise exception 'Expected socket-only synthetic fixture'; end if;
end $$;

-- Candidate DDL only. The existing FK, successor uniqueness and evidence UUIDs stay intact.
alter table legation.document_versions
  drop constraint document_versions_meeting_id_external_id_sha256_key;
create index proof_content_lookup on legation.document_versions (meeting_id, external_id, sha256);
create unique index proof_one_root on legation.document_versions (meeting_id, external_id, kind)
  where supersedes_id is null;

set local role anon;
do $$
begin
  perform 1 from legation.document_versions;
  raise exception 'Anonymous read unexpectedly allowed';
exception when insufficient_privilege then null;
end $$;
set local role authenticated;
do $$
begin
  delete from legation.document_versions where false;
  raise exception 'Authenticated delete unexpectedly allowed';
exception when insufficient_privilege then null;
end $$;
set local role service_role;

-- Only this one seeded stream. Observe under a transaction lock, then read the
-- current leaf in a separate statement. Never choose the latest wall-clock time.
create function pg_temp.observe(expected uuid, proposed uuid, digest text, seen timestamptz)
returns uuid language plpgsql as $$
declare
  head legation.document_versions%rowtype;
begin
  perform pg_advisory_xact_lock(9020, 1);
  select d.* into strict head from legation.document_versions d
    where d.meeting_id = '00000000-0000-0000-0000-000000000001'
      and d.external_id = 'synthetic:agenda' and d.kind = 'agenda'
      and not exists (select from legation.document_versions n where n.supersedes_id = d.id);
  if head.id is distinct from expected then raise exception 'stale predecessor' using errcode='P0901'; end if;
  if head.sha256 = digest then return head.id; end if;
  insert into legation.document_versions
    (id, meeting_id, external_id, kind, source_url, content_type, sha256, byte_size, retrieved_at, supersedes_id)
    values (proposed, head.meeting_id, head.external_id, head.kind, head.source_url,
            head.content_type, digest, 1, seen, head.id);
  return proposed;
end $$;

do $$
declare
  a constant uuid := '00000000-0000-0000-0000-000000000002';
  b constant uuid := '00000000-0000-4000-8000-000000000091';
  again constant uuid := '00000000-0000-4000-8000-000000000092';
  other constant uuid := '00000000-0000-4000-8000-000000000093';
  failed text;
begin
  if pg_temp.observe(a, other, repeat('0',64), '2000-01-02Z') <> a
    then raise exception 'Unchanged A duplicated'; end if;
  perform pg_temp.observe(a, b, repeat('b',64), '2000-01-03Z');
  -- Deliberately older clock on the third observation.
  perform pg_temp.observe(b, again, repeat('0',64), '2000-01-02Z');
  if pg_temp.observe(again, other, repeat('0',64), '2000-01-04Z') <> again
    then raise exception 'Unchanged returned A duplicated'; end if;
  begin
    perform pg_temp.observe(b, other, repeat('c',64), '2000-01-05Z');
    raise exception 'Stale head accepted';
  exception when sqlstate 'P0901' then null; end;

  -- Probe the actual indexes without the helper.
  begin
    insert into legation.document_versions
      (meeting_id, external_id, kind, source_url, content_type, sha256, byte_size, retrieved_at)
      select meeting_id, external_id, kind, source_url, content_type, repeat('c',64), 1, retrieved_at
      from legation.document_versions where id = a;
    raise exception 'Duplicate root accepted';
  exception when unique_violation then
    get stacked diagnostics failed = constraint_name;
    if failed <> 'proof_one_root' then raise; end if;
  end;
  begin
    insert into legation.document_versions
      (meeting_id, external_id, kind, source_url, content_type, sha256, byte_size, retrieved_at, supersedes_id)
      select meeting_id, external_id, kind, source_url, content_type, repeat('c',64), 1, retrieved_at, a
      from legation.document_versions where id = a;
    raise exception 'Fork accepted';
  exception when unique_violation then
    get stacked diagnostics failed = constraint_name;
    if failed <> 'document_versions_supersedes_id_key' then raise; end if;
  end;
  begin
    insert into legation.document_versions
      (meeting_id, external_id, kind, source_url, content_type, sha256, byte_size, retrieved_at, supersedes_id)
      select meeting_id, 'synthetic:other', kind, source_url, content_type, repeat('c',64), 1, retrieved_at, again
      from legation.document_versions where id = a;
    raise exception 'Cross-stream link accepted';
  exception when foreign_key_violation then null; end;

  -- Force a collision after one successful append. Neither row may survive.
  begin
    perform pg_temp.observe(again, other, repeat('c',64), '2000-01-05Z');
    perform pg_temp.observe(other, a, repeat('d',64), '2000-01-06Z');
    raise exception 'Existing evidence UUID reused';
  exception when unique_violation then
    get stacked diagnostics failed = constraint_name;
    if failed <> 'document_versions_pkey' then raise; end if;
  end;
  if (select count(*) from legation.document_versions) <> 3 or not exists (
    select from legation.document_versions first_a
    join legation.document_versions middle_b on middle_b.supersedes_id = first_a.id
    join legation.document_versions last_a on last_a.supersedes_id = middle_b.id
    join legation.evidence_spans e on e.document_version_id = first_a.id
    where first_a.id = a and middle_b.id = b and last_a.id = again
      and first_a.object_path = last_a.object_path and middle_b.sha256 = repeat('b',64)
      and e.id = '00000000-0000-0000-0000-000000000003')
    then raise exception 'Lineage, rollback or stable evidence failed'; end if;
  begin
    update legation.document_versions set byte_size = 2 where id = a;
    raise exception 'Service update unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
rollback;

do $$
begin
  if (select count(*) from legation.document_versions) <> 1
    or to_regclass('legation.proof_one_root') is not null
    or to_regclass('legation.proof_content_lookup') is not null
    or not exists (select from pg_constraint where conrelid='legation.document_versions'::regclass
      and pg_get_constraintdef(oid)='UNIQUE (meeting_id, external_id, sha256)')
    then raise exception 'Proposal rollback failed'; end if;
end $$;
