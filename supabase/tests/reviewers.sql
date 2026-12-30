begin;
insert into auth.users values ('10000000-0000-0000-0000-000000000001'), ('10000000-0000-0000-0000-000000000002');
insert into legation_auth.reviewers(user_id) values ('10000000-0000-0000-0000-000000000001');
insert into auth.sessions(id,user_id) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002');
set local role anon;
do $$ begin
  perform public.legation_reviewer_access();
  raise exception 'Anonymous access';
exception when insufficient_privilege then null;
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002","session_id":"20000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false,"aal":"aal2","user_metadata":{"admin":true}}';
do $$ begin
  if public.legation_reviewer_access() then raise exception 'Ordinary user admitted'; end if;
  begin
    insert into legation_auth.reviewers(user_id) values(auth.uid());
    raise exception 'Self grant';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","session_id":"20000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false,"aal":"aal1"}';
do $$ begin
  if public.legation_reviewer_access() then raise exception 'Missing MFA'; end if;
end $$;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","session_id":"20000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false,"aal":"aal2"}';
do $$ begin
  if public.legation_reviewer_access() is not true then raise exception 'Reviewer denied'; end if;
  begin
    perform * from legation.summary_versions;
    raise exception 'Direct table access';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  if (select count(*) from legation_auth.audit where action='access') <> 1 then raise exception 'Missing audit'; end if;
end $$;
savepoint granted;
update auth.sessions set created_at = now() - interval '16 minutes';
set local role authenticated;
do $$ begin
  if public.legation_reviewer_access() then raise exception 'Expired session'; end if;
end $$;
rollback to granted;
delete from auth.sessions;
set local role authenticated;
do $$ begin
  if public.legation_reviewer_access() then raise exception 'Ended session'; end if;
end $$;
rollback to granted;
delete from legation_auth.reviewers;
set local role authenticated;
do $$ begin
  if public.legation_reviewer_access() then raise exception 'Revoked role'; end if;
end $$;
rollback;
