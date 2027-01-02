-- No change to the existing enum. Exercise an alternative in a disposable table only.
\set ON_ERROR_STOP on
begin;
set local role service_role;
do $$
begin
  if 'no_action'=any(enum_range(null::legation.decision_state)::text[])
    then raise exception 'Reassess the no-action gate against the changed enum'; end if;
end $$;
create temp table outcome_example (
  state text not null check(state in ('no_action','unknown_pending_minutes')),
  explicit_record boolean not null,
  motion text, vote_count integer,
  check ((state='no_action')=explicit_record),
  check (motion is null and vote_count is null)
);
insert into outcome_example values ('no_action',true,null,null), ('unknown_pending_minutes',false,null,null);
do $$
declare bad outcome_example;
begin
  for bad in select * from (values
    ('no_action',false,null::text,null::int),
    ('unknown_pending_minutes',true,null,null),
    ('no_action',true,'adopted wording',null),
    ('no_action',true,null,0)
  ) as v loop
    begin
      insert into outcome_example select bad.*;
      raise exception 'Incompatible example accepted';
    exception when check_violation then null; end;
  end loop;
end $$;
rollback;
\echo Current enum gap and temporary no-action distinction verified
