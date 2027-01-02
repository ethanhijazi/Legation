-- Test-only transaction on the bootstrap database. No changes survive this script.
\set ON_ERROR_STOP on
begin;
set local statement_timeout = '15s';
do $$
begin
  if current_setting('listen_addresses') <> '' or not exists (
    select from legation.meetings where external_id='synthetic:clip:0')
    then raise exception 'Expected isolated seed'; end if;
end $$;

create schema proof;
revoke all on schema proof from public,anon,authenticated;
grant usage on schema proof to service_role;

-- One synthetic group. The canonical part anchors items. All parts pin freshness.
create table proof.source (
  part int not null check (part in (1,2)),
  meeting uuid not null references legation.meetings,
  version uuid primary key references legation.document_versions,
  kind text not null check (kind in ('agenda','minutes')),
  sha text not null, parser text not null, engine text not null,
  hash text not null check (hash ~ '^[0-9a-f]{64}$'), layout jsonb not null,
  unique(part,kind), unique(meeting,kind)
);
create table proof.bundle (
  id uuid primary key, item uuid references legation.agenda_items,
  field text not null check(field in ('title','date','section')),
  version uuid not null references proof.source,
  verbatim text not null, expected int not null check(expected between 1 and 32),
  check ((field='section')=(item is null))
);
create table proof.member (
  bundle uuid references proof.bundle, position int check(position>0),
  span uuid not null references legation.evidence_spans,
  raw_start int not null check(raw_start>=0), raw_end int not null check(raw_end>raw_start),
  html_start int, item_parser text, primary key(bundle,position), unique(bundle,span)
);
grant select,insert on all tables in schema proof to service_role;
alter table proof.source enable row level security;
alter table proof.bundle enable row level security;
alter table proof.member enable row level security;

-- Root-only candidate. The baseline allows unrelated roots, so fence aliases too.
create view proof.source_changes with (security_invoker=true) as
 select p.version from proof.source p join legation.document_versions d
   on d.meeting_id=p.meeting and d.kind=p.kind and d.id<>p.version;
grant select on proof.source_changes to service_role;

-- No hash-based rebinding. A successor in either split part fences this entire snapshot.
create view proof.current_bundles with (security_invoker=true) as
 select b.id from proof.bundle b
 where (select count(*) from proof.source where kind='agenda')=2
 and (select count(*) from proof.member m
      join legation.evidence_spans e on e.id=m.span and e.document_version_id=b.version
      where m.bundle=b.id and m.position<=b.expected)=b.expected
 and not exists (select from proof.source_changes);
grant select on proof.current_bundles to service_role;

set local role anon;
do $$ begin
  perform 1 from proof.current_bundles;
  raise exception 'Anonymous access';
exception when insufficient_privilege then null; end $$;
set local role authenticated;
do $$ begin
  delete from proof.member where false;
  raise exception 'Authenticated mutation';
exception when insufficient_privilege then null; end $$;
set local role service_role;
create temp table fixture as select convert_from(decode(:'evidence','hex'),'UTF8')::jsonb as data;
insert into legation.meetings(id,source_id,external_id,meeting_date)
select id,source_id,external_id,'2000-01-01' from fixture,
  jsonb_populate_recordset(null::legation.meetings,data->'meetings');
insert into legation.document_versions
 (id,meeting_id,external_id,kind,source_url,resolved_url,content_type,sha256,byte_size,retrieved_at,supersedes_id)
select id,meeting_id,external_id,kind,source_url,resolved_url,content_type,sha256,byte_size,retrieved_at,supersedes_id
 from fixture,jsonb_populate_recordset(null::legation.document_versions,data->'versions');
insert into proof.source
 select s.* from fixture,jsonb_populate_recordset(null::proof.source,data->'sources') s
 join legation.document_versions d on d.id=s.version and d.meeting_id=s.meeting
   and d.kind=s.kind and d.sha256=s.sha;

-- Test-only conversion for a part-local [start,end) in UTF-16 code units.
-- PostgreSQL UTF8 counts Unicode scalar values. Grapheme validation stays in cite().
create function pg_temp.slice_utf16(body text, lo int, hi int) returns text
language plpgsql strict immutable as $$
declare
  units bigint := 0; points int := 0; first_point int; ch text;
begin
  if lo>=0 and hi>lo then
    for ch in select regexp_split_to_table(body,'') loop
      if units=lo then first_point:=points; end if;
      units:=units+case when ascii(ch)>65535 then 2 else 1 end;
      points:=points+1;
      if units=hi and first_point is not null then
        return substring(body from first_point+1 for points-first_point);
      end if;
      exit when units>=hi;
    end loop;
  end if;
  raise exception 'Invalid UTF-16 boundary' using errcode='P1010';
end $$;

do $$
declare bounds int[];
begin
  if current_setting('server_encoding')<>'UTF8' then raise exception 'Expected UTF8'; end if;
  if pg_temp.slice_utf16('📍Café 👩🏽‍💻東京',2,15) is distinct from 'Café 👩🏽‍💻'
    then raise exception 'Unicode conversion mismatch'; end if;
  foreach bounds slice 1 in array array[[0,1],[1,2],[-1,2],[0,3],[2,2],[2,0]] loop
    begin
      perform pg_temp.slice_utf16('📍',bounds[1],bounds[2]);
      raise exception 'Invalid offset accepted';
    exception when sqlstate 'P1010' then null; end;
  end loop;
end $$;

-- Validate a complete ordered quote against the independently bound extraction.
create function pg_temp.store(candidate jsonb) returns void language plpgsql as $$
declare
 b jsonb; r jsonb; i jsonb; s proof.source; page jsonb; pos int; prev_end int; prev_page int;
 start_at int; end_at int; combined text; anchor uuid;
begin
 if exists(select from proof.source_changes)
   then raise exception 'Stale extraction group' using errcode='P1013'; end if;
 if (select count(*) from proof.source)<>3 or not exists (
    select from proof.source a join proof.source b on a.sha=b.sha and a.meeting<>b.meeting
    join proof.source m on m.meeting=b.meeting and m.kind='minutes' and m.part=2
    where a.kind='agenda' and b.kind='agenda' and a.part=1 and b.part=2)
   then raise exception 'Invalid part inventory' using errcode='P1010'; end if;
 for b in select * from jsonb_array_elements(candidate->'bundles') loop
   select * into strict s from proof.source where version=(b#>>'{refs,0,documentVersionId}')::uuid;
   if b->>'field'='section' then
     if s.kind<>'minutes' then raise exception 'Wrong section source' using errcode='P1010'; end if;
   else
     select value into strict i from jsonb_array_elements(candidate->'items') where value->>'id'=b->>'item';
     if s.part<>1 or s.kind<>'agenda' or s.meeting is distinct from (i->>'meeting')::uuid
       then raise exception 'Not canonical' using errcode='P1010'; end if;
   end if;
   pos:=0; prev_end:=null; prev_page:=null; combined:='';
   for r in select * from jsonb_array_elements(b->'refs') loop
     pos:=pos+1;
     if (r->>'documentVersionId')::uuid is distinct from s.version or r->>'sha256' is distinct from s.sha
       or r->>'parserVersion' is distinct from s.parser or r->>'engine' is distinct from s.engine
       or r->>'extractionHash' is distinct from s.hash
       then raise exception 'Source mismatch' using errcode='P1010'; end if;
     start_at:=(r->>'charStart')::int; end_at:=(r->>'charEnd')::int;
     if prev_end is not null and (start_at<>prev_end+1 or (r->>'pageNumber')::int<>prev_page+1)
       then raise exception 'Overlapping or unordered pages' using errcode='P1010'; end if;
     select value into page from jsonb_array_elements(s.layout)
       where value->'pageNumber'=r->'pageNumber' and value->'sectionLabel'=r->'sectionLabel'
         and value->'htmlStart'=r->'htmlStart';
     if page is null or pg_temp.slice_utf16(page->>'text',start_at-(page->>'start')::int,
          end_at-(page->>'start')::int) is distinct from r->>'excerpt'
       or regexp_replace(pg_temp.slice_utf16(page->>'raw',(r->>'rawStart')::int,
            (r->>'rawEnd')::int),'[[:space:]]+',' ','g') is distinct from r->>'excerpt'
       then raise exception 'Unresolvable range' using errcode='P1010'; end if;
     insert into legation.evidence_spans(id,document_version_id,parser_version,page_number,section_label,char_start,char_end,excerpt)
       values ((r->>'id')::uuid,s.version,s.parser,(r->>'pageNumber')::int,r->>'sectionLabel',start_at,end_at,r->>'excerpt');
     if pos=1 then
       anchor:=(r->>'id')::uuid;
       if b->>'field'='title' then
         insert into legation.agenda_items(id,meeting_id,section_key,section_label,item_number,kind,original_title,consent_group,title_span_id)
           values ((i->>'id')::uuid,s.meeting,i->>'section',i->>'label',i->>'number',
             (i->>'kind')::legation.item_kind,i->>'title',i->>'consent',anchor);
       elsif b->>'field'='date' then
         insert into legation.extracted_facts(item_id,span_id,fact_key,verbatim_value)
           values ((b->>'item')::uuid,anchor,'date',b->>'text');
       end if;
       insert into proof.bundle values ((b->>'id')::uuid,(b->>'item')::uuid,b->>'field',s.version,
         b->>'text',jsonb_array_length(b->'refs'));
     end if;
     insert into proof.member values ((b->>'id')::uuid,pos,(r->>'id')::uuid,
       (r->>'rawStart')::int,(r->>'rawEnd')::int,(r->>'htmlStart')::int,r->>'itemParserVersion');
     combined:=combined||case when pos=1 then '' else ' ' end||(r->>'excerpt');
     prev_end:=end_at; prev_page:=(r->>'pageNumber')::int;
   end loop;
   if combined is distinct from b->>'text' or (b->>'field'='title' and combined is distinct from i->>'title')
     then raise exception 'Incomplete text' using errcode='P1010'; end if;
 end loop;
 -- The test caller pins the entire parser output separately, including fact ownership.
 if candidate is distinct from (select data from fixture) then
   raise exception 'Candidate differs from approved synthetic plan' using errcode='P1011'; end if;
end $$;

do $$
declare
 p jsonb := (select data from fixture); bad jsonb; count_before int;
begin
 select count(*) into count_before from legation.evidence_spans;
 for bad in select * from (values
   (jsonb_set(p,'{bundles,0,refs,1,pageNumber}','1')),
   (jsonb_set(p,'{bundles,0,refs,1,charStart}','100')),
   (jsonb_set(p,'{bundles,0,refs,1,documentVersionId}',p#>'{sources,1,version}')),
   (jsonb_set(p,'{bundles,3,refs,0,documentVersionId}',p#>'{sources,1,version}')),
   (jsonb_set(p,'{bundles,0,refs,0,parserVersion}','"obsolete"')),
   (jsonb_set(p,'{bundles,0,refs,0,extractionHash}','"other"')),
   (jsonb_set(p,'{items,0,meeting}',p#>'{meetings,1,id}')),
   (jsonb_set(p,'{bundles,1,refs,0,rawEnd}','50000')),
   (p #- '{bundles,0,refs,1}'),
   (jsonb_set(p,'{bundles,3,refs,0,sectionLabel}','"Table 2"')),
   (jsonb_set(p,'{bundles,3,refs,0,htmlStart}','0'))
 ) as cases(x) loop
   begin
     perform pg_temp.store(bad);
     raise exception 'Invalid evidence accepted';
   exception when sqlstate 'P1010' then null; end;
 end loop;
 begin
   perform pg_temp.store(jsonb_set(p,'{items,1,section}',p#>'{items,0,section}'));
   raise exception 'Repeated section identity accepted';
 exception when unique_violation then
   if sqlerrm not like '%agenda_items_printed_identity%' then raise; end if;
 end;
 begin
   perform pg_temp.store(p #- '{bundles,3}');
   raise exception 'Missing final bundle accepted';
 exception when sqlstate 'P1011' then null; end;
 if (select count(*) from legation.evidence_spans)<>count_before
   or exists(select from proof.member) or exists(select from proof.bundle)
   or exists(select from legation.agenda_items where meeting_id in (select meeting from proof.source))
   or exists(select from legation.extracted_facts)
   then raise exception 'Partial state survived'; end if;
 perform pg_temp.store(p);
 if (select count(*) from proof.current_bundles)<>4
   or (select count(*) from proof.member)<>5
   or (select count(*) from legation.agenda_items where item_number='1'
       and meeting_id=(p#>>'{meetings,0,id}')::uuid)<>2
   or not exists(select from legation.extracted_facts where span_id=(p#>>'{bundles,1,refs,0,id}')::uuid
        and item_id=(p#>>'{items,0,id}')::uuid and verbatim_value='October 1, 2027')
   then raise exception 'Incomplete item or fact readback'; end if;
 -- Compare the full ordered reference arrays from SQL, including raw offsets and both parsers.
 if exists (
   select from jsonb_array_elements(p->'bundles') x
   left join proof.bundle b on b.id=(x->>'id')::uuid
   left join legation.agenda_items i on i.id=b.item
   where b.verbatim is distinct from x->>'text' or b.expected<>jsonb_array_length(x->'refs')
     or (b.field='title' and (i.title_span_id is distinct from (x#>>'{refs,0,id}')::uuid
       or i.original_title is distinct from b.verbatim))
     or x->'refs' is distinct from (
       select jsonb_agg(jsonb_build_object(
        'id',e.id,'documentVersionId',e.document_version_id,'sha256',s.sha,
        'extractionHash',s.hash,'engine',s.engine,'parserVersion',e.parser_version,
        'itemParserVersion',m.item_parser,'pageNumber',e.page_number,'sectionLabel',e.section_label,
        'charStart',e.char_start,'charEnd',e.char_end,'excerpt',e.excerpt,
        'rawStart',m.raw_start,'rawEnd',m.raw_end,'htmlStart',m.html_start) order by m.position)
       from proof.member m join legation.evidence_spans e on e.id=m.span
       join proof.source s on s.version=e.document_version_id and s.version=b.version
       where m.bundle=b.id))
   then raise exception 'Citation readback mismatch'; end if;
 begin
   update proof.member set position=9;
   raise exception 'Mutation allowed';
 exception when insufficient_privilege then null; end;
end $$;

-- Revise each agenda independently. Roll back each probe to the same known state.
do $$
declare part_id uuid;
begin
 for part_id in select version from proof.source loop
   begin
     insert into legation.document_versions
       (meeting_id,external_id,kind,source_url,content_type,sha256,byte_size,retrieved_at,supersedes_id)
       select meeting_id,external_id,kind,source_url,content_type,repeat('c',64),1,'2026-01-02Z',id
       from legation.document_versions where id=part_id;
     if exists(select from proof.current_bundles) or not exists(
       select from fixture f join legation.evidence_spans e on e.id=(f.data#>>'{bundles,0,refs,0,id}')::uuid
         and e.document_version_id=(f.data#>>'{sources,0,version}')::uuid)
       then raise exception 'Stale group or retargeted citation'; end if;
     begin
       perform pg_temp.store((select data from fixture));
       raise exception 'Stale input accepted';
     exception when sqlstate 'P1013' then null; end;
     raise exception 'undo revision probe' using errcode='P1012';
   exception when sqlstate 'P1012' then null; end;
 end loop;
 if (select count(*) from proof.current_bundles)<>4 then raise exception 'Probe rollback failed'; end if;
 insert into legation.document_versions
   (meeting_id,external_id,kind,source_url,content_type,sha256,byte_size,retrieved_at)
   select d.meeting_id,'synthetic:alias',d.kind,d.source_url,d.content_type,repeat('d',64),1,'2026-01-02Z'
   from legation.document_versions d join proof.source s on s.version=d.id
   where s.part=2 and s.kind='agenda';
 if exists(select from proof.current_bundles) then raise exception 'Ambiguous root accepted'; end if;
end $$;
rollback;
do $$ begin
 if to_regnamespace('proof') is not null or (select count(*) from legation.document_versions)<>1
   or (select count(*) from legation.evidence_spans)<>1 or (select count(*) from legation.agenda_items)<>1
   then raise exception 'Evidence test did not roll back'; end if;
end $$;
\echo Ordered multi-page and HTML evidence, split provenance, rejection and rollback passed
