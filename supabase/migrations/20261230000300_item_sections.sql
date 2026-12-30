-- Printed numbers restart in each agenda section (Action 1 and Workshop 1 can share a
-- meeting), so a number alone does not identify an item. The section key drops the
-- printed time and "CONTINUED", because one section can stop and resume.
-- This fails on purpose if items already exist. Never guess a section for them.
alter table legation.agenda_items
  add column section_key text not null check (section_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column section_label text not null check (btrim(section_label) <> ''),
  drop constraint agenda_items_meeting_id_item_number_key,
  add constraint agenda_items_printed_identity unique (meeting_id, section_key, item_number);

-- Readers need the section too, or two different items would both show as "Item 1".
-- Everything else matches the previous definition. Existing grants are preserved.
create or replace view public.published_proposals with (security_barrier = true) as
select s.id, s.item_id, s.revision, src.jurisdiction, m.external_id as meeting_external_id,
  m.meeting_date, i.item_number, i.kind as item_kind, i.original_title,
  s.short_explanation, s.proposed_change, s.affected_scope, s.unknowns,
  e.state as decision_state, e.adopted_motion, d.retrieved_at as source_retrieved_at,
  d.source_url as official_source_url,
  i.section_label as item_section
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
