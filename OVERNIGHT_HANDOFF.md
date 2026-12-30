# Legation overnight · 2026-12-30 UTC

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
