# Legation

**Continuing development?** Read the [agent handoff](HANDOFF.md) for Trello progress, open decisions and the next task, then review [AGENTS.md](AGENTS.md).

**Independent Civic Information** — helping ordinary voters understand what their government is proposing, what it decided, and where they can verify it.

![Legation Brand Kit](docs/brand/brandkit.jpg)

**v0.1 Scope:** Comal County, Texas Commissioners Court only. See [docs/product-v0.1.md](docs/product-v0.1.md), [docs/acceptance-v0.1.md](docs/acceptance-v0.1.md), and [docs/sources/comal-commissioners-court.md](docs/sources/comal-commissioners-court.md).

## Brand & Visual Identity

Legation uses a restrained, editorial civic visual system defined in [`docs/brand/brandkit.jpg`](docs/brand/brandkit.jpg):

- **Mark & Wordmark:** Architectural column `L` monogram (Navy on Light, Limestone on Dark `#1A2A36`) paired with the **Legation** editorial serif wordmark and **Independent Civic Information** sans-serif tagline.
- **Color Palette:**
  | Token         | Hex       | Usage                                                           |
  | :------------ | :-------- | :-------------------------------------------------------------- |
  | **Ink**       | `#121617` | Primary text and wordmark                                       |
  | **Limestone** | `#F6F4EC` | Primary light canvas and card surfaces                          |
  | **Navy**      | `#1B355A` | Primary brand accent, mark, and key actions                     |
  | **Verified**  | `#57865E` | Verified official source badges and confirmation states         |
  | **Amber**     | `#CE8E3A` | Notices, pending states, and non-production environment banners |
- **Typography:**
  - **Editorial Serif:** Wordmark, page headers, and proposal titles
  - **Sans-Serif:** Body copy, summaries, UI labels, and navigation
  - **Monospace:** Jurisdiction tags (`COMAL COUNTY`), `VERIFIED SOURCE` badges, record IDs, and metadata
- **UI Cards:** Limestone surfaces with subtle hairline borders, rounded corners, monospace jurisdiction and verified-source badges at the top, and calm editorial hierarchy.

## Tech Stack

- **Web App:** Next.js (App Router) + TypeScript + Tailwind CSS
- **Database / Auth / Storage:** Supabase (Postgres + RLS + private raw-record storage)
- **Scheduled Jobs:** Trigger.dev (`@trigger.dev/sdk`, configured in `trigger.config.ts`)
- **AI Drafting:** Google Gemini API (`@google/genai`, server/worker-side only behind `SummarizerClient`)
- **Hosting:** Vercel
- **Package Manager:** `pnpm`

## Prerequisites

- Node.js `>= 20.9.0` (LTS 24 recommended; pinned in `.nvmrc`)
- `pnpm` (`>= 10`)

## Local Setup

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Create your local environment file from the secret-free template:

   ```bash
   cp .env.example .env.local
   ```

   No external credentials are required to start the local shell or run unit tests in Card `#04`. To preview clearly labeled synthetic fixtures locally, set `LEGATION_FIXTURE_MODE=true` in `.env.local`.

3. Start the development server:

   ```bash
   pnpm dev
   ```

   Open [http://localhost:3000](http://localhost:3000). Non-production environments display a persistent amber banner at the top of every page.

## Verification Commands

```bash
pnpm format:check   # Prettier check
pnpm lint           # ESLint (Next.js core-web-vitals + TypeScript)
pnpm typecheck      # Strict TypeScript check (`tsc --noEmit`)
pnpm test           # Vitest unit tests (env & guardrail checks)
pnpm build          # Next.js production build check
```

## Environment Variables

All supported variables are documented in [`.env.example`](.env.example) and validated at runtime by [`src/config/env.ts`](src/config/env.ts).

Key safety guardrails enforced in code:

- `LEGATION_FIXTURE_MODE=true` is **rejected** when `LEGATION_APP_ENV=production`.
- `LEGATION_PUBLIC_POLLING_ENABLED` must remain `false` in v0.1 across all environments.
- `LEGATION_AUTO_PUBLISH_ENABLED` defaults to `false` (human review required).
- `NEXT_PUBLIC_APP_ENV` must match `LEGATION_APP_ENV` so non-production banners cannot be silently hidden.
- Keep separate credentials/projects for `development`, `test`, and `production`. Never prefix server-only secrets with `NEXT_PUBLIC_`.

## Repository Structure

```text
docs/               Product contract, acceptance gates, verified county source inventory, and brand kit (`docs/brand/brandkit.jpg`)
src/app/            Next.js App Router shell
src/components/     Shared UI components (including NonProductionBanner)
src/config/         Zod environment validation and guardrail tests
src/domain/         Shared domain state/record contracts and synthetic dev fixtures
src/parsing/        Agenda and minutes items with section identity (#11)
src/trigger/        Trigger.dev background task directory
supabase/           Database migrations and RLS policies (starting in Card #05)
```

## Trigger.dev development smoke test

From the project root, run `npx trigger.dev@latest login` and authorize the CLI
in your browser. Run `npx trigger.dev@latest dev` and keep it running.
In the Development dashboard for `proj_gaouizpkxjfokcjnwwxe`, test
`legation-smoke` with `{}`. A completed run returns `{"ok":true}` without
reading records or calling external APIs.

For server-side triggering, configure the development `TRIGGER_SECRET_KEY`
in the ignored `.env.local`. Keep it out of browser code and version control.

## Development services (Card #06)

Use Node 24 and copy `.env.example` to `.env.local` only if the file is absent.
Set both `LEGATION_APP_ENV` and `NEXT_PUBLIC_APP_ENV` to `development`.
Keep polling and auto-publication disabled. Never put a server credential in a
`NEXT_PUBLIC_` variable. The smoke command reads the environment and the
ignored local file. Missing settings or failed checks return a nonzero exit code.

1. **Supabase** — Use a separate development project with Auth and Storage.
   Verify its ref in the dashboard before linking. With Supabase CLI 3.8,
   sign in using `supabase login --no-browser`. From this directory run
   `supabase db push --remote=<development-ref> --skip-vault --dry-run`.
   Check the target and pending versions before repeating without `--dry-run`.
   This command needs a direct database connection. Never include the synthetic seed. Keep the
   `legation` schema private. See [database checks](supabase/README.md).
   Set `SUPABASE_DEV_PROJECT_REF` independently of `NEXT_PUBLIC_SUPABASE_URL`.
   Set `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the publishable or legacy anon key.
   Supply `SUPABASE_SERVICE_ROLE_KEY` only to the trusted check process.
2. **Gemini** — Use a development-only Google AI Studio key restricted to
   the Gemini API. Confirm quotas, spending limits and alerts with the owner.
   Set `GEMINI_API_KEY` securely and choose an available `GEMINI_MODEL_ID`.
   Decision D-11 selects Gemini in place of the card's original provider.
3. **Vercel** — Scope development variables to Preview. Set
   `VERCEL_PREVIEW_URL` locally to a deployment-specific HTTPS URL ending
   in `.vercel.app`. Use a preview showing the development banner. A protected
   preview requiring sign-in will fail the unauthenticated check. Keep access
   controls enabled and verify that preview separately.
4. Run `pnpm smoke:dev`. On the managed cloud proxy use
   `NODE_USE_ENV_PROXY=1 pnpm smoke:dev`. Allow the exact Supabase project
   and preview hosts plus `generativelanguage.googleapis.com`. The command
   reads the published view, checks bucket privacy, uploads a unique synthetic
   text marker under `legation-raw/smoke/`, checks privileged and denied
   downloads, and deletes the marker in a finally block. Inspect that prefix
   after an interruption or cleanup error. The Gemini check reads model
   capabilities without sending records or generating text. The preview check
   requests only the home page.
5. Verify Trigger.dev separately using the smoke task above. In a remote
   terminal use `npx trigger.dev@latest login --no-browser`. With the worker
   active, run `npx trigger.dev@latest tasks trigger legation-smoke --env dev --payload '{}'`
   and confirm completion in the development dashboard.

Production requires a separate Supabase project, Vercel Production variables,
Trigger.dev production keys and a separately budgeted Gemini key. Keep these
out of preview deployments, development shells and CI test logs.

## Comal County discovery and private document archive

Use Node 24.5 or newer and the development Supabase settings from the smoke
check. In a fresh workspace, rebuild the live index first. For an authorized
one-day development check, run the commands below one at a time, leaving at
least ten seconds between runs. Keep permission flags command-local.

```bash
LEGATION_DISCOVERY_APPROVED=true LEGATION_COMAL_ARCHIVE_PERMISSION=true pnpm discover archive 2026-10-22 2026-10-22
LEGATION_APP_ENV=development LEGATION_COMAL_DOCUMENT_PERMISSION=true pnpm documents granicus:view=1:clip=1319 agenda
LEGATION_APP_ENV=development LEGATION_COMAL_DOCUMENT_PERMISSION=true pnpm documents granicus:view=1:clip=1319 minutes
```

Discovery checks the single Granicus publisher page and selects an inclusive
1–92 day window. The explicit archive permission only covers the documented
default robots exclusion for a single day. Specific restrictions still apply.
Incremental mode checks both RSS feeds and reuses a recent archive until feeds
change or 24 hours pass. RSS publication dates never set meeting dates.
Neither recurring polling nor publication is enabled.

```bash
pnpm discover offline 2026-10-15 2026-11-17 /path/to/index.html
pnpm discover offline 2026-10-15 2026-11-17 /path/to/index.html /path/to/agendas.xml /path/to/minutes.xml
```

The CLI keeps offline and live SQLite indexes separate in `.discovery/`.
Document downloads accept only discovered live links. Granicus uses a legacy
S3 bucket name containing underscores. The importer validates its single
redirect before converting the same bucket and key to
[AWS path-style addressing](https://docs.aws.amazon.com/AmazonS3/latest/userguide/VirtualHosting.html#path-style-access).
The workspace needs access to `co-comal-tx.granicus.com` and `s3.amazonaws.com`.
The transport accepts only `/granicus_production_attachments/co-comal-tx/<hex>.pdf`
on S3. Treat all downloaded files as untrusted. Never render raw HTML.

The private development bucket `legation-raw` stores original bytes under
`sha256/<hash>` and append-only manifests under
`versions/<sha256(meeting ID + "/" + kind)>/`. Start at `first.json` and
follow `<version ID>.json` for each successor. The manifests record the source,
redirect and final URLs, SHA-256, MIME type, size, retrieval time and predecessor.
Identical reruns verify stored bytes and reuse the existing version.

Only `saved` and `unchanged` in the local `document_attempts` table indicate
verified storage. Retry interrupted runs with the same command. An object alone
does not establish completion. This workflow does not write Postgres tables.

## Text extraction and citation checks (#10)

Use Node 24 on Linux with Poppler (`pdfinfo`, `pdftotext`) and util-linux
(`/usr/bin/prlimit`). CI installs both packages. Use the development Supabase
environment from the archive step. No county requests or AI calls are needed.

```bash
LEGATION_APP_ENV=development pnpm extract granicus:view=1:clip=1319 agenda
LEGATION_APP_ENV=development pnpm extract granicus:view=1:clip=1319 minutes
LEGATION_APP_ENV=development pnpm extract:check
```

An optional final version UUID selects an earlier revision. Otherwise the
command follows the private manifest chain to the latest version. It checks
the source link, object size and SHA-256 before parsing. Missing or mismatched
bytes fail the run. Derived JSON stays in the ignored local directory
`.discovery/extractions/`, keyed by document UUID, parser and engine version.
Identical reruns reuse the file. Bump the parser version for changes to output.

Each part contains raw parser text, normalized text and a mapping between
them. PDF parts have one-based page numbers. HTML parts use heading or table
labels and an opening offset in the UTF-8 decoded HTML. Raw HTML extraction
means inert text with block separators after removing active content. Render
all excerpts as escaped plain text. Never render the original markup.

Use `cite(result, start, end)` from `src/extraction/extract.mts`. Offsets
are zero-based UTF-16 code units with an exclusive end. Join normalized
parts with one newline. A citation must start and end on text within a single
part. Its raw offsets refer to that part's raw string. Split citations at
boundaries. Changing the source version or parser requires fresh offsets.

Exit code 2 means `needs_review`. Blank or sparse pages, parser warnings,
irregular tables, suspicious characters and unsupported formats block
citations for the document. Layout checks are heuristic. A scanned page
with a readable header can still need manual review. OCR is disabled.
Extraction status does not imply editorial approval or publication.

The read-only `extract:check` verifies the archived October 22, 2026 development
pair against pinned hashes, page anchors, HTML table locations and raw text
offsets. It exercises five agenda pages and 31 minutes sections, including
27 tables. It does not evaluate decisions or open held-out documents.
The full human-reviewed #07 benchmark remains outstanding.

## Human-checked benchmark (#07, in progress)

[`benchmark/meetings.json`](benchmark/meetings.json) lists the approved meetings. Development
meetings may shape the parser. Holdout meetings stay closed until the final evaluation, and
the ordinary worksheet, save and score commands refuse to open them. Meetings that share an agenda file must stay in one split.

```bash
pnpm benchmark list
LEGATION_APP_ENV=development pnpm benchmark worksheet 1319
LEGATION_APP_ENV=development pnpm benchmark save 1319 /path/to/labels-1319.json
LEGATION_APP_ENV=development pnpm benchmark score 1319
```

`worksheet` writes one offline page to the ignored `.benchmark/` directory. It shows images of
the agenda pages beside the parsed answers, so extraction mistakes stay visible. `save` checks
the finished labels against the archived documents, stores them in the private bucket and pins
their hash in `meetings.json`. `score` lists every mismatch with its denominator.

`worksheet CLIP FIRST_PASS.json` adds an agent's independent reading. Items where the agent and
parser disagree come first, and its suggested outcome is preselected with a quote. Those labels
are marked `assisted`. The reviewer still answers for every item.

Ordinary development worksheets are `prefilled`: the reviewer sees the parser's answer first, which can hide
mistakes. Holdout labels must be `blind`. Keep clips 1326, 777 and 778 sealed until the owner opens
final evaluation. With the approved development archive configured, Node 24, Poppler,
util-linux, DejaVu Sans and the frozen packages installed, prepare Chromium once with
`pnpm exec playwright install chromium --only-shell`. Run `pnpm benchmark:check` to verify
the offline workflow against local synthetic inputs. The test uses no archive settings.

For unlabelled development clip 20, run `pnpm benchmark:review` with approved
development settings in the environment or the ignored .env.local. This alias uses
only the stored PDF pair. It needs no Chromium install. The equivalent explicit command is

```sh
LEGATION_APP_ENV=development pnpm benchmark blind 20 --development
```

Open `.benchmark/worksheet-20-blind.html` locally. This mode rejects holdouts and
already pinned meetings. Return the downloaded JSON privately for human review.
Do not pass a blind export to the ordinary prefilled worksheet importer.
For clip 20, follow the [private return instructions](docs/owner-review.md#return-clip-20-privately)
to check the export before any attestation or development storage write. Pinning is separate.

Only for authorized final evaluation, run:

```sh
LEGATION_APP_ENV=development pnpm benchmark blind 1326 --evaluation
```

Substitute 777 or 778 for their PDF pairs. The command reads existing private originals,
never downloads new records and refuses to overwrite `.benchmark/worksheet-1326-blind.html`.
Share only the private offline file with the designated human reviewer. HTML minutes are
reflowed into a fixed print layout with no source scripts, styles, live links or embedded
resources. Printed page numbers are specific to that worksheet. Images are omitted.
Record any omissions, uncertain formatting or evidence gaps for manual review. Keep the
same browser binary and fonts for comparable pagination. An optional trusted local
`LEGATION_BENCHMARK_CHROMIUM` executable overrides the managed browser for offline tests.

Use a private browser profile on a trusted device. The worksheet starts blank and saves
edits locally per meeting and both archived hashes. Use the page picker or Page Up / Page Down while the page viewer has focus. Alt+A and Alt+M switch documents. Each remembers its page. Zoom up to 300%. Find missing fields moves focus to the first problem. A ready row only means the required fields are filled. Save a private draft backup in Instructions before moving devices and restore it only on the matching worksheet. A backup contains the reviewer name and entries, without page images or model answers. It is separate from the reviewed label download. Reopen the same path in the same
browser profile and confirm the restore message. File storage varies by browser. If a
warning appears, keep the page open until the JSON download is verified. Clear the draft
after verifying the download. Clearing removes only this worksheet's saved progress.
Omit clock time and trailing Agenda or Continued in section keys. Record amendments,
votes and exact page evidence in the notes. Keep all outputs outside Git.
No item parser or suggested answers are used. Blind import and scoring remain locked.

## Agenda and minutes items (#11, in progress)

```bash
LEGATION_APP_ENV=development pnpm items:check
```

This parses only the pinned October 22, 2026 pair (clip 1319) into the ignored
`.discovery/items/` directory. It makes no county requests, AI calls or database
writes. It checks structure and citations, not accuracy. Every result carries
`accuracyBenchmarked: false` until the #07 benchmark exists.

Item numbers restart in each agenda section, so an item is identified by meeting,
section and printed number, such as `granicus:view=1:clip=1319/workshop/1`. The
section key drops the printed time and "CONTINUED". A duplicate number within one
section gets no key and goes to review. The key describes one printed agenda. If a
revised agenda renumbers its items, the same key can refer to a different item.
As a precaution, legation-items-v3 and later send every superseding agenda to owner review,
including formatting-only revisions. It keeps printed numbers, source spans and the
previous version ID but returns null keys. Compare the two originals before resolving
identity. Do not transfer decisions, labels or approvals by number.

- **Titles** are verbatim, with only whitespace normalized. Titles that cross a page
  cite both pages.
- **Kinds** come from the title wording, or from the section when the title has none.
  `kindBasis` records which. Proclamations on the action agenda count as actionable
  because that agenda says its subjects will be "acted upon". Ethan confirmed this on 2026-12-30.
- **Facts** are only the dollar amounts and dates printed in a title. Their meaning is
  not inferred. Missing details stay null or empty.
- **Minutes** discussion, motions and votes stay in `uninterpreted`. Outcomes belong
  to #12.
- **Unclear input** sets `needs_review` with a named issue instead of a guess.
