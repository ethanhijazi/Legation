# Legation v0.1 — Product & Release Contract

- **Version:** 0.1.0 (approved by Ethan on 2026-11-26)
- **Status:** Approved release contract (Trello Card `#01`)
- **Roadmap Reference:** Trello board `Legation` (`https://trello.com/b/w91WSo0x/legation`), Card `#01 · Define the v0.1 release contract`
- **Priority Order:** 1) Accuracy and neutral framing → 2) User trust → 3) Growth

---

## 1. Purpose & What v0.1 Must Prove

Legation is an independent, non-government civic information platform that helps ordinary voters quickly understand what their government is proposing, what it decided, and where they can verify it.

**v0.1 is a trust and accuracy proof, not a scale or engagement release.** It must prove:

1. **Verifiable end-to-end lineage:** Official Comal County Commissioners Court records from one approved primary source path can be ingested as immutable document versions, extracted with page/section references, normalized into agenda items, and reconciled against official outcome records without conflating what was proposed with what was adopted.
2. **Evidence-bound AI + human editorial control:** Pre-generated **Google Gemini API** summaries grounded strictly in supplied official text (never generated on page load, isolated behind a provider-agnostic `SummarizerClient` interface) can explain items in neutral plain English with claim-level citations, explicit unknowns, deterministic publication checks, and mandatory human review before anything becomes public.
3. **Transparent public presentation:** Any visitor can read covered items, meetings, citations, and coverage limits without creating an account, while routine items remain discoverable and Highlights follow published deterministic rules.
4. **Scope discipline:** Public polling, comments, trending, news coverage, and additional jurisdictions remain disabled or deferred until accuracy and trust are demonstrated.

**First technical milestone:** Trace **one real Comal County Commissioners Court item** end to end from its official agenda listing to its documented official outcome record, with every displayed substantive claim verified against cited primary evidence.

---

## 2. Coverage Boundary, Audience & Definitions

### 2.1 Covered Governing Body
- **Included (v0.1 only):** Comal County, Texas Commissioners Court.
- **Excluded (later work):** City of New Braunfels, other Comal County boards/offices, Texas state government, U.S. federal government.

### 2.2 Official-Source Allowlist (Initial Policy)
- **Single approved official source path first:** Discovery starts at Comal County’s official *Agendas & Official Minutes* page and county Agenda Center, following the county’s verified official links (including county-linked Granicus portals if confirmed in `#03`).
- Exact verified URLs, vendor authority chain, document formats, and crawl/rate limits are established in Card `#03` (`docs/sources/comal-commissioners-court.md`) — not assumed here.
- **Non-official sources:** Local news, social media, and third-party commentary never establish official proposal facts and are out of scope for v0.1.

### 2.3 Initial Coverage Window & Disclosure
- Coverage in v0.1 is bounded to **one governing body and an explicitly documented date range**, never presented as all government activity in Comal County.
- Proposed initial backfill target (from Card `#37`, pending confirmation after `#03` live source verification): **latest 6 completed meetings plus published upcoming meetings**.
- Actual start/end dates, last successful source check timestamp, publication lag (e.g., agendas posted before certified minutes exist), and known omissions/gaps must be disclosed publicly on the site.

### 2.4 Target Audience
- Ordinary Comal County residents and voters seeking fast, plain-English, source-verifiable explanations of county actions.
- All public content must be readable **without an account**.

### 2.5 What a "Proposal" / Agenda Item Means
- Not every Commissioners Court agenda item is a yes/no policy proposal or bill.
- Legation models **all covered agenda items** and classifies item types clearly so readers are not misled:
  - Actionable proposals (orders, resolutions, contracts, budgets, tax/fee items, plats/variances, appointments, etc.)
  - Consent / routine administrative items (kept discoverable, with consent-group relationships preserved)
  - Public hearings
  - Discussion / workshop / informational items
  - Executive / closed session listings (documented only as listed/resolved in official records)
- **Strict status separation:**
  - An **agenda listing** establishes only that an item was scheduled.
  - An **official outcome record** (certified/approved minutes or other approved decision record) establishes what happened.
  - **Proposed wording** is stored and displayed separately from the **motion actually adopted** (including amendments, deferrals, withdrawals, or corrections).
  - **Decision** is distinct from **implementation**; Legation does not infer implementation from a vote.

---

## 3. Epistemic & Methodological Disclosures (Required in Public Copy)

Legation v0.1 must state plainly—on the Methodology/Coverage page and where relevant in-context—that:

1. **Independent status:** Legation is independent and is not affiliated with or endorsed by Comal County or any government agency.
2. **AI does not guarantee neutrality or truth:** AI models assist in drafting plain-English summaries from supplied official records, and deterministic validators check citations and structured facts, **but neither AI generation nor automated checks guarantee neutrality or zero errors**. Human review, visible citations, explicit unknowns, and a public correction path are core safeguards.
3. **Unknowns stay explicit:** Missing minutes, unrecorded individual votes, unspecified dollar totals, or undocumented affected populations are shown as unknown/not documented—never guessed or inferred from attendance or context.
4. **Polls are nonrepresentative:** Both the v0.1 private sandbox poll mechanics and any future verified public polls represent **voluntary, unrepresentative opinion samples**—not official elections, not public comment submissions to the county, and not statistically representative surveys of Comal County residents.

---

## 4. Frozen v0.1 Scope vs. Non-Goals

### 4.1 In Scope for v0.1

| Area | Frozen v0.1 Deliverables |
| --- | --- |
| **County Data Pipeline** | Source-specific connector for Comal County Commissioners Court behind a shared adapter contract; immutable raw document storage (hash, MIME, size, URL, retrieval time, revision history); text extraction with page/section/offset references; structured agenda-item parsing; agenda-to-minutes outcome reconciliation; scheduled Trigger.dev jobs with idempotency, retries, and stale-source tracking. |
| **AI Drafting & Validation** | Server/worker-only **Google Gemini API** summary generation behind a provider-agnostic `SummarizerClient` interface, strictly from supplied public official evidence (never triggered by page views; **Free Tier rule:** public government records only—never send private user/account/correction-submitter/verification data to Google's Free Tier); stored prompt/model/schema versions; deterministic claim/citation/fact validation separating hard blockers from reviewable warnings; source-revision invalidation. |
| **Human Review & Ops** | Private admin authentication & server/DB-enforced authorization; review dashboard with side-by-side official evidence, `Publish`, `Reject`, and `Request new summary` actions, reason tags, version-locked approvals, and append-only audit history; correction/unpublish/reprocessing controls with public correction notices; admin pipeline health, alerts, pause/kill switches, and AI cost controls. |
| **Public Responsive Website** | Unauthenticated mobile-first website with: **Home** (recent activity, upcoming confirmed items, deterministic rule-based **Highlights** explaining why each item appears), **All Proposals** directory (search, date/status/type filters, routine items discoverable), **Meeting Archive & Meeting Detail**, **Proposal Detail** (explanation, original wording, citations, decision timeline, unknowns), and **Methodology / Coverage & private Correction Report** intake. |
| **Optional Reader Accounts** | Optional Supabase sign-in for saving personal bookmarked proposals only; per-user RLS; account/bookmark deletion; explicitly labeled as separate from voter eligibility; never required to read public pages. |
| **Private Sandbox Polls** | Non-production/private sandbox testing poll mechanics (yes/no/skip, change/withdraw before close, hidden counts/results until posted close, aggregate-only post-close release above privacy threshold, rewording invalidation) with synthetic users only. **Public polling remains hard-disabled in production.** |

### 4.2 Explicitly Out of Scope (Non-Goals for v0.1)

- **Live public polling or real voter-eligibility verification** (blocked pending verified identity + current voter registration + Comal County jurisdiction eligibility, authorized data access, privacy/legal review, and explicit owner launch decision — tracked in `#29` and `L1`).
- **Public comments, discussion threads, or free-text political opinions.**
- **Trending or engagement-based ranking** (deferred to `L3`; live poll counts or support percentages may never rank content).
- **LLM-generated "importance" or "bias" scores.**
- **Local news ingestion, related coverage links, or political-leaning labels** (deferred to `L2`; when later added, must remain strictly separate from official facts and use `"Not rated"` when no supported assessment exists).
- **Additional jurisdictions or bodies** (New Braunfels city government, other county boards, Texas state, U.S. federal — deferred to `L3`).
- **Candidate profiles** (deferred to `L3`).
- **Native iOS/Android mobile apps** (deferred to `L3`).
- **Default auto-publication** (off by default in v0.1; never enabled without passing `#20` pilot accuracy gates, configurable eligibility rules, kill switch, and explicit owner authorization).

---

## 5. Actors & Permissions

| Actor | Auth Level | Allowed Capabilities (v0.1) | Explicitly Prohibited |
| --- | --- | --- | --- |
| **Anonymous Public Reader** | None | Browse Home, All Proposals, Meetings, Proposal Detail, Methodology/Coverage; open cited official evidence; submit private factual correction reports. | Viewing unpublished drafts, reviewer notes, admin UI, private storage originals (unless explicitly authorized read-only), or submitting poll responses. |
| **Optional Signed-In Reader** | Verified account email (Supabase Auth) | Everything Anonymous Readers can do, plus save/remove personal bookmarked proposals and delete their own account/bookmarks. | Viewing drafts or admin data, modifying any public content, accessing another user’s bookmarks, or voting in any public poll (account verification ≠ voter eligibility). |
| **Authorized Reviewer / Admin** | Server- & DB-enforced privileged role (Ethan in v0.1) | Inspect review queue and evidence, run `Publish` / `Reject` / `Request new summary`, issue corrections/retractions, trigger reprocessing, view pipeline health/costs, toggle pause/kill switches. | Bypassing hard evidence/citation validation blockers; silently overwriting approved published versions without version/correction history; accessing pre-close sandbox poll tallies. |
| **Automated Pipeline Worker** | Server-side service credentials (Trigger.dev / backend only) | Discover meetings, store immutable source files, extract text/spans, parse facts, reconcile outcomes, draft summaries, run deterministic validators, record job telemetry. | Directly publishing drafts in default human-review mode; executing untrusted instructions inside source documents; exposing service credentials to browser bundles. |
| **Synthetic Sandbox Tester** | Non-production fixture identity only | Exercise sandbox poll mechanics (`yes`/`no`/`skip`, change/withdraw before close) in non-production/private sandbox environments. | Existing in production or unlocking real public polls. |

---

## 6. Required Page Fields & Public/Admin Screens

### 6.1 Proposal Detail Page — Required Fields
Every published proposal/item detail view must support the following fields (all substantive claims linked to evidence):

1. **Original title & wording:** Verbatim item title/text and original numbering from the official agenda/record.
2. **Short plain-English explanation:** Neutral, pre-generated summary grounded strictly in supplied official text.
3. **What would change (vs. what was decided):** Documented proposed change, clearly separated from the motion actually adopted when an official outcome exists (including amendments).
4. **Who it applies to / affected area:** Shown **only when explicitly documented** in the official record; otherwise explicitly marked as not specified in the available official record.
5. **Current stage & item type:** Clear distinction among item types (actionable proposal, consent/routine, hearing, discussion/informational, executive session) and official stage (`Scheduled`, `Amended`, `Deferred`, `Withdrawn`, `Approved`, `Rejected`, or `Outcome pending / unknown`).
6. **Relevant dates:** Meeting date, confirmed decision date (kept separate if different or unknown), and effective/deadline dates only if documented.
7. **Amounts / financial terms:** Shown only when documented in the official record; distinguishes proposed vs. approved amounts and appropriation vs. actual spending.
8. **Source citations:** Claim-level links resolving to the exact immutable document version, page/section reference, evidence excerpt, and official source URL.
9. **Explicit unknowns:** Dedicated clear indicator for missing/forthcoming official minutes, unrecorded individual roll-call votes, unspecified costs/scope, or unresolved ambiguities.
10. **Decision timeline:** Chronological list of official events (agenda posted, amended, deferred, minutes approved, etc.) citing each record and noting draft vs. approved minutes status.
11. **Retrieval & revision metadata:** Source retrieval timestamp (last successful check), summary revision ID/version, and any public correction/retraction notice with date.
12. **Poll area placement (future / sandbox only):** Explanation and official evidence always appear **before** any poll area; in production v0.1, public polling is disabled.

### 6.2 Screens & Surfaces Inventory

**Public website (responsive, mobile-first, no login required):**
- **Home (`/`):** Plain-English framing of Comal County Commissioners Court scope, recent covered items, upcoming documented meetings/decisions, deterministic rule-based **Highlights** (each displaying a visible *"Why this is highlighted"* reason), coverage/freshness banner, and prominent navigation to **All Proposals**.
- **All Proposals (`/proposals`):** Complete directory of published covered items (including routine and non-actionable items), accessible search, filters (date range, stage/status, item type), URL-persisted state, pagination, coverage/freshness notice, and explicit empty/stale/error states.
- **Meeting Archive & Meeting Detail (`/meetings`, `/meetings/[id]`):** Chronological list of covered meetings with date, session type (regular/special/cancelled/split when documented), official agenda/minutes/attachment links, document availability status, and published items in original agenda order (never leaking drafts to fill gaps).
- **Proposal Detail (`/proposals/[id]`):** All required fields from §6.1 plus bookmark control for optional signed-in readers.
- **Methodology, Coverage & Corrections (`/methodology`):** Approved source inventory, exact coverage date range, last successful update, known omissions/gaps, AI + human review explanation, neutrality & poll disclosures (§3), correction history policy, and abuse-resistant **private correction-report intake form** (no public comments).
- **Optional Account & Saved Proposals (`/account`, `/saved`):** Sign-in, sign-out, saved bookmarks list, account/data deletion, and explicit notice that account verification does not grant voter/poll eligibility.

**Private admin surfaces (restricted to Authorized Reviewer/Admin):**
- **Admin Sign-In & Role Gate (`/admin/login`)**
- **Review Queue & Item Review Detail (`/admin/review`):** Evidence excerpts and official links side by side with draft claims, citations, unknowns, deterministic validator results, and revision diffs; version-locked `Publish`, `Reject`, and `Request new summary` actions with required reason tags and audit history.
- **Corrections & Reprocessing Controls (`/admin/corrections`):** Retract/unpublish with visible public correction notice, queue regeneration into a new reviewable draft, inspect source-revision invalidations.
- **Pipeline Health & Cost Controls (`/admin/health`):** Last attempt vs. last successful fetch, backlog, failed jobs, review wait time, source freshness, per-run AI usage/cost against caps, and global pause/kill switches.

**Non-production surface only:**
- **Private Sandbox Poll View:** Explicitly badged non-production sandbox exercising poll mechanics (`#30`) with synthetic eligibility fixtures; inaccessible in production.

---

## 7. End-to-End Data Lineage & State Separation

Every published fact must trace backward through an immutable chain:

```text
Official Source URL (allowlisted)
  → Immutable Document Version (SHA-256 hash, MIME, byte size, retrieval timestamp, revision chain)
    → Extracted Text + Evidence Spans (raw + cleaned text, parser version, page/section/offset anchors)
      → Normalized Agenda Items & Structured Facts (verbatim wording, nullable unknowns, consent groups)
        → Reconciled Decision Events (official minutes / outcome record, authority state, adopted motion vs. proposal)
          → Draft Summary Version (Google Gemini API server-side only via SummarizerClient, prompt/model/schema versions, claim → evidence span IDs)
            → Deterministic Validation Run (resolvable citations, critical fact checks, source-freshness check)
              → Human Review Decision (version-locked Publish / Reject / Request new summary + reason tag + audit log)
                → Public Published Snapshot (approved version only; invalidated or flagged on source change / correction)
```

**Three states MUST remain strictly independent in schema and UI:**
1. **Ingestion state:** Discovered, fetched, extracted, failed, stale, or source-revised.
2. **Review / publication state:** Draft, validation-blocked, pending review, approved/published, rejected, retracted/corrected, superseded.
3. **Government decision state:** Scheduled, hearing held, deferred, withdrawn, amended, approved, rejected, or unknown/pending official minutes.

---

## 8. Operational Modes

| Mode / Switch | Default in v0.1 | Behavior & Guardrails |
| --- | --- | --- |
| **Human-Review-Only Publication** | **ON (Production default)** | No draft becomes public without passing hard deterministic validation checks **and** receiving a version-locked approval from an authorized reviewer. |
| **Auto-Publication** | **OFF (Hard default)** | Disabled in v0.1. May only be considered after `#20` pilot accuracy gates pass, eligibility rules and kill switch are implemented, and Ethan explicitly enables it. |
| **Public Polling** | **OFF (Hard-disabled in Production)** | All public poll submission and live-ballot endpoints fail closed in production. Cannot be unlocked by email sign-in or client flags. |
| **Private Sandbox Polling** | **Non-production only** | Permitted only in dev/staging/private sandbox with synthetic identities and visible non-production banner. |
| **Fixture / Demo Mode** | **OFF in Production** | Used only in local dev/testing; must render a prominent non-production banner and fail closed if accidentally enabled in production. |
| **Global Pause / Kill Switches** | **Available to Admin** | Independent switches to pause scheduled ingestion/AI drafting and freeze new publication during source outages, parser drift, or budget threshold alerts without losing stored records. |

---

## 9. Release Gates (High-Level)

Detailed pass/fail checks are tracked in [acceptance-v0.1.md](file:///Users/ethan/Documents/Legation/docs/acceptance-v0.1.md). v0.1 cannot launch publicly unless all six gates pass:

1. **Gate 1 — Scope & Verified Source Contract (`#01`, `#03`):** Release boundary signed off by Ethan; live Comal County source structure, vendor authority chain, formats, and gaps verified and documented.
2. **Gate 2 — Single-Item End-to-End Trace (`#12`, `#24`):** At least one real historical Comal County Commissioners Court item traced from agenda to official minutes with every displayed claim verified against its exact cited source.
3. **Gate 3 — Pilot Accuracy Gate (`#07`, `#20`):** Evaluated against human-checked historical records (including held-out split): **100% resolvable citations** and **0 observed critical errors** in amounts, dates, or outcomes, with sample size and exclusions reported explicitly.
4. **Gate 4 — Security, Draft Isolation & Poll-Disabled Gate (`#05`, `#17`, `#22`, `#30`, `#33`):** Anonymous and ordinary signed-in users cannot read drafts, reviewer notes, or private objects via UI, API, cache, or DB; no secrets in repo/bundles/logs; public polling fails closed in production.
5. **Gate 5 — Operational, Cost, Privacy & Recovery Readiness (`#31`, `#32`, `#34`, `#35`, `#36`):** Health alerts, budget caps, 1,000-reader pilot performance/quota check, privacy/retention owner review, production environment separation, and a dated backup restore + rollback drill all completed.
6. **Gate 6 — Bounded Pilot Backfill & Owner Sign-Off (`#37`, `#38`):** Real Comal County pilot records backfilled, reconciled, human-reviewed by Ethan, verified on phone and desktop, and accompanied by truthful public coverage and methodology disclosures.

---

## 10. Open Decision Log (Unresolved Choices — Not Invented)

Items below remain explicitly open until resolved by the owner or verified by their assigned card:

| ID | Open Question | Current Proposed Default / Note | Target Card / Owner |
| --- | --- | --- | --- |
| **D-01** | Exact official Comal County URLs, Granicus authority chain, document formats, and crawl/rate limits | Verified live in [comal-commissioners-court.md](file:///Users/ethan/Documents/Legation/docs/sources/comal-commissioners-court.md): `comalcounty.gov/175` embeds `co-comal-tx.granicus.com/ViewPublisher.php?view_id=1`; AgendaCenter is unused; agendas redirect to `granicus_production_attachments.s3.amazonaws.com`; modern minutes are structured HTML (`MinutesViewer.php`) and legacy minutes redirect to PDF (`DocumentViewer.php`). **Governance note:** `co-comal-tx.granicus.com/robots.txt` has `User-agent: * Disallow: /` — confirm polite automated access with County Clerk before scheduled prod polling (`#13`/`#32`). | Verified (`#03`); Clerk clearance tracked in `#32` |
| **D-02** | Exact initial historical coverage window for v0.1 launch | Proposed: latest 6 completed meetings + published upcoming meetings (subject to live source availability) | `#03` & `#37` (Ethan) |
| **D-03** | Node.js package manager for the repository | Choose one (`pnpm` or `npm`) during tool setup | `#02` (Ethan) |
| **D-04** | Monthly budget caps and operator alert destination | Configure initial spending limits & private alert channel (no auto-messages to third parties) | `#02` & `#31` (Ethan) |
| **D-05** | Whether Private Sandbox Polls (`#30`) stay in the v0.1 build before public launch or follow immediately after read-only launch | Currently listed in v0.1 board scope (`#01`, `#29`, `#30`); confirm timing with owner | `#01` / `#29` (Ethan) |
| **D-06** | Minimum privacy threshold for post-close poll aggregate release | Proposed: 10 participants (owner to confirm) | `#29` (Ethan) |
| **D-07** | Exact deterministic Highlights criteria & thresholds | E.g., documented tax/fee/public-service change or approaching confirmed decision date (no LLM score) | `#14` & `#26` (Ethan + Antigravity) |
| **D-08** | Auth sign-in flow for optional reader accounts | Email magic link vs. email + password via Supabase Auth | `#28` (Ethan) |
| **D-09** | Production domain name, naming-conflict check, and privacy/terms review | Check naming conflicts before domain purchase; owner reviews draft legal/privacy copy | `#32` & `#35` (Ethan) |
| **D-10** | Execution agent transition (Codex → Antigravity) | Trello cards refer to "Codex" in prompts; per owner instruction on 2026-11-26, Antigravity executes all agent-assigned cards while Ethan handles owner/account/approval steps | Resolved (`#01`) |
| **D-11** | AI API provider switch (OpenAI API → Google Gemini API) | Original brief & Trello cards (`#02`, `#06`, `#15`, `#35`) specify OpenAI API; per owner decision on 2026-11-26 for student budget constraints, v0.1 uses **Google Gemini API** (starting on Free Tier for **public official records only**, behind a provider-agnostic `SummarizerClient` interface). Private user data must never be sent to Free Tier endpoints. | Resolved (`#01`) |
