# Legation overnight · 2026-12-30 UTC

## Current state · 2026-12-30

Use GitHub branch `dev/legation-overnight` as the authoritative checkout. Main remains
at ccacc5c. Never push scratch Git history. The separate Dot computer has a reconstructed
working copy, with a different local base commit and a Next-generated AGENTS.md footer.
Every connector checkpoint was verified by comparing the staged tree to GitHub.
The saved Legation Cloud snapshot is still dirty and untouched. No usage reset occurred.

- Done: #04 verified on the separate Dot computer.
- Needs review: #07, #11, #14, #17, #21 and #29. #07 still has an older completion
  checkbox despite the list move. All eight label pins remain null.
- Next: #07. Ethan returns reviewed labels-1319.json. Follow HANDOFF.md for save
  and score. Resolve 1314/1315 duplication before #12. Do not open holdouts.
- #15 requests OpenAI while approved D-11 specifies Gemini. Resolve before building.
  #17 needs hosted development provisioning, MFA and recovery checks. #21 needs
  design review. #29 needs owner and privacy decisions. No production changes.
- Results below are chronological. Later checks supersede earlier scratch limitations.
  Resolve the exact current SHA with `git rev-parse origin/dev/legation-overnight`
  after fetching in a normal clone. Do not use a scratch-only commit as a base.

## Original baseline

Branch `dev/legation-overnight` from main `ccacc5c140a873f6c06da725b6a0e9921c72b572`.
Resolve the current checkpoint with `git rev-parse HEAD` after checkout.

Cloud startup failed with `repository_snapshot_invalid / snapshot_dirty_worktree`.
Preserve the original worktree. Using GitHub directly. No local commands ran.

- Live Trello marks #07 complete but all eight label hashes are null. #11 already
  has a parser on main and needs human scoring. No acceptance claimed.
- Current work is #07 blind worksheet support. Keep holdouts sealed. Ethan must
  return reviewed 1319 labels and decide the 1314/1315 shared agenda policy.
- Next verify #11 against #07. #12 is blocked. See HANDOFF.md for commands.
- No production changes, collection, polling or automatic publication.

## #07 checkpoint 0b6bfc85d2f26e88753e18a499299f3010d543ed

Pushed scripts/benchmark.mts, src/benchmark/blind.mts and blind.test.ts, README and HANDOFF.
V8 exercised the render and export functions with synthetic rows, duplicate/missing data,
invalid images, and the CLI dispatch body with storage and filesystem doubles.
Full pnpm suite, typecheck, format, lint, build, browser and PDF rendering unverified.
No holdouts opened. HTML minutes rendering and sealed label import still outstanding.
Live #07 and #11 verified in Needs review. Trello cannot clear #07's prior completion flag here.
Next independent draft #14 using synthetic examples only. #07 acceptance still gates review.

## #14 checkpoint 7f206e783927f7a6e739cb5776dda9a14469214d

Drafted docs/neutrality-and-publication.md and docs/summary-v1.schema.json. Verified
Needs review on Trello. A V8 subset checker accepted two synthetic drafts and rejected
four cases (stage without evidence, missing unknowns, empty claim evidence, publication flag).
Run a full Draft 2020-12 validator and formatting in a working checkout. Ethan reviews the
rubric after #07. #15 conflicts with D-11 on provider. #17 requires the unavailable runtime
for direct access tests. #21 depends on #04 review. Next independent research is #29.

## #29 checkpoint 78c208fbc440a9580f33434573a7dd73a8edf605 · 2026-12-30 UTC

docs/polling-and-verification.md and HANDOFF.md pushed. Six primary links checked
and topic scan passed. Trello verified Needs review. No live integration or eligibility
tests. D-06, permitted use, retention, provider terms and jurisdiction matching open.

**Next card #04 verification** on a clean, working Cloud checkout. Preserve any dirty
snapshot separately. Fetch the overnight branch and resolve its current SHA with
`git rev-parse HEAD`. The SHA above is the content checkpoint before this log commit.
Run Node 24, pinned pnpm, frozen install, format, lint, typecheck, tests, build and
dev shell. Check the #07 PDF command on synthetic PDFs with test doubles and verify
the offline browser download against labelsSchema. Do not open holdouts.
Then #17 is independent of labels once #05/#06 can be tested on disposable services.
#21 awaits #04 and #14 review. #12 and #13 remain blocked on #07, #11 and split meetings.
All later work depends on those gates. No new acceptance or deployment claimed.
Cloud still reports failed. No usage reset reported.

## Overnight #04 · 2026-12-30 UTC

A separate Dot scratch checkout reconstructed all 79 files from GitHub at 8abf70c.
Git tree abd5cb02e4d926ea1a87335024060a88d1f0e0c0 matched before install.
The original failed snapshot remains untouched. Node 24.24.0, pnpm 12.23.0 frozen install,
lint, typecheck, test (80), build, PostgreSQL 17.12 tests/run.sql and pnpm dev passed.
Chromium checked HTTP 200, fixture banner and scope at 390px. Prettier flagged HANDOFF.md,
then both handoffs were formatted. Next generated a local AGENTS.md footer, excluded here.
Python jsonschema Draft 2020-12 schema check passed. No hosted access or approvals.

Next: #17 authorization on synthetic data. #07 labels and #12 gates remain open.
Verified starting SHA: 8abf70c105e90379beab7e554afa7c0466925382. Resolve latest log commit on dev/legation-overnight.

## Overnight #17 · 2026-12-30 UTC

Added @supabase/supabase-js and lock, src/admin, /admin and login, /api/admin/session,
migration 00400 and disposable SQL tests. See docs/reviewer-access.md for restricted provisioning.
Frozen install, format:check, lint, typecheck, 85 Vitest tests, build, git diff --check,
PostgreSQL 17 tests/run.sql and Chromium anonymous redirect, API denial and failed login passed.
Provider success used synthetic responses. No hosted migration, invitation, enrollment, account
or storage changes. Verify those and recovery in development before enabling reviewer use.
No review actions until #18.

Next: #21 layout shells for owner review. #12 remains blocked by human labels and the split agenda.
Verified starting SHA: fdc0011c743041f9b21eaa94bad0bcdbd7795b78. Resolve latest log commit on dev/legation-overnight.

## Overnight #21 · 2026-12-30 UTC

Added the app layout, navigation, home, proposals, example detail, meetings, methodology,
saved and shared record components. See docs/layout-review.md. Runtime rendering prevents
a cached test banner from appearing under a different server environment. Format, lint,
typecheck, 85 tests and build passed. Chromium tested 7 routes at 320, 390 and 1280px,
4 list states, admin redirect and denied API. Local production-mode checks passed with
fixtures off and /proposals/example returning 404. No deployment. Ethan reviews layouts.
No records, account integration, review actions or poll controls added.

Next: #07 synthetic end-to-end worksheet verification. #22 depends on #16 and #18.
Verified starting SHA: a51dba1f58114168152210cd7cc7da207a8dcd6b. Resolve latest log commit on dev/legation-overnight.

## Overnight #07 verification · 2026-12-30 UTC

Updated src/benchmark/blind.mts and blind.test.ts. Reject ambiguous slash-containing keys.
The actual CLI ran with a synthetic PDF pair and Node storage/archive doubles. Chromium
loaded both page images, completed the form and downloaded JSON accepted by labelsSchema.
Eight benchmark tests, targeted lint, typecheck and formatting passed. No holdouts or private
records accessed. No accuracy claim. #07 remains in review for Ethan's labels.

Next: #11 require owner review before matching revised agendas.
Verified starting SHA: 4976abea2cf3d6eea966f2da48f34481b397bb76. Resolve latest log commit on dev/legation-overnight.

## Overnight #11 · 2026-12-30 UTC

Updated src/parsing/items.mts, its synthetic PDF test and README. v3 preserves titles,
numbers and spans but withholds all match keys on superseding agendas. This conservative
choice also holds formatting-only changes for owner identity review. Full format:check,
lint, typecheck, 87 tests and build passed. No archived pairs rescored, no hosted writes.
#11 remains in Needs review.

Next: #07 reviewed labels for clip 1319, followed by #11 scoring and owner split-agenda resolution.
Verified starting SHA: caeb43124ed082eb0ca66ab260eb78723c12f553. Resolve latest log commit on dev/legation-overnight.

## Overnight #07 import checks · 2026-12-30 UTC

scripts/benchmark.mts now checks exact development worksheet coverage and the document pair
before saving. src/benchmark/labels.mts and benchmark.test.ts preserve separate rescoring.
Synthetic CLI save with test doubles rejected an incomplete worksheet before any write and
accepted a complete worksheet with readback. Full format:check, lint, typecheck, 88 tests,
build and git diff --check passed. No production or private data writes. The #14 schema
also passed Python Draft 2020-12 checks for two valid and four invalid synthetic examples.
No further numbered card has its prerequisite artifacts. Holdout HTML rendering, sealed
evaluation and the hosted review checks remain unverified.

Next: #07 Ethan reviews 1319 and returns labels. #11 scoring and split meeting policy gate #12.
Verified starting SHA: a1a016759228e64ef9ae8da7e89e90fb2785cc04. Resolve latest log commit on dev/legation-overnight.
