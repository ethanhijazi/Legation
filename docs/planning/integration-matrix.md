# Private integration rehearsal

Run `node_modules/.bin/vitest run src/reader/record-lifecycle.test.tsx` with the repository dependencies and Poppler. The [two lifecycle tests](../../src/reader/record-lifecycle.test.tsx) use one invented meeting with two parts and alternate minutes scenarios. They render React in memory. The fixture forbids application configuration, live reviewer and storage imports and checks that fetch stays unused. No application route or benchmark evaluation is involved.

| Boundary | Exercised offline | Still required before live use |
| --- | --- | --- |
| #09–11 archive and evidence | Four planned versions, complete readback, extraction pins, section-aware item identity and resolution of every visible claim and timeline range | Disposable PostgreSQL testing, ordered span storage, private human labels and item acceptance |
| #12–13 decision and jobs | Two-part synthetic decision, five committed memory receipts, explicit no action and missing minutes | Approved source authority, no-action representation, durable leases and recovery |
| #15–16 drafts and validation | Scripted v1 output with a cited but incorrect $900 cap fails review. The corrected draft distinguishes a $400 proposal and $300 adopted cap. | Broader semantic review, authenticated version storage, provider privacy and cost controls |
| #17–19 review and correction | Mock authorization, version locks, withdrawal, identical replacement requiring fresh review and separate simulated release | Live session checks, transactional invalidation, private audit and independent release authority |
| #22–27 reader | Stable ID, generic withdrawal, redaction, directory, meeting, detail and highlights from one current snapshot | Database visibility, cache purge, authorized links, approved Highlights policy and private correction intake |

The wrong amount never becomes visible. The later withdrawal exercises a separate review cycle with unchanged corrected content. A new release marker alone cannot substitute for fresh review. The tests rebuild projections from current inputs. They cannot invalidate a previously delivered browser copy or prove a distributed cache was cleared.

For separate keyboard and layout checks, run `node scripts/check-review.mts` and `node scripts/check-reader.mts` with `LEGATION_BENCHMARK_CHROMIUM` pointing at an installed Chromium executable. No acceptance or deployment follows from these checks.
