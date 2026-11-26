# Legation

Independent civic information platform helping ordinary voters understand what their government is proposing, what it decided, and where they can verify it.

**v0.1 Scope:** Comal County, Texas Commissioners Court only. See [docs/product-v0.1.md](docs/product-v0.1.md), [docs/acceptance-v0.1.md](docs/acceptance-v0.1.md), and [docs/sources/comal-commissioners-court.md](docs/sources/comal-commissioners-court.md).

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
docs/               Product contract, acceptance gates, and verified county source inventory
src/app/            Next.js App Router shell
src/components/     Shared UI components (including NonProductionBanner)
src/config/         Zod environment validation and guardrail tests
src/domain/         Shared domain state/record contracts and synthetic dev fixtures
src/trigger/        Trigger.dev background task directory
supabase/           Database migrations and RLS policies (starting in Card #05)
```
