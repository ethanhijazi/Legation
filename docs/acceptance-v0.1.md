# Legation v0.1 — Acceptance Checklist & Release Gates

- **Version:** 0.1.0 (paired with `docs/product-v0.1.md`)
- **Status:** Active release checklist (Gate 0 approved by Ethan on 2026-11-26)
- **Rule:** Every applicable gate must be verified with concrete evidence before v0.1 public launch. Any unresolved critical accuracy, privacy, or security failure blocks release.

---

## Gate 0: Release Contract Sign-Off (Card `#01`)

- [x] `docs/product-v0.1.md` and `docs/acceptance-v0.1.md` clearly distinguish v0.1 scope from deferred ideas (`L1`–`L3`).
- [x] Covered body is restricted to **Comal County, Texas Commissioners Court** only.
- [x] Every required Proposal Detail page field is specified (original title/wording, short explanation, proposed vs. adopted change, evidenced-only affected scope, stage, dates, claim-level citations, explicit unknowns, retrieval time, summary revision).
- [x] Epistemic disclosures are explicit: AI does not guarantee neutrality/truth; polls are voluntary, nonrepresentative opinion samples; Legation is independent and covers a documented window only.
- [x] Unresolved choices are tracked in the Open Decision Log rather than fabricated.
- [x] **Owner sign-off:** Ethan explicitly agrees to the v0.1 release boundary (approved 2026-11-26, including Google Gemini API switch in `D-11`).

---

## Gate 1: Accounts, Source Verification & Foundation (Cards `#02`–`#06`)

- [ ] **Owner setup (`#02`):** Private GitHub repo, Node.js LTS + single package manager, Vercel, Supabase, Trigger.dev, and Google Gemini API (Google AI Studio) accounts exist with MFA, separate dev/prod resources, spending caps/alerts, and a secret-free credential inventory.
- [ ] **Verified source inventory (`#03`):** Live Comal County *Agendas & Official Minutes* page, Agenda Center, and linked portal/Granicus authority chain are verified; formats, IDs, pagination, crawl guidance, coverage dates, and known gaps are documented in `docs/sources/comal-commissioners-court.md`; at least one real agenda and matching official minutes are located.
- [ ] **Clean repo scaffold (`#04`):** Clean clone installs, builds, and passes typecheck/CI locally; `AGENTS.md`, `.env.example`, and non-production fixture banner exist.
- [ ] **Schema & least-privilege RLS (`#05`):** Clean migrations rebuild the database; ingestion state, review/publication state, and government decision state are separate; anonymous/ordinary clients cannot read drafts or forge writes.
- [ ] **Dev smoke checks (`#06`):** Development Supabase, Trigger.dev no-op task, and server-only Google Gemini API connectivity pass with zero secrets in repo, history, browser bundle, or logs.

---

## Gate 2: County Data Pipeline & Single-Item End-to-End Trace (Cards `#07`–`#13`)

- [ ] **Human-checked historical benchmark (`#07`):** At least 6 diverse past meetings / 30 agenda items preserved with immutable provenance, split into dev and untouched holdout sets, with labels checked by Ethan.
- [ ] **Discovery & immutable storage (`#08`, `#09`):** Bounded runs discover expected meetings without duplicates; SSRF/redirect/MIME/size checks enforced; unchanged reruns are idempotent; changed bytes at the same URL append a traceable new version; failed downloads never mark complete.
- [ ] **Extraction & structured parsing (`#10`, `#11`):** HTML/PDF text extracts with resolvable document/page/section/offset references; scanned/corrupted inputs route to review instead of guessing; item numbering, verbatim titles, item types, consent groups, and nullable unknowns match benchmark expectations.
- [ ] **First Technical Milestone — Agenda-to-Outcome Trace (`#12`):** At least **one real Comal County Commissioners Court item** is traced from official agenda listing to official minutes/decision record with citations; proposed wording and adopted motion remain separate; individual votes are never inferred from attendance; missing/ambiguous outcomes remain unresolved.
- [ ] **Scheduled orchestration (`#13`):** Trigger.dev staged jobs handle retries, concurrency locks, duplicate triggers, and partial failures safely; failed runs never present as fresh data.

---

## Gate 3: Neutrality, AI Grounding, Validation & Human Review (Cards `#14`–`#20`)

- [ ] **Editorial & publication policy (`#14`):** Versioned neutrality/evidence policy exists with paired acceptable/unacceptable examples and a reviewer rubric.
- [ ] **Pre-generated cited drafts (`#15`):** Google Gemini API summaries (via provider-agnostic `SummarizerClient`) run only server/worker-side (never on page load), use only public official records on Free Tier, persist prompt/model/schema versions, cache unchanged inputs, ignore embedded prompt-injection text, and bind every substantive claim to supplied evidence spans.
- [ ] **Deterministic publication blocking (`#16`):** Seeded wrong amount, wrong date, wrong status, hallucinated/missing citation, and changed-source cases are blocked from silent publication; hard blockers cannot be overridden by reviewer approval alone.
- [ ] **Admin auth & review dashboard (`#17`, `#18`):** Anonymous and ordinary signed-in users are denied draft reads and review actions at UI, API, storage, and DB layers; authorized reviewer can `Publish`, `Reject`, and `Request new summary` with reason tags and version-locked audit history.
- [ ] **Corrections & reprocessing (`#19`):** Published items can be retracted/corrected with visible public correction notices, regenerated into new reviewable drafts, and republished without erasing prior history or breaking URLs.
- [ ] **Pilot accuracy gate (`#20`):** Reproducible evaluation on held-out human-checked benchmark achieves:
  - [ ] **100% resolvable citations** to exact source document versions and spans.
  - [ ] **0 observed critical errors** in monetary amounts, dates, or official outcomes.
  - [ ] Sample sizes, denominators, exclusions, failures, and limitations explicitly reported.
  - [ ] **Auto-publication remains OFF by default** (kill switch tested).

---

## Gate 4: Public Website, Accounts & Poll Safeguards (Cards `#21`–`#30`)

- [ ] **Visual system & safe public queries (`#21`, `#22`):** Mobile-first neutral UI with loading/empty/stale/error states; anonymous API/DB queries return only approved publications; retractions/corrections invalidate public caches and search.
- [ ] **All Proposals & Meeting Archive (`#23`, `#25`):** All published covered items—including routine and non-actionable items—are searchable/filterable on mobile; meetings link official documents and preserve agenda order without leaking drafts.
- [ ] **Proposal Detail (`#24`):** Every required field from `docs/product-v0.1.md` §6.1 renders accurately; explanation and evidence precede any poll section; readers can verify every substantive claim back to official evidence.
- [ ] **Home & deterministic Highlights (`#26`):** Highlights follow published evidence-backed rules only (no LLM score, no poll/engagement ranking), each displays a visible *"why highlighted"* reason, and Trending remains disabled.
- [ ] **Methodology & private corrections (`#27`):** Public page accurately reflects live source inventory, coverage dates, last successful update, AI/human roles, neutrality/poll disclosures, and private error-report intake (no public comments).
- [ ] **Optional reader accounts (`#28`):** Anonymous reading works without sign-in; signed-in users can save/remove only their own bookmarks and delete their account; email verification never grants poll eligibility.
- [ ] **Polling safeguards (`#29`, `#30`):**
  - [ ] Verification research memo (`#29`) documents verified capabilities, terms/cost unknowns, and blockers without assuming approval.
  - [ ] If sandbox polls (`#30`) are built in v0.1: synthetic fixtures only, visible non-production banner, hidden pre-close counts/results across all APIs/UI/caches/exports, post-close privacy threshold enforced, rewording invalidation tested.
  - [ ] **Production check:** Public poll submission endpoints fail closed (`OFF`) in production.

---

## Gate 5: Security, Performance, Privacy, Production & Recovery (Cards `#31`–`#36`)

- [ ] **Health, alerts & cost controls (`#31`):** Simulated source outage and AI budget threshold trigger visible admin alerts; pause/recovery works without data loss; logs are redacted.
- [ ] **Privacy, retention & source-use review (`#32`):** Data inventory matches implemented fields/retention/deletion; owner reviews public privacy/terms copy and unresolved source/legal conditions; no ID scans or real voter files collected.
- [ ] **Functional, accessibility & security audit (`#33`):** End-to-end tests, role/draft-isolation checks, secret scan, hostile-input tests, and mobile/keyboard/contrast/screen-reader checks pass with zero open critical issues.
- [ ] **Pilot performance & quota check (`#34`):** Measured results for 1,000-total-user pilot model (distinguishing total users, concurrent bursts, and single-county connector load) confirm no AI calls on page load and acceptable bounded pilot costs.
- [ ] **Production environment (`#35`):** Separate production Supabase/Trigger.dev/Vercel/Google Gemini API configs, HTTPS/domain, auth email/redirects, fixture mode OFF, public polling OFF, human review ON, auto-publish OFF.
- [ ] **Backup, restore & rollback drill (`#36`):** Dated non-destructive restore drill into an isolated environment verifies raw files, hashes, citations, and review history; rollback/incident runbook documented.

---

## Gate 6: Pilot Backfill, Owner Acceptance & Launch (Cards `#37`–`#38`)

- [ ] **Bounded pilot backfill (`#37`):** Real Comal County Commissioners Court records ingested and reconciled (discovered vs. ingested vs. published counts reported with explicit exclusions).
- [ ] **Owner walkthrough (`#37`):** Ethan personally reviews published items, verifies at least one complete agenda-to-outcome trail, tests mobile + desktop flows (browse, verify citation, check status, report correction, admin correction, optional bookmark), and confirms zero synthetic records exist in production.
- [ ] **Monitored launch (`#38`):** Public URL verified, alerts active, admin/draft privacy verified, first two scheduled ingestion/review cycles and one subsequent meeting update monitored, and a v0.1 release note documents actual coverage and remaining limitations.
