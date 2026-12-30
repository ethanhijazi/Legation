# Database boundary for card #05

Apply the SQL files in `migrations/` in filename order to a clean development
Supabase database with Auth and Storage initialized. Use the migration owner.
Keep `legation` out of the exposed schemas. Never apply the test bootstrap or
synthetic seed to a hosted project. The seed contains only a draft and placeholder
metadata. It does not upload a document.

## Access model

- The backend needs a trusted database connection with the grants of
  `service_role`. Internal tables use RLS with no client policies. Content and
  evidence are append-only for the backend. Only job progress, ingestion state
  and publication state have update grants.
- The only reader grant is SELECT on `public.published_proposals`. This
  security-barrier view runs with the migration owner's access by design.
  Keep its column list explicit. A published revision needs a matching latest
  publish review and passed validation. Tied latest records fail closed.
  Only the audited Granicus agenda viewer URL forms are public.
- The raw bucket is private. A restrictive storage policy blocks ordinary users
  even if another permissive policy allows access. Never expose a service key.
- Meeting dates use county local dates. Instants use timestamptz. Absent
  decisions stay null. Job success and editorial approval imply no government
  action. Reviewer authorization, citation validation and source invalidation
  still require their respective application workflows.

## Rebuild and test

Run from this directory against an **empty disposable PostgreSQL 17 cluster**
as a superuser with the default database selected.

```sh
psql -X -v ON_ERROR_STOP=1 -f tests/run.sql
```

The CI database job runs the same command. The bootstrap creates stand-ins
for Supabase roles, Auth users and Storage tables. It must never run on Supabase
itself. The test transaction rolls back its temporary publications. Discard
the cluster after testing. Add future migrations to `tests/run.sql` in order.

Migration `20261230000300_item_sections.sql` identifies items by meeting, section and
printed number, and adds `item_section` to the public view. It stops if
`agenda_items` already has rows, because their sections cannot be guessed.

A passing local test verifies PostgreSQL permissions and constraints. Before
deployment, verify migration ownership, Data API grants and raw object access
against the actual development Supabase project.
