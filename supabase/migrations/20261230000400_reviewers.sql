-- #17. Only the migration owner provisions or removes reviewers.
create schema legation_auth;
revoke all on schema legation_auth from public, anon, authenticated, service_role;
grant usage on schema legation_auth to authenticated;

create table legation_auth.reviewers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
create table legation_auth.audit (
  event_id uuid primary key default gen_random_uuid(),
  actor uuid not null,
  action text not null check (action in ('grant', 'revoke', 'access')),
  occurred_at timestamptz not null default now()
);
alter table legation_auth.reviewers enable row level security;
alter table legation_auth.audit enable row level security;
revoke all on all tables in schema legation_auth from public, anon, authenticated, service_role;

create function legation_auth.audit_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into legation_auth.audit(actor,action) values(new.user_id,'grant');
  else
    insert into legation_auth.audit(actor,action) values(old.user_id,'revoke');
  end if;
  return null;
end $$;
revoke all on function legation_auth.audit_change() from public, anon, authenticated, service_role;
create trigger reviewer_changes after insert or delete on legation_auth.reviewers
for each row execute function legation_auth.audit_change();

-- No caller-supplied identity, metadata role or service-role shortcut.
create function legation_auth.check_reviewer() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  claims jsonb := auth.jwt();
  subject uuid := auth.uid();
begin
  if claims->>'aal' is distinct from 'aal2'
     or claims->>'role' is distinct from 'authenticated'
     or claims->>'is_anonymous' is distinct from 'false'
     or not exists (
       select 1 from legation_auth.reviewers r join auth.sessions s on s.user_id = r.user_id
       where r.user_id = subject and s.id = (claims->>'session_id')::uuid
         and s.created_at >= r.granted_at
         and s.created_at > now() - interval '15 minutes'
         and (s.not_after is null or s.not_after > now())
     ) then
    return false;
  end if;
  insert into legation_auth.audit(actor, action) values(subject, 'access');
  return true;
end $$;
revoke all on function legation_auth.check_reviewer() from public, anon, authenticated, service_role;
grant execute on function legation_auth.check_reviewer() to authenticated;

create function public.legation_reviewer_access() returns boolean
language sql security invoker set search_path = '' as $$
  select legation_auth.check_reviewer();
$$;
revoke all on function public.legation_reviewer_access() from public, anon, authenticated, service_role;
grant execute on function public.legation_reviewer_access() to authenticated;
