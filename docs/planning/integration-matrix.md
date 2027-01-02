# Private integration rehearsal

Run `node_modules/.bin/vitest run src/reader/record-lifecycle.test.tsx` with the repository dependencies and Poppler. The [two lifecycle tests](../../src/reader/record-lifecycle.test.tsx) use one invented meeting with two parts and alternate minutes scenarios. They render React in memory. The fixture forbids application configuration, live reviewer and storage imports and checks that fetch stays unused. No application route or benchmark evaluation is involved.

| Boundary | Exercised offline | Still required before live use |
| --- | --- | --- |
| #09–11 archive and evidence | Four planned versions, complete readback, extraction pins, section-aware item identity and resolution of every visible claim and timeline range. [Disposable PostgreSQL 17.12](../../sandbox/check-postgres.sh) baseline, rollback-only recurrence proof and [synthetic adapter contention](../../sandbox/archive-reconciliation.md#transactional-adapter-rehearsal) passed | Live stream mapping, root audit, approved migration, approved ordered span storage, private human labels and item acceptance |
| #10–11 ordered evidence | [Disposable PostgreSQL proof](../../sandbox/ordered-evidence.md) preserves five ordered citations and two source meetings, rejects corrupt batches and fences revised or ambiguous sources | Define Unicode offsets, fact occurrence and versioned group keys, verify independent inventory and enforce privileged writes before migration review |
| #12–13 decision and jobs | Two-part synthetic decision, five committed memory receipts, explicit no action and missing minutes | Approved source authority, versioned no-action representation (current SQL and v1 both omit it), durable leases and recovery |
| #15–16 drafts and validation | Scripted v1 output with a cited but incorrect $900 cap fails review. The corrected draft distinguishes a $400 proposal and $300 adopted cap. | Broader semantic review, authenticated version storage, provider privacy and cost controls |
| #17–19 review and correction | Mock authorization, version locks, withdrawal, identical replacement requiring fresh review and separate simulated release | Live session checks, transactional invalidation, private audit and independent release authority |
| #22–27 reader | Stable ID, generic withdrawal, redaction, directory, meeting, detail and highlights from one current snapshot | Database visibility, cache purge, authorized links, approved Highlights policy and private correction intake |
| #31 operational health | [Read-only snapshot](../../src/jobs/health.mts) of selected current generations, stage failures, last attempt and completion, coverage, pending ledgers, pause and synthetic call warnings | Durable telemetry, real budget policy, access controls, pause enforcement and alerts |

Run `node_modules/.bin/vitest run src/jobs/health.test.ts`. Supply one current ledger per item and one scripted client per mock worker. A stale count includes incomplete jobs. Completion times use the injected clock. An operator pause is an input only. Attempt counts do not estimate money or tokens.

The wrong amount never becomes visible. The later withdrawal exercises a separate review cycle with unchanged corrected content. A new release marker alone cannot substitute for fresh review. The tests rebuild projections from current inputs. They cannot invalidate a previously delivered browser copy or prove a distributed cache was cleared.

For separate keyboard and layout checks, run `node scripts/check-review.mts` and `node scripts/check-reader.mts` with `LEGATION_BENCHMARK_CHROMIUM` pointing at an installed Chromium executable. No acceptance or deployment follows from these checks.
