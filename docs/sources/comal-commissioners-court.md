# Comal County Commissioners Court — Approved Official Source Inventory

- **Document:** `docs/sources/comal-commissioners-court.md`
- **Trello Card:** `#03 · Discover and document approved Comal County sources`
- **Verified Live On:** 2026-11-26 (UTC `2026-11-26T07:30Z–07:34Z`)
- **Scope:** Comal County, Texas Commissioners Court only (v0.1)

---

## 1. County-to-Vendor Authority Chain (Verified Live)

Comal County publishes official Commissioners Court agendas, minutes, attachments, and meeting video via a **county-hosted CivicPlus entry page** that directly embeds and links to the county's official **Granicus portal**:

1. **County Entry Page (Primary Authority Anchor):**
   `https://www.comalcounty.gov/175/Agendas-Official-Minutes` (`HTTP/2 200`, CivicPlus)
   - States that the Commissioners Court convenes in regular session each Thursday at 8:30 AM and that the **Comal County Clerk** (Texas Local Government Code §81.003) posts agenda notices, records/indexes minutes, and keeps the official seal.
   - Directly embeds `<iframe title="Content hosted by Granicus.com" src="https://co-comal-tx.granicus.com/ViewPublisher.php?view_id=1">` and provides a direct fallback link (`https://co-comal-tx.granicus.com/ViewPublisher.php?view_id=1`).
   - Sends `Content-Security-Policy: frame-ancestors 'self' https://*.granicus.com https://*.civicplus.com;`, confirming the official trust relationship between `comalcounty.gov` and `*.granicus.com`.
   - Links a supporting county PDF: `https://www.comalcounty.gov/DocumentCenter/View/5142` (`301` → `/DocumentCenter/View/5142/2026-Court-Calendar-PDF?bidId=`, `application/pdf`).

2. **County CivicEngage Agenda Center (Checked — Not Used for Commissioners Court):**
   `https://www.comalcounty.gov/agendacenter` (`HTTP/2 200`, CivicEngage)
   - Live inspection confirmed **0 populated categories and 0 Commissioners Court agenda tables** (no `<option>` categories, no Granicus links, and `POST /AgendaCenter/UpdateCategoryList` returned only the shell page).
   - **Conclusion:** Do **not** build a CivicEngage AgendaCenter collector for v0.1; the authoritative Commissioners Court portal is the county-linked Granicus instance (`view_id=1`).

3. **Official Vendor-Hosted Records Portal (Primary Source for Ingestion):**
   `https://co-comal-tx.granicus.com/ViewPublisher.php?view_id=1` (`HTTP/1.1 200`, `text/html; charset=utf-8`, ~940 KB)
   - Hosts upcoming meetings, archived meetings (2019–2026), official RSS feeds (`ViewPublisherRSS.php`), agenda PDFs (`AgendaViewer.php` → S3), official County Clerk–attested minutes (`MinutesViewer.php`), item attachments (`MetaViewer.php`), and meeting videos (`MediaPlayer.php`).

---

## 2. Source Matrix

| Source / Endpoint | Official Provenance | Observed Format & Redirect Behavior | Identifier(s) | Recommended Retrieval Method | Known Gaps / Edge Cases |
| --- | --- | --- | --- | --- | --- |
| **County Entry Page**<br>`https://www.comalcounty.gov/175/Agendas-Official-Minutes` | County `.gov` root authority | `HTTP 200` HTML (~107 KB) | Static page ID `175` | Periodic authority verification only (confirm iframe/link still targets `co-comal-tx.granicus.com`, `view_id=1`) | `robots.txt` sets `Crawl-delay: 10`. |
| **Granicus Agendas RSS**<br>`https://co-comal-tx.granicus.com/ViewPublisherRSS.php?view_id=1&mode=agendas` | Linked in `<head>` of `ViewPublisher.php?view_id=1` | `HTTP 200` RSS 2.0 XML (`101` items; Dec 5, 2024 – Dec 3, 2026) | `<guid>` (UUID), `event_id` (upcoming) or `clip_id` (archived), `<pubDate>` | **Preferred incremental discovery** for recent/upcoming agendas (pending `robots.txt` / Clerk clearance — see §5) | Rolling window (~100 recent meetings); cannot backfill pre-Dec 2024 alone. |
| **Granicus Minutes RSS**<br>`https://co-comal-tx.granicus.com/ViewPublisherRSS.php?view_id=1&mode=minutes` | Linked in `<head>` of `ViewPublisher.php?view_id=1` | `HTTP 200` RSS 2.0 XML (`100` items; Oct 31, 2024 – Nov 17, 2026) | `<guid>` (UUID), `clip_id`, `<pubDate>` | **Preferred incremental discovery** for newly posted minutes (pending clearance — see §5) | Links omit `doc_id` (still returns `200 OK` HTML). Template `<description>` mistakenly says *"The agenda ... has been archived"* — ignore description wording and classify by endpoint (`MinutesViewer.php`). |
| **Granicus Full Archive HTML**<br>`https://co-comal-tx.granicus.com/ViewPublisher.php?view_id=1` | Embedded by `comalcounty.gov/175` | `HTTP 200` HTML (~940 KB); 1 upcoming table + 8 yearly tables (`id="archive-2026"` .. `archive-2019`) | `event_id` (upcoming), `clip_id` (archived), `doc_id` (minutes UUID) | **Bounded backfill & reconciliation** (also captures `doc_id` for minutes revision tracking and full meeting titles/durations) | **No pagination** (entire 2019–2026 index in one HTML page). Coverage begins **Apr 11, 2019** (`clip_id=20`). |
| **Agenda Documents**<br>`https://co-comal-tx.granicus.com/AgendaViewer.php?view_id=1&event_id={ID}`<br>`https://co-comal-tx.granicus.com/AgendaViewer.php?view_id=1&clip_id={ID}` | Linked from `ViewPublisher.php` & Agendas RSS | `HTTP 302 Found` → `https://granicus_production_attachments.s3.amazonaws.com/co-comal-tx/{hex}.pdf` (`HTTP 200`, `application/pdf`, digital selectable text verified via PDFKit) | `event_id` (pre-meeting) or `clip_id` (post-meeting) + S3 filename hash | Follow single validated redirect to allowlisted S3 host/prefix; store immutable bytes + SHA-256 | **Non-`.gov` host with underscores** (`granicus_production_attachments.s3.amazonaws.com`). Split meetings (e.g., Part 1 & Part 2) can redirect to the **exact same S3 PDF**. |
| **Official Minutes (Modern)**<br>`https://co-comal-tx.granicus.com/MinutesViewer.php?view_id=1&clip_id={ID}&doc_id={UUID}` | Linked from `ViewPublisher.php` & Minutes RSS | `HTTP 200` `text/html; charset=utf-8` (structured HTML with attendees, numbered items, motions, votes, County Clerk approval date & attestation, and `MetaViewer.php` links) | `clip_id`, `doc_id` (UUID) | Fetch HTML directly; store immutable raw HTML + SHA-256; extract sections & item blocks | **2–4 week approval lag** after regular meetings. Some executive sessions / split Part 2 rows have no minutes link. |
| **Official Minutes (Legacy / Pre-HTML)**<br>`https://co-comal-tx.granicus.com/MinutesViewer.php?view_id=1&clip_id={ID}&doc_id={UUID}` | Linked from older `ViewPublisher.php` rows (verified on `clip_id=20`, Apr 11, 2019) | `HTTP 302 Found` → `https://co-comal-tx.granicus.com/DocumentViewer.php?file=co-comal-tx_{UUID}.pdf&view=1` (`HTTP 200`, `application/pdf`) | `clip_id`, `doc_id` (UUID) | **Content-Type branching required:** handle both `text/html` and `302 → application/pdf` from `MinutesViewer.php` | Older PDF minutes may have different layout or scanned pages — detect text density and route low-text PDFs to review (`#10`). |
| **Item Attachments**<br>`https://co-comal-tx.granicus.com/MetaViewer.php?view_id=1&clip_id={ID}&meta_id={ID}` | Linked inside HTML minutes (`MinutesViewer.php`) | Verified live (`clip_id=1332&meta_id=91530`): `HTTP 200` `application/pdf` (2.27 MB). Link titles in `clip_id=1319` also reference `.png` and `.docx` source docs. | `clip_id`, `meta_id` | Store attachment URL + metadata during `#08`; selective bounded download with strict MIME/size caps in `#09` | A single regular meeting can have **60+ attachments** (e.g., `clip_id=1319`). Enforce byte-size limits and never blindly fetch all attachments during discovery. |
| **Meeting Video**<br>`https://co-comal-tx.granicus.com/MediaPlayer.php?view_id=1&clip_id={ID}` | Linked from `ViewPublisher.php` | HTML video player page | `clip_id` | **Reference URL only** in v0.1 (do not download video media) | Out of scope for text extraction; kept as an optional official verification link. |

---

## 3. Verified Coverage Dates, Counts & Known Gaps

From live inspection of `ViewPublisher.php?view_id=1` on **2026-11-26**:

- **Observed Coverage Range:** **April 11, 2019** (`clip_id=20`) through **December 3, 2026** (upcoming `event_id=740`).
- **Pre-April 2019 Gap:** No Commissioners Court records prior to April 11, 2019 appear on Granicus `view_id=1`. Earlier official records require contacting the Comal County Clerk (`830-221-1235`).
- **Meeting Row Counts by Table:**
  - Upcoming Events: **1** (`Dec 3, 2026`, `event_id=740`)
  - `archive-2026`: **46** archived meetings (`Jan 8, 2026` – `Nov 24, 2026`)
  - `archive-2025`: **50** (`Jan 9, 2025` – `Dec 30, 2025`)
  - `archive-2024`: **54** (`Jan 4, 2024` – `Dec 31, 2024`)
  - `archive-2023`: **57** (`Jan 5, 2023` – `Dec 28, 2023`)
  - `archive-2022`: **52** (`Jan 13, 2022` – `Dec 29, 2022`)
  - `archive-2021`: **53** (`Jan 7, 2021` – `Dec 30, 2021`)
  - `archive-2020`: **54** (`Jan 2, 2020` – `Dec 29, 2020`)
  - `archive-2019`: **39** (`Apr 11, 2019` – `Dec 26, 2019`)
  - **Total across `view_id=1`:** **406** meeting rows (**1** upcoming + **405** archived; each table also contains 1 empty header/spacer row that parsers must skip).
- **Document Completeness & Observed Gaps (across 405 archived rows):**
  - **403** archived rows have an `AgendaViewer.php` link (`2` exceptions: `Jul 27, 2023 Executive Session` and `Aug 31, 2021 CCT Audio Recording Aug 26, 2021`).
  - **393** archived rows have a `MinutesViewer.php` link (`12` exceptions):
    - **4 recent regular meetings pending Clerk approval/posting:** Nov 5, Nov 12, Nov 19, and Nov 24, 2026 (normal **~2–4 week approval lag**; e.g., Oct 22, 2026 minutes were approved by the County Clerk on Nov 9, 2026 — **18 days later**).
    - **6 standalone Executive Session rows** (2023–2024): closed sessions under Texas Open Meetings Act Ch. 551 with no public minutes link.
    - **1 split-session row** (`Apr 4, 2024 Commissioners Court Part 2`): no separate minutes link on Part 2.
    - **1 audio-only row** (`Aug 31, 2021 CCT Audio Recording Aug 26, 2021`).

---

## 4. Identifiers, Lifecycle Transitions, Revisions & Edge Cases

1. **Upcoming → Archived ID Transition (`event_id` → `clip_id`):**
   - Before a meeting happens, Granicus lists it under `Upcoming Events` with `AgendaViewer.php?view_id=1&event_id=740`.
   - After the meeting occurs, Granicus moves it to `archive-YYYY` with a **new integer `clip_id`** (e.g., `clip_id=1338`). The `event_id` no longer appears in the archive table row.
   - **Connector implication:** Reconciliation must match an upcoming `event_id` record to its archived `clip_id` record conservatively using `(meeting_date, meeting_title_normalized, agenda_pdf_sha256 / s3_key)` — and route ambiguous matches to human review rather than blindly merging.
2. **Split Meetings & Same-Day Multiple Sessions (Date Is NOT Unique):**
   - Verified live examples:
     - **Oct 15, 2026:** `Commissioners Court Part 1` (`clip_id=1314`, 08:26 AM) and `Commissioners Court Part 2` (`clip_id=1315`, 10:02 AM). Both `AgendaViewer.php` links redirect to the **same S3 PDF** (`549238bb43c75a7f3a0a4233daebdad30.pdf`), while each has its **own distinct Minutes `doc_id`** (`cc84a9d2-d237-11f1-89ef-005056a84798` vs. `d8fbd611-d47a-11f1-89ef-005056a84798`).
     - **Nov 16, 2023:** Regular session at 08:29 AM (`clip_id=777`) and Special session at 09:30 AM (`clip_id=778`, link label `Minutes Special Meeting`) on the **same calendar date**.
     - **Special & Workshop Meetings:** Observed regularly (`Commissioners Court Special Meeting`, `Commissioners Court Workshop Meeting`, `Commissioners Court Part 1 Items 1-7`, `Part 2 Item 24 Action`).
   - **Connector implication:** Key meetings by stable external ID (`granicus:view=1:clip={clip_id}` or `granicus:view=1:event={event_id}`), **never** by date alone. Deduplicate raw files by SHA-256 while preserving separate meeting-to-document links for Part 1 and Part 2.
3. **Document Revisions:**
   - Agenda updates before a meeting can change the `Location` S3 filename hash returned by `AgendaViewer.php?view_id=1&event_id={ID}` (or change bytes at the resolved URL).
   - Minutes revisions can produce a new `doc_id` UUID or modified HTML bytes at `MinutesViewer.php`.
   - **Connector implication:** Record both the canonical Granicus URL, the resolved S3 redirect URL (if any), `doc_id` (when present), HTTP `ETag`/`Last-Modified` when available, and the content `SHA-256` hash. Any byte change appends a new immutable `document_version` and invalidates affected draft/published approvals (`#09`, `#16`).
4. **Agenda vs. Minutes Structure (Verified on Real Samples):**
   - **Agenda PDFs** (`agenda_740`, `agenda_1319`, `agenda_1332`) are digital PDF 1.7 with clean extractable text (`1,969` to `10,264` chars), structured under clear headings (`CALL TO ORDER`, `8:30 AM ACTION AGENDA`, `WORKSHOP AGENDA`, `9:00 AM SPECIAL AGENDA`) with numbered items (`1.`, `2.`, ...) and optional attachment filenames printed below items.
   - **Modern Minutes HTML** (`minutes_1319`, `minutes_1332`) includes:
     - Formal header (`TERM MINUTES OF THE COMAL COUNTY Commissioners Court MEETING <Date>`)
     - `MEMBERS PRESENT WERE:` (County Judge, Precinct 1–4 Commissioners, County Clerk)
     - Numbered items (`1)`, `2)`, ...) with `Department:`, speaker attributions, exact motion maker/seconder/motion text, vote result (e.g., `All voting "AYE," the motion carried.`), and inline `<a href="...MetaViewer.php...">` attachment links.
     - Footer with recess time, **County Clerk review/approval date** (e.g., `The Minutes were reviewed and approved by Bobbie Koepp, County Clerk on November 9, 2026.`), and formal Clerk attestation (`I Bobbie Koepp, attest that the foregoing is a true and accurate accounting...`).
   - Note: `MinutesViewer.php` HTML begins with a Google Analytics `<script>` tag before `<!DOCTYPE html>` — HTML sanitizers/parsers in `#10` must strip all `<script>`/`<style>` tags before text extraction and never render raw upstream HTML unsanitized.

---

## 5. Access Terms, `robots.txt` Guidance & Flagged Access/Governance Blocker

### 5.1 Observed `robots.txt` & Terms (Verified Live 2026-11-26)

1. **`https://www.comalcounty.gov/robots.txt` (`HTTP 200`):**
   - `User-agent: *` sets **`Crawl-delay: 10`** (10 seconds between requests).
   - Disallows `/admin`, `/search.aspx`, `/RSS.aspx`, `/rss.aspx`, `/common/modules/icalendar/`, `/publiclogin.aspx`, etc.
   - **Allows** `/175/Agendas-Official-Minutes`, `/agendacenter`, and `/DocumentCenter/` for generic user agents.
   - Contains a dedicated block restricting named AI search/training crawlers (`GPTBot`, `ClaudeBot`, `OAI-SearchBot`, `PerplexityBot`, `CCBot`, etc.) from expensive dynamic endpoints (`/calendar.aspx`, `/rssfeed.aspx`, `/civicalerts.aspx`, `/bids.aspx`, `/faq.aspx`).
   - `https://www.comalcounty.gov/site/privacy` covers website visitor privacy/cookies only and contains no separate terms-of-use restricting republication of Texas public government records.

2. **`https://co-comal-tx.granicus.com/robots.txt` (`HTTP 200`, 241 bytes):**
   ```text
   User-agent: Googlebot
   Disallow: /JSON.php
   Crawl-delay: 10
   User-agent: Slurp
   Disallow: /JSON.php
   Crawl-delay: 10
   User-agent: msnbot
   Disallow: /JSON.php
   Crawl-delay: 10
   User-agent: search-one-scgov
   Disallow: /JSON.php
   User-agent: *
   Disallow: /
   ```

### 5.2 FLAGGED GOVERNANCE / ACCESS BLOCKER (Action Required Before Automated Production Crawling)

- **Finding:** Although `co-comal-tx.granicus.com` serves public `HTTP 200` responses without authentication, CAPTCHA, or WAF blocks, its vendor-default `robots.txt` specifies **`User-agent: *` → `Disallow: /`**.
- **Legation Policy:** We must **not** spoof a search-engine `User-Agent` or silently ignore `robots.txt`.
- **Owner Action (for `#32` / before enabling scheduled production polling in `#13`):**
  1. Contact the **Comal County Clerk's Office (`830-221-1235`)** (or county IT/webmaster) to confirm polite, low-frequency automated access to public Commissioners Court RSS feeds (`ViewPublisherRSS.php`) and public agendas/minutes for an independent civic-information site, OR ask whether the county provides an authorized public feed/API.
  2. Respect `Crawl-delay >= 10s`, identify Legation transparently in `User-Agent` (with a contact URL/email once live), never hit `/JSON.php`, use conditional requests (`If-None-Match` / `If-Modified-Since`) where supported, and keep polling conservative (e.g., every 6 hours for RSS discovery + bounded daily recheck for meetings awaiting minutes — well under a handful of requests per day).
  3. During local development and `#07` fixture capture, keep fetches strictly bounded to the small pilot set.

---

## 6. Verified Sample URLs (Including Agenda + Matching Official Minutes Pairs)

All URLs below were verified live (`HTTP 200` or `302 → 200`) on **2026-11-26**:

### Pair A — Recent Regular Meeting (Rich Real-World Benchmark Candidate)
- **Meeting:** Comal County Commissioners Court — Regular Meeting, **October 22, 2026** (`clip_id=1319`, duration `00h 45m`)
- **Agenda URL:** `https://co-comal-tx.granicus.com/AgendaViewer.php?view_id=1&clip_id=1319`
  - Redirects (`302`) → `https://granicus_production_attachments.s3.amazonaws.com/co-comal-tx/748ffcbaeddbb5edd41ed60d08f4724c0.pdf` (5 pages, 237,890 bytes, 10,264 selectable text chars)
- **Official Minutes URL:** `https://co-comal-tx.granicus.com/MinutesViewer.php?view_id=1&clip_id=1319&doc_id=118a5534-d2f1-11f1-89ef-005056a84798`
  - Returns `200 OK` HTML (107,923 bytes, 24,857 text chars; reviewed & approved by County Clerk Bobbie Koepp on Nov 9, 2026; 60 `MetaViewer.php` attachment links)
- **Sample Attachment URL:** `https://co-comal-tx.granicus.com/MetaViewer.php?view_id=1&clip_id=1319&meta_id=90577` (*Approved Claims 10.22.26*)
- **Video URL (reference only):** `https://co-comal-tx.granicus.com/MediaPlayer.php?view_id=1&clip_id=1319`

### Pair B — Recent Special Meeting (Minimal 1-Item End-to-End Trace Candidate)
- **Meeting:** Commissioners Court Special Meeting — **November 17, 2026** (`clip_id=1332`, duration `00h 10m`)
- **Agenda URL:** `https://co-comal-tx.granicus.com/AgendaViewer.php?view_id=1&clip_id=1332`
  - Redirects (`302`) → `https://granicus_production_attachments.s3.amazonaws.com/co-comal-tx/0e3071cf986a54ece3d0b691b76cf5d70.pdf` (1 page, 177,374 bytes, 1,969 selectable text chars; Item 1: *Canvass results of the November 3, 2026 General Election.*)
- **Official Minutes URL:** `https://co-comal-tx.granicus.com/MinutesViewer.php?view_id=1&clip_id=1332&doc_id=717f9dcb-e2ab-11f1-9c50-005056a84798`
  - Returns `200 OK` HTML (18,809 bytes; also resolves via `MinutesViewer.php?view_id=1&clip_id=1332` without `doc_id`; includes exact turnout counts, motion by Commissioner Kevin Webb, second by Commissioner Doug Leecock, unanimous `"AYE"`, County Clerk attestation)
- **Sample Attachment URL:** `https://co-comal-tx.granicus.com/MetaViewer.php?view_id=1&clip_id=1332&meta_id=91530` (`200 OK`, `application/pdf`, 2,275,033 bytes)

### Additional Edge-Case Samples Verified Live
- **Upcoming Meeting (`event_id`):** Dec 3, 2026 Regular Meeting — `https://co-comal-tx.granicus.com/AgendaViewer.php?view_id=1&event_id=740` (`302` → `.../d7f2275ebe87e83f91763abb7e6060de0.pdf`, 3 pages, 6,328 selectable text chars)
- **Split Meeting (Shared Agenda PDF, Distinct Minutes):** Oct 15, 2026 Part 1 (`clip_id=1314`, `doc_id=cc84a9d2-d237-11f1-89ef-005056a84798`) & Part 2 (`clip_id=1315`, `doc_id=d8fbd611-d47a-11f1-89ef-005056a84798`) — both agendas resolve to `.../549238bb43c75a7f3a0a4233daebdad30.pdf`
- **Legacy PDF Minutes (`DocumentViewer.php`):** Apr 11, 2019 (`clip_id=20`, `doc_id=93a37215-60c1-49f3-b4f7-fcfe746ae896`) — `302` → `https://co-comal-tx.granicus.com/DocumentViewer.php?file=co-comal-tx_93a37215-60c1-49f3-b4f7-fcfe746ae896.pdf&view=1` (`200 OK`, `application/pdf`, 553,555 bytes)
- **Pending Minutes (Lag Example):** Nov 5, Nov 12, Nov 19, Nov 24, 2026 (`clip_id=1326, 1329, 1335, 1338`) — Agenda + Video posted, Minutes absent as of 2026-11-26.

---

## 7. Smallest Reliable Connector Proposal (For Card `#08`, Not Built Yet)

Implement one source-specific adapter (`comal-granicus-v1`) behind Legation's shared `SourceAdapter` interface:

1. **Strict Host & Path Allowlist (SSRF Guard):**
   - `www.comalcounty.gov` (paths `/175/Agendas-Official-Minutes`, `/DocumentCenter/View/*`)
   - `co-comal-tx.granicus.com` (paths `/ViewPublisher.php`, `/ViewPublisherRSS.php`, `/AgendaViewer.php`, `/MinutesViewer.php`, `/DocumentViewer.php`, `/MetaViewer.php`, `/MediaPlayer.php` — explicitly deny `/JSON.php`)
   - `granicus_production_attachments.s3.amazonaws.com` (path prefix `/co-comal-tx/` only; validate every redirect hop; block private/link-local IPs).
2. **Discovery Strategy (Two Modes):**
   - **Incremental mode (scheduled every 6h after `#32`/Clerk clearance):** Fetch `ViewPublisherRSS.php?view_id=1&mode=agendas` and `mode=minutes` (2 tiny XML requests) to detect newly posted upcoming agendas, archived clips, and newly posted minutes; fall back to `ViewPublisher.php?view_id=1` once daily (or when `doc_id` is needed) to capture `doc_id`, duration, and upcoming-to-archived reconciliation.
   - **Bounded backfill mode:** Fetch `ViewPublisher.php?view_id=1` once and parse only the requested date window / latest $N$ meetings (e.g., latest 6 completed meetings + upcoming meetings per `#37`).
3. **Immutable Document Retrieval (`#09`):**
   - Follow validated redirects (`AgendaViewer.php` → S3 PDF; `MinutesViewer.php` → HTML or `DocumentViewer.php` PDF).
   - Branch strictly on verified `Content-Type` (`application/pdf` vs. `text/html`), enforce max byte limits (e.g., 25 MB), compute `SHA-256`, and store immutable versions.
   - Never fetch `MetaViewer.php` attachments during discovery; record their metadata/URLs and only fetch explicitly selected attachments within size/rate budgets.
4. **Politeness & Observability:**
   - Single-concurrency fetcher with `>= 10s` spacing per host, explicit timeouts, bounded exponential backoff on `5xx`/`429`, and transparent `User-Agent`.
   - Never fabricate outcomes when minutes are absent; surface `minutes_status = pending` clearly for recent meetings within the typical 2–4 week approval window.
