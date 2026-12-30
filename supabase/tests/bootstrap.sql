-- Disposable vanilla PostgreSQL only. Simulate Supabase roles and managed tables.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key);
create schema storage;
create table storage.buckets (id text primary key, name text unique, public boolean);
create table storage.objects (bucket_id text references storage.buckets);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select, insert on storage.objects to anon, authenticated;
-- Ensure even a broad unrelated allow policy cannot expose the raw bucket.
create policy fixture_allow on storage.objects for all using (true);
create table auth.sessions (id uuid primary key, user_id uuid, created_at timestamptz default now(), not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$
 select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
 select (auth.jwt()->>'sub')::uuid
$$;
grant usage on schema auth to authenticated;
