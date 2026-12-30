create type legation.publication_state as enum
  ('draft','validation_blocked','pending_review','published','rejected','retracted','superseded');

create table legation.summary_versions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references legation.agenda_items,
  decision_event_id uuid,
  revision integer not null check (revision > 0),
  supersedes_id uuid check (supersedes_id <> id),
  short_explanation text not null,
  proposed_change text,
  affected_scope text,
  unknowns text[] not null default '{}',
  model_version text not null,
  prompt_version text not null,
  schema_version text not null,
  created_at timestamptz not null default now(),
  publication_state legation.publication_state not null default 'draft',
  unique (item_id, revision),
  unique (item_id, id),
  foreign key (item_id, supersedes_id) references legation.summary_versions (item_id, id),
  foreign key (item_id, decision_event_id) references legation.decision_events (item_id, id)
);
create unique index one_publication_per_item on legation.summary_versions (item_id)
  where publication_state = 'published';

create table legation.claims (
  id uuid primary key default gen_random_uuid(),
  summary_version_id uuid not null references legation.summary_versions,
  claim_text text not null,
  attributed_speaker text
);
create table legation.claim_citations (
  claim_id uuid not null references legation.claims,
  span_id uuid not null references legation.evidence_spans,
  primary key (claim_id, span_id)
);

create table legation.validation_results (
  id uuid primary key default gen_random_uuid(),
  summary_version_id uuid not null references legation.summary_versions,
  passed boolean not null,
  findings jsonb not null,
  created_at timestamptz not null default now(),
  unique (summary_version_id, id)
);

create table legation.reviews (
  id uuid primary key default gen_random_uuid(),
  summary_version_id uuid not null references legation.summary_versions,
  validation_id uuid not null,
  action text not null check (action in ('publish','reject','request_new_summary')),
  reviewer_id uuid not null references auth.users,
  reason_tag text not null check (btrim(reason_tag) <> ''),
  created_at timestamptz not null default now(),
  foreign key (summary_version_id, validation_id)
    references legation.validation_results (summary_version_id, id)
);

create index validation_latest on legation.validation_results (summary_version_id, created_at desc);
create index review_latest on legation.reviews (summary_version_id, created_at desc);

-- No permissive policies on internal tables. Supabase service_role bypasses RLS,
-- but still needs SQL privileges. Versioned content and reviews are append-only.
do $$
declare rel regclass;
begin
  for rel in select oid::regclass from pg_class
    where relnamespace = 'legation'::regnamespace and relkind = 'r'
  loop
    execute format('alter table %s enable row level security', rel);
  end loop;
end $$;
revoke all on all tables in schema legation from public, anon, authenticated, service_role;
grant select, insert on all tables in schema legation to service_role;
grant update (publication_state) on legation.summary_versions to service_role;
grant update (ingestion_state) on legation.agenda_items to service_role;
grant update (status, finished_at) on legation.job_runs to service_role;

-- Deliberate owner-rights projection over RLS-protected tables. No client-supplied
-- functions, JWT metadata, storage paths, validation details or reviewer fields.
create view public.published_proposals with (security_barrier = true) as
select s.id, s.item_id, s.revision, src.jurisdiction, m.external_id as meeting_external_id,
  m.meeting_date, i.item_number, i.kind as item_kind, i.original_title,
  s.short_explanation, s.proposed_change, s.affected_scope, s.unknowns,
  e.state as decision_state, e.adopted_motion, d.retrieved_at as source_retrieved_at,
  d.source_url as official_source_url
from legation.summary_versions s
join legation.agenda_items i on i.id = s.item_id
join legation.meetings m on m.id = i.meeting_id
join legation.sources src on src.id = m.source_id
join legation.evidence_spans a on a.id = i.title_span_id
join legation.document_versions d on d.id = a.document_version_id and d.meeting_id = m.id
left join legation.decision_events e on e.id = s.decision_event_id
join legation.reviews r on r.summary_version_id = s.id
join legation.validation_results v on v.id = r.validation_id
where s.publication_state = 'published' and r.action = 'publish' and v.passed
  and r.created_at >= v.created_at
  and not exists (select from legation.reviews other where other.summary_version_id = s.id
    and other.id <> r.id and other.created_at >= r.created_at)
  and not exists (select from legation.validation_results other where other.summary_version_id = s.id
    and other.id <> v.id and other.created_at >= v.created_at)
  and d.kind = 'agenda'
  and d.source_url ~ '^https://co-comal-tx[.]granicus[.]com/AgendaViewer[.]php[?]view_id=1&(clip_id|event_id)=[0-9]+$';

revoke all on public.published_proposals from public, anon, authenticated, service_role;
grant select on public.published_proposals to anon, authenticated, service_role;
