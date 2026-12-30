-- SYNTHETIC LOCAL FIXTURE ONLY. Never apply to hosted projects.
insert into legation.sources values ('granicus-view-1','comal-county-commissioners-court',
  'https://co-comal-tx.granicus.com/ViewPublisher.php?view_id=1');
insert into legation.meetings (id, source_id, external_id, meeting_date)
values ('00000000-0000-0000-0000-000000000001','granicus-view-1','synthetic:clip:0','2000-01-01');
insert into legation.document_versions
  (id, meeting_id, external_id, kind, source_url, content_type, sha256, byte_size, retrieved_at)
select '00000000-0000-0000-0000-000000000002', id, 'synthetic:agenda', 'agenda',
  'https://co-comal-tx.granicus.com/AgendaViewer.php?view_id=1&clip_id=0',
  'application/pdf', repeat('0',64), 1, '2000-01-01T00:00:00Z'
from legation.meetings where external_id = 'synthetic:clip:0';
insert into legation.evidence_spans (id,document_version_id,parser_version,page_number,excerpt)
values ('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000002',
  'synthetic',1,'[SYNTHETIC] Sample wording');
insert into legation.agenda_items (id,meeting_id,section_key,section_label,item_number,kind,original_title,title_span_id)
values ('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001',
  'synthetic','SYNTHETIC AGENDA','SYNTHETIC-1','unknown','[SYNTHETIC] Sample wording','00000000-0000-0000-0000-000000000003');
insert into legation.summary_versions
  (item_id,revision,short_explanation,model_version,prompt_version,schema_version)
values ('00000000-0000-0000-0000-000000000004',1,'[SYNTHETIC] Private draft','test','test','test');
