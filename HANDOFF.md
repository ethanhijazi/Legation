# Legation agent handoff

**Current task — [#07 Human-checked benchmark](https://trello.com/c/ld9tvipD), started on Ethan's instruction and still open.**
**Next action:** Keep all holdouts sealed. In the configured development archive environment, follow the [owner checklist](docs/owner-review.md), run `pnpm benchmark:review` and give Ethan the private `.benchmark/worksheet-20-blind.html` file. The [blind worksheet instructions](README.md#human-checked-benchmark-07-in-progress) include the evaluation-only generation command. Reviewed labels for 1319, 1314, 1315 and 1332 remain pinned. Human evaluation and the unresolved 1332 kind still gate #11 and #12. No accuracy gate has passed.

**Private clickable prototype · 2027-01-02.** Branch `dev/legation-clickable` starts at verified main `579df8b` after PR #7 and the brand restyle. [Download the tested ZIP](docs/Legation-prototype.zip) or use the [local launcher](README.md#private-clickable-prototype). The guided React walkthrough includes one invented split meeting with six precomputed review states from the TypeScript fixture ports. Three other display-only examples cover explicit no action, a routine report and missing minutes. These never enter the summary or approval pipeline. Entering Mock review rewinds the item. No Next.js route, live login, hosted writes, publication, benchmark work or card acceptance. The managed browser blocks direct file URLs. Chromium exercised the identical HTML bytes on a temporary loopback URL and denied a simulated hosted origin. System font fallbacks apply in the portable demo.

**Checks.** Node 24, Poppler and installed Chromium. `vitest run` passed 172 tests across 24 files on rerun after one timeout under concurrent load. `tsc --noEmit --incremental false`, `eslint .` and Prettier on changed files passed. Ran `node scripts/check-prototype.mts`, `node scripts/check-reader.mts`, `node scripts/check-review.mts` and `node sandbox/browser/check.mjs` with `LEGATION_BENCHMARK_CHROMIUM=/usr/bin/chromium`. A clean temporary checkout without local environment files passed `next build` using offline Google font mocks and `node scripts/check-shell.mts` including production fixture isolation and the meeting link. Real font loading and manual assistive technology checks remain unverified. The updated ZIP also contains four screenshots, START.txt and a Python 3 loopback launcher. Verified all seven extracted files byte-for-byte and ran `node scripts/check-prototype.mts --extracted` against the packaged HTML via `python3 -I launch.py` on Linux at 375 and 1280 px. No external requests observed. Mac hardware and Safari remain untested. ZIP SHA-256 `43f02c174ed4d0e31da1a6ffe4bdfd65e44ff9e71dc7ba19d4d3d20804da437a`. Extract and open locally. No deployment or merge.

Live Trello #07 was checked again on 2027-01-02 and remains in Needs review. Other statuses below reflect the earlier snapshot. The [Trello board](https://trello.com/b/w91WSo0x/legation) supplies the roadmap. Live board checked 2026-12-31. #04 is Done. #07, #11, #14, #17, #21 and #29 are in Needs review. The table below reports repository evidence and prior development checks. Check the live board and [acceptance gates](docs/acceptance-v0.1.md) before changing status.

**Delegated offline work** — [Sandbox commands and evidence](sandbox/README.md). [Private browser rehearsal](sandbox/browser/README.md) now covers local review through reader withdrawal. Run `python3 -B sandbox/browser/serve.py` from the repository root. This is separate from the human benchmark. No downstream cards were moved or accepted.

**2027-01-02 · Unicode citation checkpoint from f6f4fa3.** [Offset contract](sandbox/ordered-evidence.md#limits-before-integration). The parser retains UTF-16 coordinates and rejects split graphemes. The conversion remains isolated in the PostgreSQL test. Passed 27 focused Vitest tests in extraction and agenda reconciliation, `bash sandbox/check-postgres.sh --evidence` on disposable PostgreSQL 17.12, TypeScript no-emit, changed-file ESLint and Prettier. Next verify segmentation version and whitespace parity before integration. No migration or prototype changes.

**2027-01-02 · #10/#11 evidence storage proof on dev/legation-clickable from 15f7b09.** [Runbook and limits](sandbox/ordered-evidence.md). `bash sandbox/check-postgres.sh --evidence` passed on isolated PostgreSQL 17.12, including all five reference readbacks, two item 1s, split meetings, invalidation, role denials, batch rollback and a separate temporary no-action compatibility check. Passed 11 focused and 173 total Vitest tests, TypeScript no-emit, changed-script ESLint, Bash syntax and formatting checks. Nothing was migrated. Before integration review UTF-16 offset handling, repeated fact keys, split-group identity and the authorized transaction boundary. Keep the v1 no-action block, #07 review, #11 acceptance and #12 gates intact.

**2027-01-02 · #09 synthetic transaction candidate, dev/legation-clickable from 7c9ac57.** The project lead approved occurrence identity for isolated tests only. [Reproduction and gates](sandbox/archive-reconciliation.md#transactional-adapter-rehearsal). Both `bash sandbox/check-postgres.sh` and `bash sandbox/check-postgres.sh --adapter` passed on cached PostgreSQL 17.12 with networking disabled. The latter exercises the shared planner and real SQL under ordered locks with two clients. Five versions survived across two invented meetings, replay inserted zero, and the original evidence UUID remained stable. Stale plans, duplicate-root aliases, conflicting UUIDs, partial failure and corrupt readback were rejected. Both databases were removed. No active migration, grants, real source access, merge or change to normal recurrence rejection. Also passed 12 targeted reconciliation tests, 173 full Vitest tests, 16 Python reconciliation tests, TypeScript no-emit, ESLint, changed-file Prettier and Bash syntax. Next review the real meeting/kind key, existing roots and attachment collisions, independent inventory generation and cooperative writer permissions before considering a separately authorized development audit. #09 synchronization remains open.

**2027-01-02 · #09 SQL checkpoint on dev/legation-clickable, based on 12731c6.** [Reproduce the PostgreSQL checks](sandbox/archive-reconciliation.md#disposable-postgresql-verification--2027-01-02) with `bash sandbox/check-postgres.sh`. The cached PostgreSQL 17.12 image passed run.sql and archive-plan.sql in one fresh, network-disabled database. Current SQL rejects A → B → A atomically. The [separate proposal](supabase/tests/recurring-hash-proof.sql) retained three revision UUIDs, shared A bytes by path, preserved the citation and rolled back all DDL. Two sessions confirmed lock exclusion and commit visibility on the restored baseline. Containers were removed. Also passed `bash -n sandbox/check-postgres.sh`, 16 Python reconciliation tests, 11 targeted Vitest reconciliation tests and the full 172 tests. No active migration, planner behavior change or live archive access. Next review the stream identity and duplicate-root audit, then test the proposed adapter under contention in isolation. The earlier scratch PostgreSQL limitation below is historical.

**Clip 20 cache check.** No corresponding agenda or minutes manifest directories, named local PDF pair or existing blind worksheet were found in this checkout. The documented command uses private development storage, so it was not run. No credential or holdout contents were accessed. The next owner action above is unchanged.

**Upstream #09** — [Read-only planner and readback](src/documents/reconcile.mts) · [Synthetic entry-point tests](src/documents/reconcile.test.ts) · [Optional PostgreSQL regression](supabase/tests/archive-plan.sql) · [Offline reconciliation and Postgres checklist](sandbox/archive-reconciliation.md). Run `python3 -B sandbox/reconcile.py` for the disposable synthetic exercise. Real Postgres synchronization remains open.

**Offline integration** — [Lifecycle verification and remaining gates](docs/planning/integration-matrix.md). No real release or acceptance.

## Resume in a fresh checkout

1. Read [AGENTS.md](AGENTS.md). Check `git status -sb`, `git fetch origin` and `git log -5 --oneline --decorate`. Compare the active branch with `origin/main` and preserve local edits. An environment replacement previously lost uncommitted files.
2. Use Node 24, the pinned pnpm version and Linux packages `poppler-utils` and `util-linux`. Follow [README setup](README.md#local-setup). Run `pnpm install --frozen-lockfile` and `pnpm test`. Tests use synthetic inputs and need no county access.
3. If development Supabase credentials are available, run the first two checks against the pinned originals. They write nothing to Supabase. `items:check` and the other two commands regenerate ignored local JSON from the same immutable versions.

```sh
LEGATION_APP_ENV=development pnpm extract:check
LEGATION_APP_ENV=development pnpm items:check
LEGATION_APP_ENV=development pnpm extract granicus:view=1:clip=1319 agenda fa97f6d1-fc0e-42af-8d21-8e3038e3fe93
LEGATION_APP_ENV=development pnpm extract granicus:view=1:clip=1319 minutes beb7e593-1735-4650-ab10-69bf207dc579
```

The [check script](scripts/check-extraction.mts) pins both hashes. Expected coverage is five agenda pages and 31 minutes sections, including 27 tables. It verified 1,549 agenda and 3,880 minutes token positions. This checks text locations only. If credentials are unavailable, continue with synthetic tests and record the skipped live check.

**Cloud environment check, 2026-12-30** (base `56b5f58`, Claude Code on the web, Node 24.24.0): `pnpm smoke:dev` with `NODE_USE_ENV_PROXY=1` passed Supabase and Gemini model metadata. The Vercel check did not run: `VERCEL_PREVIEW_URL` is unset, and both preview hosts on the network allowlist redirect to Vercel Authentication. Verify the preview's development banner in a signed-in browser. `pnpm extract:check` passed (1,549 agenda and 3,880 minutes tokens). The Trigger.dev task was not run. #06 stays open for those two checks. In this environment the Gemini key is a proxy-injected network secret and `GEMINI_API_KEY` is a placeholder. Keep the Supabase service key as an environment variable: a network secret would also replace the anon key in denial tests.

**Overnight branch, 2026-12-30.** See [OVERNIGHT_HANDOFF.md](OVERNIGHT_HANDOFF.md).
The blind worksheet now supports PDF and HTML minutes under the evaluation gate. No holdouts were accessed.
After saved Cloud startup failed, the separate Dot scratch checkout passed pnpm and browser checks. See the dated evidence below.
Live #07 and #11 are in Needs review. The #07 completion flag remains set despite incomplete human evaluation. Do not start #12, store items or tune the parser on holdouts. Without the development Supabase credentials, only the synthetic tests run.

**Brand restyle, 2026-12-31** (merged into `main`): the web app now follows the brand kit (layout only, no behavior change). `pnpm format:check`, `lint`, `typecheck`, `test`, `build` and `shell:check` passed. The build downloads Google Fonts once. Keyboard and screen reader checks by hand were not run. `explainer/` is unchanged.

## Progress by Trello card

| Cards                                | Evidence and remaining work                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #00–#04                              | [Release scope](docs/product-v0.1.md), [source audit](docs/sources/comal-commissioners-court.md) and Next.js scaffold exist. Live #01, #03 and #04 are complete. Owner account protections, budgets and alerts for #02 need separate confirmation.                                                                                                                                              |
| [#05](https://trello.com/c/pJcfFXPY) | [Supabase migrations and access tests](supabase/README.md) exist. Use a disposable database for synthetic seeds and access tests. Check hosted migration state separately.                                                                                                                                                                                                                      |
| [#06](https://trello.com/c/a1I62tz3) | [Development checks](README.md#development-services-card-06) and a Trigger.dev smoke task exist. Private Supabase reads and writes were verified. Verify current worker, preview and Gemini connectivity when needed. A ready worker alone does not prove a task completed.                                                                                                                     |
| [#07](https://trello.com/c/ld9tvipD) | [Selection, worksheet and scorer](README.md#human-checked-benchmark-07-in-progress) exist. Ethan approved eight meetings on 2026-12-30: five development and three holdout. All 16 documents are in private development storage. Clips 1319, 1314, 1315 and 1332 have reviewed labels; clip 20 and the three holdouts have none. PDF and HTML blind rendering tested synthetically.             |
| [#08](https://trello.com/c/pvcRSSHH) | [Discovery](src/discovery/) found the October 22 meeting, clip 1319. Offline and live indexes are local SQLite files. Scheduled collection is off.                                                                                                                                                                                                                                              |
| [#09](https://trello.com/c/YOJtYevz) | [Archive](src/documents/) verified the agenda PDF and HTML minutes in private development storage. Reruns reused versions. Manifests live in the bucket. Postgres synchronization remains open.                                                                                                                                                                                                 |
| [#10](https://trello.com/c/CrFY7BsN) | [Extraction](src/extraction/) preserves raw and normalized text, versions and citation locations. Output stays in `.discovery/extractions/`. OCR is disabled. The development pair passed. Full benchmark validation awaits #07.                                                                                                                                                                |
| [#11](https://trello.com/c/DJ6BFXTm) | [Parsing](src/parsing/) reads the 2026 HTML minutes and the 2019 and 2026 agendas among the development meetings, with section identity, titles, kinds, attachments and cited title facts. A [migration](supabase/migrations/20261230000300_item_sections.sql) replaces the item number constraint. It is tested locally and not applied to the hosted project. Accuracy is unproven until #07. |
| #12–#13                              | [#12](https://trello.com/c/dxXIS1mw) traces a real agenda item to a recorded outcome. [#13](https://trello.com/c/YAKtHngL) adds scheduling and retries. Neither has started. Keep these separate.                                                                                                                                                                                               |
| #14                                  | [Editorial rubric](docs/neutrality-and-publication.md) and [schema](docs/summary-v1.schema.json) drafted on dev/legation-overnight. Needs Ethan and #07 review. Synthetic V8 subset checks only. #15 names OpenAI but D-11 specifies Gemini. Resolve before implementation.                                                                                                                     |
| #29                                  | [Verification memo](docs/polling-and-verification.md) drafted 2026-12-30. Needs review. Six primary links checked and contract topics scanned. No integration or live tests. Ethan must review D-06, access and privacy.                                                                                                                                                                        |
| Other #15–#38                        | Follow Gates 3–6 for editorial controls, public features, security and pilot launch. No release approval is implied here.                                                                                                                                                                                                                                                                       |

## State of #11

- **Repeated numbers are solved for this pair.** Clip 1319 prints Action 1–4, Workshop 1–2, then Action resumes at 5–25. Identity is meeting, section and printed number. The key drops the clock time (8:30 AM on the agenda, 8:31 AM in the minutes) and "CONTINUED". See [README](README.md#agenda-and-minutes-items-11-in-progress).
- **Parsed is not proven.** The rules were shaped by the five development meetings, so passing on them says little about others. Consent groups are tested only with synthetic text, because no parsed development agenda has a consent section.
- **Remaining for #11:** compare with reviewed #07 labels, apply the migration to the development database, then store items. Storage also needs the open #09 Postgres synchronization.
- **Owner decisions, 2026-12-30:** proclamations on the action agenda count as actionable items. When a revised agenda renumbers items, send it to Ethan and never match items automatically. The v3 parser now withholds keys on all revised agendas. Owner identity resolution and storage remain open.
- **For #12, from reading the minutes.** Item 10's agenda title says Lot 1542RR. In the minutes, county staff call that a typo and the motion establishes Lot 1540RR. Item 25 is titled only "EXECUTIVE SESSIONS:", but its text contains a public vote on a release agreement. Items 20 and 21 record no action. The parser leaves all of this uninterpreted.

## First reviewed labels: clip 1319 (2026-12-30)

- **How the review was done.** An AI assistant filled in the worksheet. The first file named the AI as reviewer. Ethan then put his name on the same answers and confirmed in chat that he personally checked all 27 items against the page images. The labels are `assisted`, which is weaker evidence than `blind`.
- **One owner decision.** The AI had put the Chapter 551 text into item 25's title. Ethan decided the title is only "EXECUTIVE SESSIONS:". That edit was made to his file before saving, and the note on item 25 records it.
- **Score, `legation-items-v3`.** 27 of 27 items found, none extra, and 27 of 27 on title, kind, presenter, amounts, dates and attachments. Before the item 25 decision the title score was 26 of 27. The parser's rules were shaped by this meeting, so this is a regression check and not an accuracy claim.
- **Outcomes are labelled but not scored**, because the parser does not interpret them until #12.
- **PR #4 check.** On `10fb3ee`, format, lint, types, 88 tests, build, `extract:check`, `items:check` and `tests/run.sql` (PostgreSQL 16) passed. v3 parses the five development meetings with no lost keys. The site was opened in Chromium at 390 and 1280px. No sign-in was made against hosted Supabase. Migrations 00300 and 00400 are not recorded as applied there.
- **Fixed: shared progress.** 1314 and 1315 share an agenda, and saved worksheet progress was keyed by agenda only. Finished 1314 answers opened as finished on 1315. The key now includes the meeting and minutes. Chromium confirmed 1315 opens at 0 of 35. Discard any 1314 or 1315 worksheet built before this fix.
- **Blind progress.** Drafts now use meeting and both source hashes. Reopen the same offline file in the same browser profile.

## Reviewed labels for 1314, 1315 and 1332 (2026-12-30)

- **How the review was done.** An AI assistant filled in all three. Ethan confirmed in chat that he checked all 71 items himself. The method was changed from `prefilled` to `assisted`, and a note on the first item of each file says so.
- **Owner decision: 1314 and 1315 are one meeting.** Keep one result per item, taken from whichever part recorded it. The labels stay separate because each belongs to one minutes document. In 1315, `no_action` means only that Part 2 records nothing. Every 1315 item has a note pointing to 1314. Never score or publish it as the item's result. #12 must implement the merge, and storage must keep one copy of the 35 items.
- **Executive session titles** are the heading only, following the 1319 decision. Item 31 was shortened in both files before saving.
- **Three parser mistakes were found and fixed in `legation-items-v4`.** Amounts kept a following comma ("$29,260,"). Two file names on one printed line became one attachment. "Non-" at a line end became "Non- Capital". The agenda text confirmed all three. Across the five development meetings nothing else changed.
- **Scores with v4.** 1319: 27 of 27 on every field. 1314 and 1315: 35 of 35 on every field, for the same shared agenda. 1332: type is 0 of 1, all other fields 1 of 1. Before the fixes, 1314 had 33 of 35 amounts and 34 of 35 attachments. These meetings shaped the rules, so this is a regression check.
- **Open mismatch.** Ethan labelled 1332 "Canvass results" an action item. The parser returns unknown and holds it for review. No rule was added for one example.
- **For #12.** 1314 item 2 has a motion and second but no recorded vote, and is labelled unclear. 1315's minutes cite Local Government Code Chapter 252 where the agenda cites Chapter 262.

## Next steps for #07

- **Downloads are done.** Ethan's permission covered those seven meetings once. The Granicus `robots.txt` still excludes unnamed bots, so ask again before any other download.
- **Holdouts (1326, 777, 778) are stored and unopened.** Do not extract, parse or read them. Build their blind worksheet from page images only.
- **Holdout gap.** The 777 and 778 minutes are PDFs, and the minutes parser reads only HTML. Only 1326 can test modern minutes. Consider one more recent regular meeting, with Ethan's approval.
- **Parser gaps from the development meetings are fixed** in `legation-items-v2`: 1315 minutes (items without a video link), the 1314 agenda (nickname in a presenter, numbered executive topics) and the 20 agenda ("(Pct. 1)" with no period). The 1319, 1314, 1315 and 20 agendas and the 1319, 1314 and 1315 minutes parse without issues. Parsing is not accuracy, and these rules were shaped by the same meetings.
- **Left for review on purpose.** 1332 "Canvass results" now has an owner label, but its parsed kind still mismatches. PDF minutes (20) report `pdf-minutes-not-supported`, because the pilot covers recent meetings and those have HTML minutes.
- **Split meetings.** Decided: 1314 and 1315 are one meeting. See the labels section above. Not implemented yet.
- **Agent first pass, at Ethan's request (2026-12-30).** An agent read the 1319 page images and minutes without the parser's answers. It agreed with the parser on every compared agenda field except the type of Action 1. Ethan has an assisted worksheet with 12 of 27 items marked for a closer look. Agreement between two AI readings is not a human label. Never save the agent's answers as labels.
- **Assisted worksheet.** The agent's outcomes are preselected there, so its labels are marked `assisted` and are weaker evidence. The agent's answer file was not kept in Git or storage. Without it, `pnpm benchmark worksheet 1319` rebuilds only the plain version. Ethan has the assisted copy.
- **Clip 20** has PDF minutes. The blank development worksheet supports them. The prefilled command and minutes parser still require HTML. Holdout labels must be `blind`, with no suggestions.

## Operating limits and updates

- Keep the pilot limited to Comal County Commissioners Court. Keep public polling, automatic publication and recurring collection off. The owner confirmed development access. Review [#32](https://trello.com/c/UJa4q5VW) before scheduled production access.
- Reuse stored originals. For approved fresh downloads, follow the [archive instructions](README.md#comal-county-discovery-and-private-document-archive). The verified S3 path-style route preserves the exact bucket and county key. Keep its URL checks and request delays.
- Keep credentials, raw records, local indexes and holdouts out of Git. Record only public identifiers and check results.
- **Refresh this file with every card or material change.** Update the date, verified base revision, progress row, next action, checks, unresolved decisions and owner actions. Keep one current snapshot. Report whether changes are local, pushed or merged. Only record a Trello move after verifying it.
- The worksheet was tested in Chromium, with scripts on and off. It was not tested in Safari.
- Checks for #11 and #07 on 2026-12-30 with Node 24.24.0 passed: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (78 tests), `pnpm build`, `git diff --check`, `pnpm extract:check`, `pnpm items:check`, and `supabase/tests/run.sql` on a disposable PostgreSQL 16 database. CI repeats the build, tests and database checks on PostgreSQL 17. See PR #3 for its result. Rerun applicable checks after changes.

## Overnight #04 · 2026-12-30 UTC

A separate Dot scratch checkout reconstructed all 79 files from GitHub at 8abf70c.
Git tree abd5cb02e4d926ea1a87335024060a88d1f0e0c0 matched before install.
The original failed snapshot remains untouched. Node 24.24.0, pnpm 12.23.0 frozen install,
lint, typecheck, test (80), build, PostgreSQL 17.12 tests/run.sql and pnpm dev passed.
Chromium checked HTTP 200, fixture banner and scope at 390px. Prettier flagged HANDOFF.md,
then both handoffs were formatted. Next generated a local AGENTS.md footer, excluded here.
Python jsonschema Draft 2020-12 schema check passed. No hosted access or approvals.

## Overnight #17 · 2026-12-30 UTC

Added @supabase/supabase-js and lock, src/admin, /admin and login, /api/admin/session,
migration 00400 and disposable SQL tests. See docs/reviewer-access.md for restricted provisioning.
Frozen install, format:check, lint, typecheck, 85 Vitest tests, build, git diff --check,
PostgreSQL 17 tests/run.sql and Chromium anonymous redirect, API denial and failed login passed.
Provider success used synthetic responses. No hosted migration, invitation, enrollment, account
or storage changes. Verify those and recovery in development before enabling reviewer use.
No review actions until #18.

## Overnight #21 · 2026-12-30 UTC

Added the app layout, navigation, home, proposals, example detail, meetings, methodology,
saved and shared record components. See docs/layout-review.md. Runtime rendering prevents
a cached test banner from appearing under a different server environment. Format, lint,
typecheck, 85 tests and build passed. Chromium tested 7 routes at 320, 390 and 1280px,
4 list states, admin redirect and denied API. Local production-mode checks passed with
fixtures off and /proposals/example returning 404. No deployment. Ethan reviews layouts.
No records, account integration, review actions or poll controls added.

## Overnight #07 verification · 2026-12-30 UTC

Updated src/benchmark/blind.mts and blind.test.ts. Reject ambiguous slash-containing keys.
The actual CLI ran with a synthetic PDF pair and Node storage/archive doubles. Chromium
loaded both page images, completed the form and downloaded JSON accepted by labelsSchema.
Eight benchmark tests, targeted lint, typecheck and formatting passed. No holdouts or private
records accessed. No accuracy claim. #07 remains in review for Ethan's labels.

## Overnight #11 · 2026-12-30 UTC

Updated src/parsing/items.mts, its synthetic PDF test and README. v3 preserves titles,
numbers and spans but withholds all match keys on superseding agendas. This conservative
choice also holds formatting-only changes for owner identity review. Full format:check,
lint, typecheck, 87 tests and build passed. No archived pairs rescored, no hosted writes.
#11 remains in Needs review.

Next: #07 reviewed labels for clip 1319, followed by #11 scoring and owner split-agenda resolution.

## Overnight #07 import checks · 2026-12-30 UTC

scripts/benchmark.mts now checks exact development worksheet coverage and the document pair
before saving. src/benchmark/labels.mts and benchmark.test.ts preserve separate rescoring.
Synthetic CLI save with test doubles rejected an incomplete worksheet before any write and
accepted a complete worksheet with readback. Full format:check, lint, typecheck, 88 tests,
build and git diff --check passed. No production or private data writes. The #14 schema
also passed Python Draft 2020-12 checks for two valid and four invalid synthetic examples.
No further numbered card has its prerequisite artifacts. Holdout HTML rendering, sealed
evaluation and the hosted review checks remain unverified.

Next at that time: 1319 labels, since saved and scored above. The split policy is now decided above. Its implementation remains part of #12.

## #07 continuation · 2026-12-31

Based on main 666236b02a331b1b2346fb9b0153f61684ecc45e. Files changed include the
benchmark CLI, blind form, print renderer, synthetic checks, package manifest, lockfile,
README and this handoff. No changes to the approved selection, pins or split policy.

A separate Dot scratch checkout matched the full main Git tree. Node 24.24.0 and
pnpm 12.23.0 frozen install, format:check, lint, typecheck, test (92) and build passed.
The synthetic CLI and browser check passed using a separate Chromium 141 binary after
the Playwright download failed. Two renders matched byte for byte. Verified visible
synthetic print evidence, blank answers, draft restoration, hash and meeting isolation,
deletion, corrupt storage, failed saves and blind export. No Safari or hosted archive checks.
The scratch computer lacks development archive settings. No holdouts were opened.
No new county records, generated human labels, hosted writes, deployment or gate changes.

Follow-up to 51c7c6d on dev/legation-benchmark. scripts/benchmark.mts and
scripts/check-blind.mts now support unlabelled development PDF pairs separately.
The synthetic browser check covered both PDF and HTML, split restrictions, pinned
meeting rejection and overwrite protection. All 92 tests, formatting, lint, typecheck
and build passed again. Keep blind exports private. The ordinary save command still
rejects them. Do not substitute an agent for Ethan or open holdouts for testing.

## Blind review usability · #07 · 2026-12-31

Use `pnpm benchmark:review` for clip 20 on the configured development machine.
README, package scripts, benchmark renderer, form, Chromium check and unit tests changed.
The viewer loads one page at a time and remembers each document’s page. Draft backups
are private incomplete work and never evaluation labels. Rendering stops beyond 150 pages
or 32 MiB of PNGs per document. pnpm benchmark:check passed on synthetic inputs at
320, 390 and 1280px, including navigation, zoom, validation focus, backup restore and
mismatched backup refusal. 13 benchmark tests, typecheck and lint passed. The Dot
computer still lacks archive settings. No holdouts, real worksheets or Safari checks.

## Reviewer boundary audit · #17 · 2026-12-31

Changed the session route, reviewer helper and tests. The route now bounds streamed
form bodies at 16 KiB, rejects duplicate, mixed or unsupported actions and clears a
previous reviewer cookie on failed account switch. Malformed logout tokens stay local.
Added scripts/check-shell.mts and a package script. 10 route tests passed with mocks.
Built Next and ran pnpm shell:check against localhost with synthetic inputs. Anonymous
redirect, API denial, no-store, 400/413 responses and failed sign-in passed. Typecheck
and lint passed. No hosted authentication, recovery, role or database changes.

## Public shell and accessibility · #21 · 2026-12-31

Updated layout, reviewer titles and styles, scripts/check-shell.mts and docs/layout-review.md.
The first seven-page Chromium run found only six distinct titles. Fixed the reviewer title,
made the main region a focus target and bounded enlarged header and hero content. Rebuilt
and passed pnpm shell:check. Covered 320/390/1280px, 100% and 200% text, keyboard skip and
detail navigation, four preview states, anonymous reviewer denial, and production-mode
absence of fixture links, records and states. Screen-reader and Safari checks remain open.

## Editorial practice · #14 · 2026-12-31

Expanded docs/neutrality-and-publication.md and summary-v1.schema.json. Added
docs/reviewer-practice.json and scripts/check-editorial.py. All five offline Python
test groups passed with jsonschema 4.26.0, including 15 paired wording exercises,
stage citations, unknown markers and mismatched versions. Both valid and unsupported
wording can be structurally valid. No factual accuracy or publication decision was made.
Ethan still reviews the rubric. No human benchmark records were used.

## #14 reviewer rehearsal · 2026-12-31

Added [future review contracts](docs/planning/review-contracts.md), 16 synthetic examples and a scripted offline double. Run `python3 scripts/check-design.py -v`. Planning only. No #12, #13 or #15 implementation, model requests, human evaluation or status changes. D-11 remains authoritative over conflicting Trello provider wording. Next is #07 private development review.

## #07 competing draft protection · 2026-12-31

`src/benchmark/blind.mts` compares the saved draft before editing storage. `scripts/check-blind.mts` verified stale changes and clearing in two offline Chromium tabs, plus rejection of unexpected backup fields. `pnpm benchmark:check`, `pnpm lint`, `pnpm typecheck` and `pnpm test` passed (98 tests). Local storage cannot guarantee atomic simultaneous writes. Use one tab and a private backup. Archive and human checks remain outstanding.

## Owner review packet · 2026-12-31

See [the owner checklist](docs/owner-review.md). Last code checkpoint `9b75460`. `pnpm format:check` passed and both Python scripts passed again. The #21 Next build and browser run passed before the later offline worksheet and editorial changes. Automatic approval review denied registry.npmjs.org access during a fresh `pnpm build` because package downloads were not authorized. The repeat build stopped during type checking and the chained shell check did not run. Standalone type checking passed. No archive, hosted or holdout verification. Next is #07.

## #07 returned blind development labels · 2026-12-31

See [private return instructions](docs/owner-review.md#return-clip-20-privately). `scripts/benchmark.mts return-blind 20 FILE` checks an original export against the current development PDF pair and agenda identities. An explicit digest-bound human declaration and independent count enable immutable label and receipt creation with byte readback. No automatic pin. PDF minutes remain unresolved by software. Updated worksheet page serialization and size limit, README and owner checklist.

Offline checks passed with installed tools only. `node scripts/check-blind.mts` with local Chromium exercised a synthetic browser download, real CLI, synthetic PDFs, archive doubles, rejection cases, readback failures, stable retry and unchanged selection. `node node_modules/typescript/bin/tsc --noEmit`, ESLint on the three changed source files and `node node_modules/vitest/vitest.mjs run` (98 tests) passed. No registry operation, actual archive access, human review, pin change or holdout evaluation. The owner still controls acceptance and the separate evaluation protocol. Next is #07 clip 20 review.

## #07 closed scoring rehearsal · 2026-12-31

Added `scripts/rehearse-evaluation.mts`, `src/benchmark/rehearsal.test.ts` and the [report guide and owner decisions](docs/evaluation-rehearsal.md). `node scripts/rehearse-evaluation.mts` passed synthetic source, inventory, commitment, coverage and unsupported PDF controls. Installed TypeScript `tsc --noEmit`, ESLint on both files and `node node_modules/vitest/vitest.mjs run` passed (103 tests). No external inputs, live scoring, citation verification, archive access or pin changes. The owner still needs to approve separate roles, sealed transfer, scoring and disclosure. Next is #07 development clip 20 human review.

## #07 release review · 2026-12-31

Reproduced lost ordered-list numbering during HTML print and private path disclosure on missing files. Updated print-minutes and its tests, isolated the new HTML layout draft identity in blind.mts and changed scripts/benchmark.mts to read a bounded regular file without following a final symlink or echoing its name. Existing HTML drafts stay with the original worksheet. PDF drafts are unchanged. `node scripts/check-blind.mts` passed including printed numbering in synthetic Chromium output, file and network resource omission, duplicate JSON, malformed input, missing file and symlink rejection, backup isolation and immutable retries. Installed ESLint, TypeScript and Vitest (104 tests) passed. No county or archive inputs. Attestation remains a human declaration. Next is owner review of development clip 20.

## #17 session rejection and branch review · 2026-12-31

Compared `dev/legation-benchmark` with main `666236b` across 30 changed paths. #07 fixes at `16a8f56`. Reproduced stale reviewer cookies after malformed same-origin account switches. Updated `src/app/api/admin/session/route.ts` and `src/admin/reviewer.test.ts`. Rejected trusted forms now expire any prior browser cookie on 400 and 413. Rejected foreign origins leave it untouched. This does not revoke a previously issued token on the server.

Offline checks passed with `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/eslint/bin/eslint.js .`, `node node_modules/vitest/vitest.mjs run` (105 tests), `python3 scripts/check-editorial.py` and `python3 scripts/check-design.py` (nine groups). Browser worksheet check passed at `16a8f56`. Reviewed fixture and evaluator isolation. No repeat build or built-shell run after the prior registry denial. Hosted MFA, live archive, human evaluation and deployment remain unverified. See [owner review](docs/owner-review.md). Next is #07 clip 20. #12 remains gated.

## Isolated rehearsal #12 · 2026-12-31

Trace synthetic motions and individual votes with versioned evidence. Ethan delegated development decisions to Milo, who approved isolated offline exercises only. Live Trello dependencies 07 and 11 still gate real work. `python3 -B sandbox/motions.py` reported 16 invented items with nine unresolved. `python3 -B -m unittest discover -s sandbox` passed five tests. No archive, real meeting, human attestation, provider or deployment. Next sandbox exercise is #13. The product still needs clip 20 human review.

## Isolated rehearsal #13 · 2026-12-31

Simulate bounded stage recovery and stale-worker rejection. `python3 -B sandbox/jobs.py` exercised outage alert and manual recovery. `python3 -B -m unittest discover -s sandbox` passed nine tests including restart at all five stages. JSON snapshots and logical time model serial transitions only. No durable database, concurrency guarantee, schedule, Trigger.dev or network. Source policy and real #12 still gate #13. Next sandbox exercise is #15 after existing #14 rubric review.

## Isolated rehearsal #15 · 2026-12-31

Exercise provider-neutral mock drafts against the pinned #14 schema. D-11 Gemini remains authoritative over Trello OpenAI wording. `python3 -B scripts/check-editorial.py` passed five groups. `python3 -B sandbox/drafts.py` served two unverified results from one scripted response. `python3 -B -m unittest discover -s sandbox` passed 13 tests. Only in-memory caching and byte budgets, no SDK, credentials, model calls, tokens or spend. #12 and #14 acceptance remain outstanding. Next sandbox exercise is #16.

## Isolated rehearsal #16 · 2026-12-31

Reject unsupported synthetic assertions and changed source spans. `python3 -B sandbox/validation.py` held a structurally valid wrong amount and left the baseline awaiting mock review. Updated the toy date offset to its position in the invented minutes. `python3 -B -m unittest discover -s sandbox` passed 17 tests. Exact finite templates only, no general fact verification or release authority. Real #12, #14 and #15 remain gated. Next sandbox exercise is #18 with mock identities only.

## Isolated rehearsal #18 · 2026-12-31

Model version-bound mock review actions and concurrent decisions. `python3 -B sandbox/review.py` ran a mock transition. `python3 -B -m unittest discover -s sandbox` passed 21 tests. In-memory lock, detached views, logical sequence and mock membership only. No auth service, human approval, real dashboard or publication. Live #15–17 remain prerequisites. Next rehearsal is #19.

## Isolated rehearsal #19 · 2026-12-31

Simulate withdrawal and source-aware correction history. `python3 -B sandbox/corrections.py` produced a private mock removal notice. `python3 -B -m unittest discover -s sandbox` passed 24 tests. In-memory history only. No public link or publishing route. #16 and #18 remain unaccepted. Next is an end-to-end synthetic regression check, separate from the closed #07 evaluation.

## Isolated rehearsal #20 · 2026-12-31

Rehearse cross-stage safety controls without scoring actual records. `python3 -B sandbox/exercise.py` checked 33 invented event ranges, seven seeded defects and a stale withdrawal. Motion cases and the toy repair lifecycle are separate simulations. `python3 -B -m unittest discover -s sandbox` passed 27 tests including optimized CLI and argument rejection. No pilot data, real score, launch authority or #20 acceptance. #07 and #13–19 still gate it. Next independent simulation is health and budget control for the offline worker.

## Isolated rehearsal #31 · 2026-12-31

Exercise synthetic pause, outage, backlog and budget alerts. `python3 -B sandbox/health.py` showed simultaneous budget and outage alerts. Logical retry delay now starts at expiry even when clock advances in larger steps. Unknown errors are redacted in snapshots. Cache isolated per mock item revision. `python3 -B -m unittest discover -s sandbox` passed 32 tests. No real quota, alerts, scheduling, provider or dashboard. #13, #15 and #18 still gate live work.

## Isolated rehearsal #12 · 2026-12-31

Hold incomplete or substituted split records for review. Removing the second conflicting part previously returned a deferral. The synthetic inventory now requires explicit silence or the complete recorded part. `python3 -B sandbox/motions.py` preserved the original 16 outcomes and `python3 -B -m unittest discover -s sandbox` passed 34 tests including deletion of every individual fragment. No product change or real decision.

## Isolated rehearsal #13 · 2026-12-31

Fence pre-restore tickets from a new queue incarnation. Reproduced a stale commit after rolling back before the first claim. Restored workers must now reacquire after lease expiry. Versioned JSON snapshots check accidental damage only and are trusted in-process fixtures. `python3 -B sandbox/jobs.py` and `python3 -B -m unittest discover -s sandbox` passed 37 tests including parallel restores. No database or live backup access.

## Isolated rehearsal #18 · 2026-12-31

Preserve the previous review after a malformed rewrite. A string draft previously broke the view. Invalid replacements now log a redacted failure and require a fresh token for retry. Invalid initial results stay blocked. `python3 -B sandbox/review.py` and `python3 -B -m unittest discover -s sandbox` passed 39 tests. This is still an in-memory mock, with no human or public action.

## Isolated rehearsal #33 · 2026-12-31

Check the eight synthetic CLIs for unintended I/O and external inputs. `python3 -B -m unittest discover -s sandbox` passed 41 tests. The audit hook is a regression check, not a security sandbox. Standalone TypeScript, ESLint, Vitest (105), editorial and design scripts (nine groups), `node scripts/rehearse-evaluation.mts` and `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node scripts/check-blind.mts` passed. The system Chromium wrapper lacked its binary, so reused the installed scratch browser package. No registry, build retry, real data, hosted checks or public release test. This does not meet #33 prerequisites.

## Isolated rehearsal #16 · 2026-12-31

Preserve monetary qualifiers and leave unquoted motions unresolved. The mock worker and independent validator now require up to and maximum wording. A disposition alone is insufficient for exact motion text, spending or appropriation. `python3 -B sandbox/exercise.py` blocked all ten injected defects and `python3 -B -m unittest discover -s sandbox` passed 42 tests. No actual facts or eligibility were assessed.

## Isolated rehearsal #15 · 2026-12-31

Exercise decision-to-schema compatibility without model inference. `python3 -B sandbox/projection.py` produced 15 structural examples (nine unknown), 64 citation references and one hard stop. Explicit no action cannot be expressed by v1. Do not substitute rejection or silence. `python3 -B -m unittest discover -s sandbox` passed 47 tests including exact dissent and split-part spans. No schema change, live integration or benchmark acceptance.

## Isolated rehearsal #14 · 2026-12-31

Test an in-memory no-action stage variant with direct evidence. The test-only tag preserves 15 existing example shapes and permits the sixteenth only with explicit evidence checks. An agenda citation alone can pass schema shape but fails the separate check. `python3 -B -m unittest discover -s sandbox` passed 51 tests. The product schema hash and existing labels are unchanged. A future version and storage migration would need a separate decision.

## Isolated rehearsal #12 · 2026-12-31

Distinguish exact consent membership, rejection and named abstentions. Nine additional sandbox-only controls cover withdrawals from consent, misleading number substrings, seconded motions, attendance, failed amendment and repeated voters. `python3 -B -m unittest discover -s sandbox` passed 54 tests. The pinned 16-case report counts remain separate. No official records, actual extraction or product changes.

## Delegated offline handoff · 2026-12-31

Started from `512b8bb` on `dev/legation-benchmark`, based on `main` at `666236b`. The delegated scope is isolated invented-data exercises only. See [sandbox/README.md](sandbox/README.md) for limitations, commands and design decisions. The final implementation checkpoint `dcb10d5` passed 54 sandbox tests including all nine closed CLIs. The earlier project check on identical product code passed 105 Vitest tests, nine Python groups, TypeScript, ESLint, synthetic Chromium and the closed scoring rehearsal. No new build, registry requests, external clients, production data or benchmark pins. No AI attestation. No real #12 pipeline. Current product gate remains #07 private clip 20 review followed by #11 reconciliation and the separately approved evaluation protocol.

## Isolated rehearsal #18 · 2026-12-31

Exercise a loopback-only private review screen using the existing Ledger. `python3 -B sandbox/browser/serve.py` asks for a throwaway phrase. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node sandbox/browser/check.mjs` passed at 320, 390 and 1280 pixels, including wrong amount, forced acceptance denial, rewrite and stale ticket rejection. Same-origin referrer policy preserves Chromium form Origin checks. No external services or human approvals.

## Isolated rehearsal #19 · 2026-12-31

Exercise synthetic withdrawal and correction in the browser. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node sandbox/browser/check.mjs` reproduced a missing-evidence error and passed after showing an unavailable marker, requiring re-review and removing the old approval from the replacement. Manual withdrawal, rejection and stale withdrawal denial passed. No publication.

## Isolated rehearsal #22 · 2026-12-31

Add a separate loopback synthetic reader projection. Four explicitly selected static examples plus a version-checked Ledger item. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node sandbox/browser/check.mjs` passed denial, no-store responses, hidden direct IDs, validation, search and withdrawal checks. No app imports, hosted data, public interfaces or real approval.

## Isolated rehearsal #23 · 2026-12-31

Build the synthetic directory with URL filters and pagination. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node sandbox/browser/check.mjs` passed keyboard skip, 320/390/1280 widths, filters, pagination, invalid date, empty, error and stale fixtures. No app or database connection.

## Isolated rehearsal #24 · 2026-12-31

Show citation-linked timelines and generic withdrawal notices. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node sandbox/browser/check.mjs` passed hidden metadata, source focus, pending minutes, accepted detail, same-profile live invalidation, direct 410 response and Back navigation with normal caching. A separate open profile needs a reload. No external sources or real publication.

## Isolated rehearsal #25 · 2026-12-31

Group only visible synthetic records into meeting navigation. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node sandbox/browser/check.mjs` passed agenda order, split record, return navigation and hidden meeting counts before acceptance and after withdrawal. Dates and session metadata are invented. No external meeting links.

## Isolated rehearsal #26 · 2026-12-31

Explain deterministic synthetic Highlights on the reader home. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node sandbox/browser/check.mjs` passed responsive layout, fixed-order reasons for deferral and withdrawal, directory navigation and hidden drafts. Trial criteria only. No live D-07 decision or popularity data.

## Isolated rehearsal #27 · 2026-12-31

Add synthetic coverage and private practice flags. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node sandbox/browser/check.mjs` passed scope, category and visible-revision constraints, unauthorized draft ID denial and reviewer-only flag display. Memory only, deduplicated and capped at 12 combinations. No external contacts, free text, legal claims or official archive.

## Isolated rehearsal #33 · 2026-12-31

Prioritize the failing claim and clear other reviewer tabs on sign-out. Local Chromium screenshots at 390 and 1280 informed the layout. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node sandbox/browser/check.mjs` passed enlarged home text, cross-tab logout, navigation and withdrawal. Other browsers and screen readers remain untested.

## Isolated rehearsal #34 · 2026-12-31

Measure a bounded loopback reader workload. `python3 -B sandbox/browser/measure.py` ran 1,000 GETs across five routes at concurrency four after five warmups. 3.54 seconds, 13.07 ms median, 22.63 ms p95, 89.71 ms maximum and 5,505,800 response body bytes. Checked no-store and private markers. No hosted quotas, concurrent-user capacity, browser rendering time or real spend measured.

## Isolated rehearsal #36 · 2026-12-31

Test synthetic restore against a separately retained latest-state digest. `python3 -B sandbox/browser/restore.py` exercised actual loopback requests through approval and withdrawal. Older accepted-only, truncated, substituted-action and wrong-version journals were rejected. Replay into a new in-memory server denied the old session, kept details withdrawn and left replacement pending. No external import, database, real files or production recovery claim.

## Isolated rehearsal #33 · 2026-12-31

Verify every synthetic reader record and document the private walkthrough. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node sandbox/browser/check.mjs` passed exact fields and direct-ID parity across all pages before acceptance, after acceptance, after withdrawal, after correction and after rejection. ESLint, Prettier and `python3 -B -m unittest discover -s sandbox` (54 tests) passed. See [launch, limitations and recovery](sandbox/browser/README.md). No change to live application code. Next product step is still private #07 clip 20 human review and #11 reconciliation.

## Isolated rehearsal #09 · 2026-12-31

Rehearse manifest reconciliation with a disposable SQLite mirror. `python3 -B sandbox/reconcile.py` planned two rows, replayed without additions and appended one revision. `python3 -B -m unittest discover -s sandbox -p test_reconcile.py -v` passed 12 checks including missing prior bytes, conflicting identities, cross-meeting isolation and partial failure rollback. Full sandbox suite passed 66 tests. No Postgres binaries here. Actual synchronization, role checks and concurrent Postgres behavior remain unverified. [Next-session checklist](sandbox/archive-reconciliation.md) records the A → B → A uniqueness gap and #11 prerequisites. No archive access, actual item writes, hosted changes, pin edits or card closure.

## #09 recurring content proof · 2026-12-31

See [the experimental lineage contract](sandbox/archive-reconciliation.md#recurring-content-proof--proposed-contract-only). Changed only the disposable mirror and its proof, plus documentation. Five synthetic A, A, B, A, A fetches produced five observations, three UUIDs and two blob keys. Citation targets stayed stable. Forks, duplicate roots, conflicting UUID metadata and an injected insertion failure preserved the prior head. `python3 -B -m unittest discover -s sandbox -p 'test_reconcile*.py' -v` passed 16 tests and `python3 -B sandbox/reconcile.py` retained baseline behavior. No application migration, Postgres execution or archive access. Real synchronization remains open pending stream identity and schema review, then disposable Postgres verification. Product gates remain #07 and #11.

**Owner handoff for #09.** No disposable PostgreSQL instance was available in the scratch environment. The final check found no `postgres`, `psql`, `pg_ctl`, `initdb` or `pg_lsclusters` on PATH, running `postgres` process or standard local socket. No installation or hosted connection was attempted. After schema review, replay the synthetic sequence from `4fde475` on disposable PostgreSQL before any migration. Verify one root per stream, three revisions sharing two blobs, stable citation UUIDs and an unchanged head after rollback.

## #09 read-only reconciliation candidate · 2026-12-31

[planArchive](src/documents/reconcile.mts) consumes typed snapshots and the exported archive schema. Supply complete selected manifest inventories, independently expected heads, bytes, meeting identities and all selected database rows plus global UUID collisions. Use canonical lowercase UUIDs, ISO timestamps with offsets and safe numeric byte sizes. The candidate assumes the [proposed stream mapping](sandbox/archive-reconciliation.md). It rejects a missing prefix or tail, conflicting metadata, bad bytes and recurring hashes before returning any plan. Never execute a saved plan without a fresh transactional recheck. No writer, migration, production wiring or role authorization is included.

Live #09 still covers archival. Its storage tests and the #05 migrations, #06 dev setup and #08 discovery exist. Postgres synchronization remains an additional open requirement. No disposable PostgreSQL binaries, process or standard socket found. No installs. Run `node_modules/.bin/vitest run src/documents` (16 passed including six [planner tests](src/documents/reconcile.test.ts) using the real writer with synthetic in-memory inputs). `node_modules/.bin/tsc --noEmit --incremental false` and targeted ESLint passed. No full build, hosted checks or actual SQL rollback, grants or concurrency verification. Next verify stream mapping and the proposed constraints in disposable PostgreSQL. #07 human evidence and #11 remain open.

## #09 scoped inventory adapter · 2026-12-31

Pass `planInventory({ meetings, rows, heads, objects })` a private in-memory Map of the selected writer objects only. Each independent head supplies meeting, kind and expectedHead. No caller-provided parsed manifests are trusted at this boundary. Compact writer JSON up to 64 KiB is accepted. Ambiguous encodings, duplicate keys, unrelated objects and unreferenced bytes block the batch. The caller still owns snapshot completeness, independent head provenance and authorization. No live integration. `node_modules/.bin/vitest run src/documents` passed 19 tests, including the raw writer round trip and PDF redirect checks. TypeScript and targeted ESLint passed. Database and owner gates unchanged.

## #09 pending PostgreSQL regression · 2026-12-31

Added [archive-plan.sql](supabase/tests/archive-plan.sql) as an optional test of the **current** schema, outside migrations and the default test runner. Unexecuted here. From `supabase/` only on an empty disposable PostgreSQL 17 cluster with the [documented setup](supabase/README.md), run `psql -X -v ON_ERROR_STOP=1 -f tests/run.sql -f tests/archive-plan.sql`. The first file bootstraps persistent synthetic fixtures. Discard the cluster afterward. The second checks client and backend privileges, the specific recurring-hash constraint failure, rollback of the intermediate revision, retry readback and stable evidence. This does not validate the proposed schema or hosted roles. Do not apply either test to a hosted database.

`node_modules/.bin/vitest run src/documents src/discovery` passed 26 tests. Targeted Prettier passed. `python3 -B -m unittest discover -s sandbox -p 'test_reconcile*.py'` passed 16 SQLite checks including rollback. No changes to cards or acceptance. Await disposable PostgreSQL and review of stream identity and recurring hashes before any writer.

## #09 complete readback · 2026-12-31

Starting at `af6edb1`, added `verifyInventoryReadback` and tests. A valid prefix can yield a plan but never a complete readback. Supply the same independently pinned heads and original objects to both functions. Only replace rows with the complete readback. A matching receipt verifies snapshot equality only. It cannot confirm commit, permissions, freshness or independent source completeness.

`node_modules/.bin/vitest run src/documents src/discovery` passed 28 tests. `node_modules/.bin/tsc --noEmit --incremental false`, ESLint and Prettier on the changed document modules passed. No writer or deployment. Next run the PostgreSQL regression above in a disposable cluster, review stream keys against authorized development data and validate the separate recurring-content proposal before any integration. #07 still needs human evidence.

## #10 offline evidence binding · 2026-12-31

[bindExtraction](src/extraction/binding.mts) requires #09 complete inventory readback, exact selected head, source, hash, text parser and a separately trusted SHA-256 of the extraction JSON in writer order. Capture that digest during trusted extraction and keep it apart from candidate data. Computing it from an untrusted submission proves nothing. This pure check does not rerun Poppler or establish source authenticity. It resolves normalized UTF-16 ranges back to raw offsets and page or HTML section using the existing citation function. Shared invented PDF fixtures moved from the parser test to `src/extraction/synthetic.fixture.mts`.

`node_modules/.bin/vitest run src/documents src/extraction src/parsing` passed 61 tests including binding failures. `node_modules/.bin/tsc --noEmit --incremental false` and ESLint on extraction and parsing passed. No live documents, SQL execution or benchmark scoring. Next bind #11 structured candidates against the same readback. Acceptance stays gated.

## #11 structured agenda reconciliation candidate · 2026-12-31

[reconcileAgenda](src/parsing/reconcile.mts) requires a scoped #09 inventory, independently selected agenda group, #10 extraction pins, actual parser outputs and either a complete prior plan or explicit null. It replays the agenda parser, checks coverage, resolves every quotation and rejects revised, ambiguous or conflicting records. Section and number identify an item only inside the specified meeting. Explicit split groups require identical agendas and matching extraction layouts. The canonical agenda anchors one set of items. Both document UUIDs remain traceable. No decision recording part is selected here. Existing owner policy for 1314/1315 still applies.

[Tests](src/parsing/reconcile.test.ts) use invented PDFs. Full `node_modules/.bin/vitest run` passed 125 tests across 14 files, with a Vite config loader warning. `node_modules/.bin/tsc --noEmit --incremental false`, `node_modules/.bin/eslint .` and targeted Prettier passed. No private data, benchmark evaluation, DDL, writes or #12 work.

**Next** Verify #09 in disposable PostgreSQL and agree how to retain ordered multi-page references before mapping plans to SQL. The current single title span and single fact span cannot capture every range. Keep the entire plan as the comparison unit. Null prior means independently established absence. Never infer that from a partial query. Confirm group membership and the agenda anchor from approved metadata. Complete the private clip 20 review and resolve 1332 per the owner checklist before claiming #11 accuracy. No card status change.

## Fixture-only decision assembly · 2026-12-31

[Contract and unresolved storage decisions](docs/planning/decision-fixture.md) · [TypeScript fixture](src/parsing/decision.fixture.mts) · [Adversarial tests](src/parsing/decision.test.ts). Built against the #09–11 offline readback and binding candidates. Two invented parts, one canonical proposal, separately cited provisional and approved events, one possible disposition. No production entry point, schema change, real record or actual #12 acceptance.

Full `node_modules/.bin/vitest run` passed 135 tests across 15 files including ten decision cases. Vite emitted its configuration loader warning. `node_modules/.bin/tsc --noEmit --incremental false`, `node_modules/.bin/eslint .` and targeted Prettier passed. No hosted or human checks. Next complete the private #07 review and #11 acceptance, verify #09 in disposable PostgreSQL and resolve the ordered evidence, authority and no-action storage questions before live integration. Keep holdouts sealed and pins unchanged.

## #13 offline orchestration contract · 2026-12-31

[MemoryPipeline](src/jobs/pipeline.mts) models archive → extract → bind → reconcile → decision. It extends JobRunRow in memory, fences attempts, chains immutable artifact receipts and separates successful processing from a timestamped source observation. [Six tests](src/jobs/pipeline.test.ts) passed via `node_modules/.bin/vitest run src/jobs`. TypeScript no-emit and ESLint on src/jobs passed. Only logical time and process-local progress are tested. No scheduling, Trigger.dev execution, hosted work or #13 acceptance. Next exercise all ports with the existing invented split fixture and document transactional requirements.

## #13 offline stage rehearsal · 2026-12-31

[Contract and transactional handoff](docs/planning/orchestration.md) · [coordinator](src/jobs/pipeline.mts) · [state tests](src/jobs/pipeline.test.ts) · [fixture ports](src/parsing/decision.test.ts). After a943594, added worker attempt UUIDs and expiry, immutable UUID checks, cross-meeting concurrency and backoff tests, and a complete rehearsal through the #09–11 candidates and closed decision fixture. Missing artifacts and contradictory events prevent completion. No worker or service connection.

Full `node_modules/.bin/vitest run` passed 147 tests in 16 files with the existing Vite config loader warning. `node_modules/.bin/tsc --noEmit --incremental false`, `node_modules/.bin/eslint .` and changed-file Prettier passed. No distributed durability, real source freshness or hosted behavior verified. Next complete #07 and #11 review, verify #09 and the evidence model in disposable PostgreSQL, then test transactional claim, commit, restore and redelivery before any Trigger.dev wiring. Actual #12 and #13 remain gated.

## #15 offline draft request candidate · 2026-12-31

[Node-only request builder and scripted adapter](src/drafting/draft.server.mts) extend the repository SummarizerClient metadata contract with a typed generation method. D-11 selects Gemini despite the Trello OpenAI wording. No SDK, network or credentials. The [v1 parser](src/drafting/schema.mts) pins the existing schema, adds conservative size and JSON encoding limits and checks every cited pair. [Shared invented workflow](src/parsing/workflow.fixture.mts) supplies #13 receipts, dated proposal, amended motion and an instruction-like attachment. Repeated concurrent inputs share a promise. Failures stay cached in the bounded mock instance. Byte limits do not measure actual tokens or cost. Every draft stays unverified.

Full `node_modules/.bin/vitest run` passed 150 tests with the existing Vite loader warning. `node_modules/.bin/tsc --noEmit --incremental false`, `node_modules/.bin/eslint .`, changed-file Prettier and five `python3 -B scripts/check-editorial.py` checks passed. Next independently rebuild evidence and test hard blockers for #16. No human acceptance, live worker, persistence or publication.

## #16 deterministic blockers candidate · 2026-12-31

[Validation and integration notes](docs/planning/draft-validation.md) · [validator](src/drafting/validate.server.mts) · [adversarial tests](src/drafting/validate.test.ts). Starting from #15 at 024121a, independently reassemble current evidence, require fresh coordinator state and a pinned revision, and check role-specific literal claims. Unsupported paraphrases and outcomes stay blocked. Every result requires human context review. No persistence, reviewer bypass or publication path.

Full `node_modules/.bin/vitest run` passed 155 tests across 18 files with the existing Vite loader warning. `node_modules/.bin/tsc --noEmit --incremental false`, `node_modules/.bin/eslint .`, changed-file Prettier and five `python3 -B scripts/check-editorial.py` checks passed. Python Draft202012Validator also accepted the scripted TypeScript output against docs/summary-v1.schema.json. No real provider, human accuracy or database verification. Next resolve the private #07 review and upstream evidence and authority gates before provider or review integration. Cards remain unaccepted.

## #18 offline review transitions · 2026-12-31

[Review ledger](src/admin/review.server.mts), [invented review packet](src/admin/review.fixture.mts) and [transaction tests](src/admin/review.test.ts). Authorization follows the isReviewer return contract and must come from a freshly verified session with its matching user ID. Commands cannot supply authority. Only a simulated approval is supported. Every approval reruns #16 checks. A source removal or revision must append an invalidation under the current lock even during regeneration. An identical replacement still gets a new version and a fresh review. No real publication, server action or persistence.

`node_modules/.bin/vitest run src/admin` passed 16 tests including rollback, interleaving, stale input and replay. TypeScript no-emit and targeted ESLint passed. The isolated memory port cannot prove database concurrency or RLS. Next add the #19 correction history and review components and document enforcement.

## #19 private queue and correction history · 2026-12-31

[ReviewQueue and evidence inspector](src/admin/ReviewQueue.tsx) use a [redacted projection](src/admin/review-view.server.mts), scoped review.css and an in-memory action callback. No route or live mutation. [Enforcement checklist](docs/planning/review-transitions.md) describes the separate worker invalidation required for source loss, transaction boundaries and missing public notice and publication history work.

Full `node_modules/.bin/vitest run` passed 162 tests across 20 files with the existing Vite config warning. TypeScript no-emit, full ESLint and targeted Prettier passed. The system browser wrapper lacked its binary. Reused the installed scratch Chromium package. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node scripts/check-review.mts` passed at 375 and 1280 pixels with page requests blocked, including keyboard disclosure, approval simulation, privacy withdrawal, regeneration, stale controls, blocked evidence and empty queue. No hosted auth, real records, database concurrency, screen reader, production build or publication verification. Next address the #07 owner review and disposable database prerequisites. No card acceptance.

## #22 offline Project visible fixture records through one allowlist · 2026-12-31

[Projection](src/reader/projection.server.mts) requires an independent synthetic release marker, matching latest simulated approval, current source readback and successful validation. [Catalog](src/reader/catalog.mts) filters only projected rows. Rebuild on every read. No-store is a contract only. Invalidate direct detail, metadata, listings, counts and all nested views together. Only explicit historical releases get generic withdrawal notices. Conflicting releases fail closed. Real IDs require an immutable registry after item identity review. Fixture links never point to county records.

Four [tests](src/reader/projection.test.ts) passed via `node_modules/.bin/vitest run src/reader`, plus typecheck and reader ESLint. No real release, database policy, network, route, acceptance or cache implementation. Next #23 directory.

## #23 offline Build an offline directory with accessible URL filters · 2026-12-31

[Directory](src/reader/Directory.tsx) uses the projected catalog, existing primitives and reader.css. Search, date, type, status and pagination use fragment state. [Browser test](scripts/check-reader.mts) uses separate layout-only copies for pagination. Shared the in-memory Vite harness with the review test and reran both. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node scripts/check-reader.mts` passed at 375 and 1280 pixels, plus typecheck and targeted ESLint. No routes, live sources or acceptance. Next #24 detail.

## #24 offline Show cited claims, original wording and a separate decision timeline · 2026-12-31

[ProposalDetail](src/reader/ProposalDetail.tsx) supports keyboard disclosure of cited ranges, unknowns, corrections, missing wording and ID-specific generic withdrawals. Browser tests also use isolated layout cases for long titles and unavailable decisions. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node scripts/check-reader.mts` passed at 375 and 1280 pixels, plus typecheck and targeted ESLint. No routes, live sources or acceptance. Next #25 meeting navigation.

## #25 offline Group split meeting records and preserve visible agenda order · 2026-12-31

[MeetingArchive](src/reader/MeetingArchive.tsx) and directory links use only projected items and explicitly supplied order. Synthetic decision records have approved fixture minutes. Other session and minutes states are display-only cases. No invented county links. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node scripts/check-reader.mts` passed at 375 and 1280 pixels, plus typecheck and targeted ESLint. No routes, live sources or acceptance. Next #26 trial highlights with visible reasons.

## #26 offline Explain trial highlights from cited amendment and adoption events · 2026-12-31

[ReaderHome](src/reader/ReaderHome.tsx) uses a provisional rule requiring ordered cited events and an adopted motion. No engagement or polling inputs. D-07 still needs approval. Five reader tests passed, including missing and reversed evidence. `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium node scripts/check-reader.mts` passed at 375 and 1280 pixels, plus typecheck and targeted ESLint. No routes, live sources or acceptance. Next #27 method and limits.

## #27 offline Describe limited coverage, methodology and correction boundaries · 2026-12-31

[Methodology](src/reader/Methodology.tsx) and [integration checklist](docs/planning/reader-projection.md) document simulated records, source scope, missing facts, AI and human roles, provisional highlights and absence of issue intake. No route, public data, polls, production access or card acceptance.

Full `node_modules/.bin/vitest run` passed 167 tests across 22 files with the existing Vite loader warning. TypeScript no-emit, full ESLint and changed-file Prettier passed. Both `node scripts/check-reader.mts` and `node scripts/check-review.mts` passed with `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium` at 375 and 1280 pixels. No screen reader, hosted grants, real cache or production build verification. Next address the private #07 review and disposable Postgres gates before integration. D-07 and correction intake remain open.

## End-to-end fixture verification · 2026-12-31

From ee0636d, added [one private Vitest entry point](src/reader/record-lifecycle.test.tsx) and the [integration matrix](docs/planning/integration-matrix.md). The two tests cover archive through reader output, correction of a blocked amount, independent release gating, withdrawal across all reader views, direct citation resolution, fresh review after regeneration, missing minutes and an unsupported approval claim on explicit no action. No new application logic, routes or dependencies.

Run `node_modules/.bin/vitest run src/reader/record-lifecycle.test.tsx` for the checkpoint. Full `node_modules/.bin/vitest run` passed 169 tests in 23 files with the existing Vite loader warning. `node_modules/.bin/tsc --noEmit --incremental false`, `node_modules/.bin/eslint .`, changed-file formatting and five `python3 -B scripts/check-editorial.py` checks passed. With `LEGATION_BENCHMARK_CHROMIUM=/tmp/chromium`, both `node scripts/check-review.mts` and `node scripts/check-reader.mts` passed at 375 and 1280 pixels. No real data, benchmark scoring, hosted checks, production build, distribution or card acceptance. Next remains the private #07 clip 20 worksheet and 1332 review, plus disposable PostgreSQL verification for #09. Keep all holdouts sealed.

## #31 offline Report redacted offline health and scripted attempt limits · 2026-12-31

[Read-only snapshot](src/jobs/health.mts) and [tests](src/jobs/health.test.ts) use the current orchestration, review and scripted provider contracts. The worker and snapshot share one eight-attempt limit. [Integration matrix](docs/planning/integration-matrix.md) records assumptions. Full `node_modules/.bin/vitest run` passed 172 tests in 24 files with the existing Vite loader warning. TypeScript no-emit, full ESLint and diff checks passed. No spend estimate, alert, route, scheduler, enforced pause or live data. No card acceptance. Next real action remains the private clip 20 worksheet and 1332 review for #07, with disposable PostgreSQL verification for #09.
