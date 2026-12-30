begin;
insert into storage.objects values ('legation-raw');
insert into auth.users values ('00000000-0000-0000-0000-000000000005');
set local role service_role;
insert into legation.summary_versions
  (item_id, revision, supersedes_id, short_explanation, model_version, prompt_version, schema_version, publication_state)
select item_id, 2, id, '[SYNTHETIC] Reviewed example', 'test','test','test','published'
from legation.summary_versions where revision = 1;

do $$
begin
  if exists (select from public.published_proposals) then raise exception 'Unreviewed leak'; end if;
  begin
    update legation.summary_versions set short_explanation = 'overwrite';
    raise exception 'Mutable revision';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into legation.meetings (source_id, external_id, meeting_date)
      select source_id, external_id, meeting_date from legation.meetings;
    raise exception 'Duplicate meeting';
  exception when unique_violation then null;
  end;
end $$;

insert into legation.validation_results (summary_version_id, passed, findings)
select id, true, '{"private":"review only"}' from legation.summary_versions where revision = 2;
insert into legation.reviews (summary_version_id, validation_id, action, reviewer_id, reason_tag)
select summary_version_id, id, 'publish','00000000-0000-0000-0000-000000000005','private reason'
from legation.validation_results;
reset role;

-- Run the same checks as each client. User-controlled metadata confers no rights.
set local request.jwt.claims = '{"user_metadata":{"role":"service_role","admin":true}}';
do $$
declare client text; stmt text;
begin
  if not exists (select from storage.buckets where id = 'legation-raw' and public is false)
    then raise exception 'Missing private bucket'; end if;
  foreach client in array array['anon','authenticated'] loop
    execute format('set local role %I', client);
    if (select count(*) from public.published_proposals) <> 1 or not exists
      (select from public.published_proposals where revision = 2 and decision_state is null
        and short_explanation = '[SYNTHETIC] Reviewed example')
      then raise exception 'Incorrect projection for %', client; end if;
    if exists (select from storage.objects where bucket_id = 'legation-raw')
      then raise exception 'Private object leak'; end if;
    foreach stmt in array array[
      'select * from legation.summary_versions',
      'select * from legation.reviews',
      'select * from legation.validation_results',
      'select * from legation.document_versions',
      'insert into legation.reviews default values',
      'update legation.summary_versions set publication_state = ''published''',
      'insert into storage.objects values (''legation-raw'')'
    ] loop
      begin
        execute stmt;
        raise exception 'Unexpected permission for %: %', client, stmt;
      exception when insufficient_privilege then null;
      end;
    end loop;
    if has_table_privilege(current_user,'public.published_proposals','insert,update,delete')
      then raise exception 'Writable projection'; end if;
    reset role;
  end loop;
end $$;

set local role service_role;
update legation.summary_versions set publication_state = 'retracted' where revision = 2;
do $$ begin
  if exists (select from public.published_proposals) then raise exception 'Retraction leak'; end if;
end $$;
update legation.summary_versions set publication_state = 'published' where revision = 2;
reset role;
-- Simulate a malformed upstream link. Only the migration owner can change source history.
savepoint unsafe_source;
update legation.document_versions set source_url = 'https://co-comal-tx.granicus.com.example.org/';
do $$ begin
  if exists (select from public.published_proposals) then raise exception 'Unsafe source link'; end if;
end $$;
rollback to unsafe_source;
set local role service_role;
insert into legation.validation_results (summary_version_id, passed, findings, created_at)
select id, false, '{}', now() + interval '1 second' from legation.summary_versions where revision = 2;
do $$ begin
  if exists (select from public.published_proposals) then raise exception 'Stale approval'; end if;
end $$;
rollback;
