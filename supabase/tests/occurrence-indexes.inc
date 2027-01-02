-- Only included in isolated test transactions. Never apply to a live schema.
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

-- Candidate DDL only. The existing FK, successor uniqueness and evidence UUIDs stay intact.
alter table legation.document_versions
  drop constraint document_versions_meeting_id_external_id_sha256_key;
create index proof_content_lookup on legation.document_versions (meeting_id, external_id, sha256);
-- The test assumes one agenda and one minutes stream per source meeting.
create unique index proof_one_root on legation.document_versions (meeting_id, kind)
  where supersedes_id is null and kind in ('agenda','minutes');
create unique index proof_attachment_hash on legation.document_versions (meeting_id, external_id, sha256)
  where kind = 'attachment';
end $$;
