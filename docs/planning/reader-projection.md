# Reader projection and offline components

Run `node_modules/.bin/vitest run src/reader` and `node scripts/check-reader.mts` with the existing test dependencies and Poppler. Set `LEGATION_BENCHMARK_CHROMIUM` to an installed Chromium executable if needed. The browser test loads the React bundle in memory, uses fragment navigation and blocks external requests. No application route imports these components. The harness loads global design primitives without the Tailwind compiler and adds reader.css.

## Boundary

[project](../../src/reader/projection.server.mts) is a synthetic read model. The separate release fixture stands in for a trusted, unique visibility record. A simulated review by itself cannot release anything. Each visible record requires matching current approval, draft hash, fresh complete source readback and successful validation. The response contains explicitly selected fields. Minutes references expose only the cited event payload and corresponding normalized range. Never turn the fixture clip numbers into live links.

Use one fresh scoped snapshot for direct ID, metadata, directory, meeting and Home reads. Do not send the full server snapshot to a browser in a production adapter. Apply validated filters and pagination on the server and return only the requested safe subset. A generic withdrawal notice requires an explicit withdrawn release matched to its former approval and requested ID. An unknown or private item gets no such notice. The revision digest describes the projected content. It cannot establish freshness. No-store is currently a proposed response policy. It does not purge old copies.

The test harness uses one end-to-end synthetic item plus layout-only permutations for pagination, missing decisions, additional meeting rows, corrections and long text. The trial Highlights criterion is provisional pending D-07. There is no issue intake, scheduling, popularity signal, poll or assertion of human acceptance.

## Before integration

1. Verify the public view, RLS and stable item and meeting identities in disposable PostgreSQL. Store durable public IDs across corrections and revised agendas. Establish the trusted source for meeting dates, part membership, presentation order, session type and minutes status. Never infer completeness from the visible record count.
2. Make withdrawal and source invalidation transactional with visibility changes. Purge detail, rendered HTML, metadata, search, feeds, meeting, Home and any edge copies. Use private no-store responses until invalidation and cache parity are verified. Never fall back to stale success on outage.
3. Verify authorized official document links and ordered citations. Add server-side route tests, keyboard and screen-reader checks with the real built styles and a separate privacy review for correction intake. Keep final Highlights criteria, human review and publication authorization separate.
