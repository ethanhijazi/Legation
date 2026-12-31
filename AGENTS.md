# AGENTS.md — Legation Engineering & Editorial Operating Rules

Start with [HANDOFF.md](HANDOFF.md) for the current card, blockers and verified baseline. Read this file together with `docs/product-v0.1.md`, `docs/acceptance-v0.1.md`, and `docs/sources/comal-commissioners-court.md` before making any changes.

## 1. Mission & Priority Order

Legation is an independent, non-government civic information platform helping ordinary voters understand what their government is proposing, what it decided, and where they can verify it.

**Priority order:**

1. Accuracy and neutral framing
2. User trust
3. Growth

## 2. Frozen v0.1 Scope

- **Covered governing body:** Comal County, Texas Commissioners Court **only** (`comal-county-commissioners-court`).
- **Deferred (do not build in v0.1):** New Braunfels city government, other county boards, Texas state government, U.S. federal government, candidate profiles, local news ingestion/leaning labels, public comments, trending/engagement ranking, native apps.
- **Public polling:** Hard-disabled in production (`LEGATION_PUBLIC_POLLING_ENABLED=false`). Do not add workarounds based on email confirmation, IP, GPS, or self-entered ZIP.
- **Publication default:** Human review required (`LEGATION_AUTO_PUBLISH_ENABLED=false`). Never auto-publish drafts without passing Card `#20` gates and explicit owner authorization.
- **No fabricated data in production:** `LEGATION_FIXTURE_MODE=true` is strictly rejected in production. Never fabricate official records, votes, impacts, dollar amounts, or citations. Unknowns remain explicitly `null`/unknown.

## 3. Source, Data & AI Rules

- **Official evidence only:** Follow the verified county-to-vendor authority chain in `docs/sources/comal-commissioners-court.md` (`comalcounty.gov/175` → `co-comal-tx.granicus.com`, `view_id=1` → validated redirects to `granicus_production_attachments.s3.amazonaws.com/co-comal-tx/`). Never copy local-news summaries into official proposal facts.
- **Respect `robots.txt` and access controls:** Never bypass access controls or spoof search-engine `User-Agent` strings. Note the Granicus `robots.txt` governance check documented in `docs/sources/comal-commissioners-court.md` §5 before enabling scheduled production crawling.
- **Three independent states:** Keep **ingestion state**, **review/publication state**, and **government decision state** strictly separate. An agenda listing establishes only that an item was scheduled; official minutes establish what happened. Separate proposed wording from the adopted motion.
- **AI provider (Decision `D-11`):** Use **Google Gemini API** (`@google/genai`) server/worker-side only behind the provider-agnostic `SummarizerClient` interface. Page views must **never** trigger AI generation.
- **Free Tier privacy boundary:** While `GEMINI_TIER=free`, send **only public official government records** to Gemini. Never send private user/account/correction-submitter/verification data to Free Tier endpoints.
- **Secrets safety:** Never commit `.env*` files, print secrets in logs, or expose server-only credentials (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `TRIGGER_SECRET_KEY`) in client bundles.

## 4. UI & Frontend Design — Brand Kit Requirement

Whenever any UI or frontend design work happens (pages, layouts, components, cards, badges, icons, emails, or marketing/explainer pages), **always follow the Legation Brand Kit** in `docs/brand/brandkit.jpg`:

- **Visual tone:** Calm, trustworthy, non-partisan editorial civic design. Avoid flashy gradients, social-feed clutter, or sensational styling.
- **Brand mark & icons:** Use the architectural `L` monogram in Navy (`#1B355A`) on Light (`#F6F4EC`) or Limestone on Dark (`#1A2A36`), paired with the editorial serif **Legation** wordmark and **Independent Civic Information** tagline.
- **Color palette:**
  - **Ink (`#121617`):** Primary text and wordmark
  - **Limestone (`#F6F4EC`):** Primary light canvas and card backgrounds
  - **Navy (`#1B355A`):** Primary brand accent, mark, links, and primary actions
  - **Verified (`#57865E`):** Official verified-source badges and verification states
  - **Amber (`#CE8E3A`):** Cautions, pending/notice states, and non-production banners
- **Text contrast:** Verified and Amber are for fills, borders and icons. For text use `#3B6343` (green) and `#7A4D0F` (amber).
- **Verified-source badge:** Show it only when a record links to an archived official document. It describes the source, not the accuracy of a summary. Never show it on synthetic or fixture records.
- **Implementation:** Color and font variables live in `src/app/globals.css` (fonts load in `src/app/layout.tsx`: Source Serif 4, Inter, IBM Plex Mono). The mark is `src/components/BrandMark.tsx`. `explainer/` predates the kit.
- **Typography hierarchy:**
  - **Editorial Serif:** Wordmark, page headings, and proposal/item titles
  - **Sans-Serif:** Body copy, plain-English summaries, navigation, and controls
  - **Monospace:** Jurisdiction labels (e.g., `COMAL COUNTY`), `VERIFIED SOURCE` pills, dates, record IDs, and source citations
- **UI card pattern:** Light Limestone surfaces with subtle hairline borders, rounded corners, top-row monospace jurisdiction tag + soft-tinted `VERIFIED SOURCE` pill with check icon, and clear editorial spacing.

## 5. Repository Layout

- `src/app/` — Next.js App Router pages and layouts
- `src/components/` — Shared UI components
- `src/config/` — Zod-validated environment configuration and safety guardrails
- `src/domain/` — Shared domain contracts, state enums, and non-production synthetic fixtures (no external SDK imports)
- `src/discovery/`, `src/documents/`, `src/extraction/` — Meeting discovery, private archive and citation mapping
- `src/parsing/` — Agenda and minutes items, section identity and cited title facts
- `benchmark/`, `src/benchmark/` — Benchmark meeting selection, review worksheet, labels and scoring
- `scripts/` — Development CLI entry points and verification checks
- `src/trigger/` — Trigger.dev v4 background tasks (configured in `trigger.config.ts`)
- `supabase/` — Versioned database migrations and RLS policies (starting in Card `#05`)
- `docs/` — Release contract, acceptance gates, verified source inventory, and brand kit (`docs/brand/brandkit.jpg`)

## 6. Development & Verification Commands

Package manager: **`pnpm`** (do not mix `npm` or `yarn` lockfiles).

```bash
pnpm install          # Install dependencies
pnpm dev              # Start local Next.js dev server (http://localhost:3000)
pnpm format:check     # Verify Prettier formatting
pnpm lint             # Run ESLint
pnpm typecheck        # Run TypeScript strict type checking
pnpm test             # Run Vitest unit tests
pnpm build            # Verify production Next.js build
```

## 7. One-Card-at-a-Time Delivery Workflow

- Use the Trello board (`https://trello.com/b/w91WSo0x/legation`) as the roadmap and this repository as evidence of implementation.
- Work **one numbered card at a time**; verify its dependencies first. Do not silently implement subsequent cards.
- Verify current official documentation before introducing or changing external integrations (Next.js, Supabase, Trigger.dev, Google Gemini API).
- Flag conflicts between the brief, Trello board, and repository explicitly instead of silently choosing one.
- Finish every card with: files changed, exact checks run, remaining risks, and any owner setup actions.
- Update [HANDOFF.md](HANDOFF.md) in the same change whenever progress, blockers, setup or the next card changes. Include the verification date, exact checks, skipped checks and remaining owner decisions. Never copy credentials or private records into the handoff.
- Compare the latest board, handoff and Git history before resuming. Distinguish implementation, human acceptance and deployment. When the board is unavailable, identify the snapshot used and leave live status unconfirmed.
