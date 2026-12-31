# Legation private browser rehearsal

This is a local demonstration using invented data. It does not read county documents, contact a provider, publish anything or change the app. It uses the sandbox Ledger, validator, draft scripts and motion examples. Treat all outcomes, reviewer actions and source references as synthetic.

## Launch

From the repository root, with the sandbox's Python 3.12 and jsonschema 4.26.0 available, run

```sh
python3 -B sandbox/browser/serve.py
```

Choose a temporary phrase of at least 12 characters at the hidden prompt. Never reuse a password. Open the printed 127.0.0.1 address **on the same computer**. Keep the terminal running. Stop with Ctrl+C to discard all state. Do not expose the port, forward it, or use a shared or untrusted machine. This single-session mock is plain HTTP on loopback with in-memory state and a throwaway cookie. It does not implement hosted authentication. After eight failed attempts restart the process.

## Walkthrough

1. Browse the four preset examples. Use All proposals to filter by date, type and stage. Follow a source number or return through the meeting date. Highlights use an experimental deferral and withdrawal rule. Methodology lists only visible examples. Practice flags accept only preset categories.
2. Open Reviewer. Sign in with the temporary phrase. Compare the deliberately wrong $999 ceiling with the invented minutes. Acceptance is blocked. Request a rewrite, check the $300 maximum, then accept the simulation. No human benchmark label is created.
3. Open `/proposals/repair` in a second tab. Simulate missing minutes in Reviewer. The record disappears from the directory and meeting list. The stable detail address returns a generic withdrawal notice. Each response prevents caching. Same-profile tabs use a local browser channel to refresh. Reload separate profiles manually. This cannot recall a screenshot, copied response or previously read information.
4. Prepare a correction. The previous approved ceiling is unavailable. Review the gap and accept the corrected simulation to see the notice and unknown decision. Try manual withdrawal, a fresh correction and rejection. Restart to repeat the complete scenario.
5. Exercise `/proposals?state=empty`, `?state=error` and `?state=stale`. The stale fixture demonstrates delayed coverage and never revives withdrawn records. `/records` returns the allowlisted synthetic JSON for the current page. No editorial history, identities, notes or issue reports are included.

## Offline checks

Use the repository's already installed Playwright and Node 24 for the browser test. If Playwright has no installed Chromium, set `LEGATION_BENCHMARK_CHROMIUM` to an existing trusted executable. The test creates its own temporary session. In the development scratch workspace the executable was `/tmp/chromium`.

```sh
node sandbox/browser/check.mjs
python3 -B sandbox/browser/measure.py
python3 -B sandbox/browser/restore.py
```

- **Browser** checks at 320, 390 and 1280 pixels include keyboard skip, source focus, enlarged home text, rejected access, stale forms, missing minutes, reader field lists, search, generic metadata, normal-cache Back navigation, withdrawal and cross-tab sign-out. Safari, screen readers and hosted controls remain unverified.
- **Measurement** uses five warmups and 1,000 loopback GETs, four in flight, across home, directory, detail, meetings and JSON. One scratch run took 3.54 seconds with 13.07 ms median, 22.63 ms p95, 89.71 ms maximum and 5,505,800 body bytes. This is a tiny invented dataset with no browser painting, TLS, remote database, service quotas or real user concurrency.
- **Recovery** replays a fixed in-memory action journal into a separate instance. A latest-state digest retained outside the journal rejects a stale accepted-only snapshot, truncation, action substitution and an incompatible format. Old sessions fail and a regenerated item stays pending. No hosted backup, database, production rollback or arbitrary restore file is involved.

These tests are separate from the nine non-server command-line exercises one directory above. The browser server and drills use loopback only. No downstream Trello acceptance is implied.
