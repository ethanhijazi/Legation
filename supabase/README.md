# Supabase Database Boundary

Versioned Postgres migrations, Row-Level Security (RLS) policies, and clearly marked synthetic local seed fixtures will live in this directory starting in **Trello Card `#05 · Create database schema, migrations & access rules`**.

Rules:

- Keep ingestion state, review/publication state, and government decision state strictly separate.
- Enforce least-privilege RLS so anonymous and ordinary authenticated users can read only approved published content.
- Keep raw official source documents in private storage buckets and never expose service-role keys to browser bundles.
