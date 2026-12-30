-- Only the service backend has access to this schema. Keep it outside the Data API.
create schema legation;
revoke all on schema legation from public, anon, authenticated;
grant usage on schema legation to service_role;

create type legation.ingestion_state as enum
  ('discovered','fetched','extracted','normalized','reconciled','failed','stale','source_revised');
create type legation.decision_state as enum
  ('scheduled','hearing_held','amended','deferred','withdrawn','approved','rejected','unknown_pending_minutes');
create type legation.item_kind as enum
  ('actionable_proposal','consent_routine','public_hearing','discussion_informational','executive_session','unknown');

create table legation.jurisdictions (
  slug text primary key check (slug = 'comal-county-commissioners-court'),
  time_zone text not null check (time_zone = 'America/Chicago')
);
insert into legation.jurisdictions values ('comal-county-commissioners-court','America/Chicago');

create table legation.sources (
  id text primary key check (btrim(id) <> ''),
  jurisdiction text not null references legation.jurisdictions,
  index_url text unique not null check (index_url = 'https://co-comal-tx.granicus.com/ViewPublisher.php?view_id=1')
);

create table legation.meetings (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references legation.sources,
  external_id text not null check (btrim(external_id) <> ''),
  meeting_date date not null,
  starts_at timestamptz,
  unique (source_id, external_id)
);

create table legation.job_runs (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references legation.sources,
  job_key text not null,
  attempt integer not null check (attempt > 0),
  status text not null check (status in ('running','succeeded','failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz check (finished_at >= started_at),
  check ((status = 'running') = (finished_at is null)),
  unique (source_id, job_key, attempt)
);

create table legation.document_versions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references legation.meetings,
  external_id text not null,
  kind text not null check (kind in ('agenda','minutes','attachment')),
  source_url text not null,
  resolved_url text,
  content_type text not null check (content_type in ('application/pdf','text/html')),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  object_path text generated always as ('sha256/' || sha256) stored,
  byte_size bigint not null check (byte_size > 0),
  retrieved_at timestamptz not null,
  supersedes_id uuid unique check (supersedes_id <> id),
  unique (meeting_id, external_id, sha256),
  unique (meeting_id, external_id, kind, id),
  foreign key (meeting_id, external_id, kind, supersedes_id)
    references legation.document_versions (meeting_id, external_id, kind, id)
);

create table legation.evidence_spans (
  id uuid primary key default gen_random_uuid(),
  document_version_id uuid not null references legation.document_versions,
  parser_version text not null,
  page_number integer check (page_number > 0),
  section_label text,
  char_start integer check (char_start >= 0),
  char_end integer check (char_end > char_start),
  excerpt text not null check (btrim(excerpt) <> ''),
  check ((char_start is null) = (char_end is null)),
  check (coalesce(page_number::text, nullif(btrim(section_label),''), char_start::text) is not null)
);

create table legation.agenda_items (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references legation.meetings,
  item_number text not null,
  kind legation.item_kind not null,
  original_title text not null,
  consent_group text,
  title_span_id uuid not null references legation.evidence_spans,
  ingestion_state legation.ingestion_state not null default 'discovered',
  unique (meeting_id, item_number)
);

create table legation.extracted_facts (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references legation.agenda_items,
  span_id uuid not null references legation.evidence_spans,
  fact_key text not null,
  verbatim_value text,
  extracted_at timestamptz not null default now()
);

create table legation.decision_events (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references legation.agenda_items,
  span_id uuid not null references legation.evidence_spans,
  state legation.decision_state not null,
  adopted_motion text,
  occurred_at timestamptz,
  recorded_at timestamptz not null default now(),
  unique (item_id, id)
);

-- Supabase Storage owns these tables. Never convert an existing public bucket silently.
insert into storage.buckets (id, name, public) values ('legation-raw','legation-raw',false);
create policy legation_block_raw_clients on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'legation-raw') with check (bucket_id <> 'legation-raw');
