-- Repeated printed item numbers. Synthetic rows only, rolled back at the end.
begin;
set local role service_role;
insert into legation.meetings (source_id, external_id, meeting_date)
values ('granicus-view-1','synthetic:clip:1','2000-01-02');

create function pg_temp.add_item(meeting text, section text, number text) returns void
language sql as $$
  insert into legation.agenda_items
    (meeting_id, section_key, section_label, item_number, kind, original_title, title_span_id)
  select m.id, section, upper(section) || ' AGENDA', number, 'unknown', '[SYNTHETIC]', s.id
  from legation.meetings m, legation.evidence_spans s where m.external_id = meeting;
$$;

-- The same number in two sections, and in two meetings, is a different item.
select pg_temp.add_item('synthetic:clip:0','action','1');
select pg_temp.add_item('synthetic:clip:0','workshop','1');
select pg_temp.add_item('synthetic:clip:1','action','1');

do $$
declare section text;
begin
  begin
    perform pg_temp.add_item('synthetic:clip:0','action','1');
    raise exception 'Duplicate item in one section';
  exception when unique_violation then null;
  end;
  foreach section in array array['', 'Action', '8:30 action', null] loop
    begin
      perform pg_temp.add_item('synthetic:clip:0', section, '9');
      raise exception 'Invalid section accepted: %', section;
    exception when check_violation or not_null_violation then null;
    end;
  end loop;
  if (select count(*) from legation.agenda_items where item_number = '1') <> 3
    then raise exception 'Repeated numbers were lost'; end if;
end $$;
rollback;
