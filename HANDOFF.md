# Legation agent handoff

**Next engineering task — [#11 Parse meeting items and structured facts](https://trello.com/c/DJ6BFXTm).**
Start with the October 22, 2026 development pair. **[#07 Human-checked benchmark](https://trello.com/c/ld9tvipD) remains open.** Development can proceed, but the sample alone cannot establish accuracy or close Gate 2.

Updated 2026-12-30 against [PR #1](https://github.com/ethanhijazi/Legation/pull/1), merged into `main` at `4782d58`. The [Trello board](https://trello.com/b/w91WSo0x/legation) supplies the roadmap. The available export was last active November 26, 2026. The table below reports repository evidence and prior development checks. Check the live board and [acceptance gates](docs/acceptance-v0.1.md) before changing status.

## Resume in a fresh checkout

1. Read [AGENTS.md](AGENTS.md). Check `git status -sb`, `git fetch origin` and `git log -5 --oneline --decorate`. Compare the active branch with `origin/main` and preserve local edits. An environment replacement previously lost uncommitted files.
2. Use Node 24, the pinned pnpm version and Linux packages `poppler-utils` and `util-linux`. Follow [README setup](README.md#local-setup). Run `pnpm install --frozen-lockfile` and `pnpm test`. Tests use synthetic inputs and need no county access.
3. If development Supabase credentials are available, run the following read-only check against the pinned originals. The other two commands regenerate ignored local JSON from the same immutable versions.

```sh
LEGATION_APP_ENV=development pnpm extract:check
LEGATION_APP_ENV=development pnpm extract granicus:view=1:clip=1319 agenda fa97f6d1-fc0e-42af-8d21-8e3038e3fe93
LEGATION_APP_ENV=development pnpm extract granicus:view=1:clip=1319 minutes beb7e593-1735-4650-ab10-69bf207dc579
```

The [check script](scripts/check-extraction.mts) pins both hashes. Expected coverage is five agenda pages and 31 minutes sections, including 27 tables. It verified 1,549 agenda and 3,880 minutes token positions. This checks text locations only. If credentials are unavailable, continue with synthetic tests and record the skipped live check.

**Cloud environment check, 2026-12-30** (base `56b5f58`, Claude Code on the web, Node 24.24.0): `pnpm smoke:dev` with `NODE_USE_ENV_PROXY=1` passed Supabase and Gemini model metadata. The Vercel check did not run: `VERCEL_PREVIEW_URL` is unset, and both preview hosts on the network allowlist redirect to Vercel Authentication. Verify the preview's development banner in a signed-in browser. `pnpm extract:check` passed (1,549 agenda and 3,880 minutes tokens). The Trigger.dev task was not run. #06 stays open for those two checks. In this environment the Gemini key is a proxy-injected network secret and `GEMINI_API_KEY` is a placeholder. Keep the Supabase service key as an environment variable: a network secret would also replace the anon key in denial tests.

## Progress by Trello card

| Cards                                | Evidence and remaining work                                                                                                                                                                                                                                                 |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #00–#04                              | [Release scope](docs/product-v0.1.md), [source audit](docs/sources/comal-commissioners-court.md) and Next.js scaffold exist. The export marked #01 and #03 done and #04 awaiting review. Owner account protections, budgets and alerts for #02 need separate confirmation.  |
| [#05](https://trello.com/c/pJcfFXPY) | [Supabase migrations and access tests](supabase/README.md) exist. Use a disposable database for synthetic seeds and access tests. Check hosted migration state separately.                                                                                                  |
| [#06](https://trello.com/c/a1I62tz3) | [Development checks](README.md#development-services-card-06) and a Trigger.dev smoke task exist. Private Supabase reads and writes were verified. Verify current worker, preview and Gemini connectivity when needed. A ready worker alone does not prove a task completed. |
| [#07](https://trello.com/c/ld9tvipD) | Earlier benchmark tooling is absent from the merged tree. Recover or rebuild it as a separate task. Preserve original records for at least six diverse meetings and 30 items, keep holdouts untouched and have Ethan verify boundaries, facts and outcomes.                 |
| [#08](https://trello.com/c/pvcRSSHH) | [Discovery](src/discovery/) found the October 22 meeting, clip 1319. Offline and live indexes are local SQLite files. Scheduled collection is off.                                                                                                                          |
| [#09](https://trello.com/c/YOJtYevz) | [Archive](src/documents/) verified the agenda PDF and HTML minutes in private development storage. Reruns reused versions. Manifests live in the bucket. Postgres synchronization remains open.                                                                             |
| [#10](https://trello.com/c/CrFY7BsN) | [Extraction](src/extraction/) preserves raw and normalized text, versions and citation locations. Output stays in `.discovery/extractions/`. OCR is disabled. The development pair passed. Full benchmark validation awaits #07.                                            |
| #11–#13                              | #11 is next. [#12](https://trello.com/c/dxXIS1mw) traces a real agenda item to a recorded outcome. [#13](https://trello.com/c/YAKtHngL) adds scheduling and retries. Keep these separate.                                                                                   |
| #14–#38                              | Follow Gates 3–6 for editorial controls, public features, security and pilot launch. No release approval is implied here.                                                                                                                                                   |

## First steps for #11

- Review [domain states](src/domain/states.ts), [records schema](supabase/migrations/20261230000100_records.sql) and [citation code](src/extraction/extract.mts). Parse only successful extractions. Send ambiguous boundaries to review.
- **Test repeated numbers first.** Clip 1319 has action and workshop entries that restart at 1. The schema currently enforces unique `(meeting_id, item_number)`. Preserve the printed number and distinguish sections in the stable identity before persisting. Test repeated numbers across meetings, page breaks, consent groups and attachment lines.
- Preserve verbatim titles and separate actionable items, discussions, informational items, hearings and executive sessions. Cite explicit amounts, dates and attachments. Leave unknowns null. Never infer approval from an agenda.
- Use `cite()` with half-open UTF-16 offsets in normalized text. Join parts with one newline and split references at boundaries. Keep the document version and parser version with each span.
- Compare against reviewed development labels when available. Record coverage gaps explicitly. Leave outcome matching, summarization and scheduling for later cards.

## Operating limits and updates

- Keep the pilot limited to Comal County Commissioners Court. Keep public polling, automatic publication and recurring collection off. The owner confirmed development access. Review [#32](https://trello.com/c/UJa4q5VW) before scheduled production access.
- Reuse stored originals. For approved fresh downloads, follow the [archive instructions](README.md#comal-county-discovery-and-private-document-archive). The verified S3 path-style route preserves the exact bucket and county key. Keep its URL checks and request delays.
- Keep credentials, raw records, local indexes and holdouts out of Git. Record only public identifiers and check results.
- **Refresh this file with every card or material change.** Update the date, verified base revision, progress row, next action, checks, unresolved decisions and owner actions. Keep one current snapshot. Report whether changes are local, pushed or merged. Only record a Trello move after verifying it.
- Last implementation checks on `6ddab06` passed `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (49 tests), `git diff --check`, `pnpm build` and the pinned extraction check. Rerun applicable checks after changes.
