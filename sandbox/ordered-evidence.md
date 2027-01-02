# Ordered evidence storage rehearsal · #10 and #11

Run `bash sandbox/check-postgres.sh --evidence` with Node 24, the existing repository dependencies, Poppler, Bash and a cached local PostgreSQL 17 Docker image. The [runner](check-postgres.sh) uses a fresh socket-only container, disables pulls and networking, runs the baseline and rollback tests, then exercises the original schema. The evidence and compatibility transactions roll back. No database address, archive credentials or document input is accepted.

## What the test proves

The [generator](../scripts/test-ordered-evidence.mts) creates two identical synthetic agenda PDFs and one HTML minutes document for two distinct source meetings. It executes the existing archive planner, extraction binding, agenda parser and structured reconciliation functions. Two printed item 1s survive under different section keys. One title crosses pages and its date is separately cited on page two. A standalone minutes section exercises HTML location without assigning an outcome.

The [SQL proof](../supabase/tests/ordered-evidence.sql) inserts the fixture versions and uses the existing spans, items and facts. Three test tables add the following contracts.

- `proof.source` pins both source meeting UUIDs and three document occurrences, along with content digest, extraction digest, engine, parser and layout. Part one anchors item identity. Identical bytes do not merge the source rows.
- `proof.bundle` groups a quote's references. The current title and fact foreign keys remain anchored to the first span. No reader may treat that single span as the whole multi-page citation.
- `proof.member` records the position, span UUID, raw range, HTML offset and item parser. The adapter checks half-open normalized and raw ranges, resolves page or section, enforces page order and reconstructs each quote. A different quote may cite the same page. Within this particular continuous quote, a repeated page, overlap, missing page or out-of-order range fails.

The transaction compares all five stored references in order against the generated TypeScript bindings. Errors late in the batch leave no items, members, new spans or facts. Revisions to any pinned document hide the group and reject stale writes. A competing root also hides the group. Original citations remain on the old UUID. Anonymous reads, authenticated deletes and service-role member updates fail. No security-definer path or public grants are added.

## Limits before integration

The existing schema lacks ordered title and fact memberships, split-part version pins and complete extraction provenance. This root-only proof models one group. Its pinned JSON is a test oracle from the same run, not independent archive verification or human review. The adapter enforces some invariants procedurally. Direct inserts by a privileged backend could bypass them. A real schema needs per-group version identity, fact occurrence keys for repeated fields, immutable extraction layout storage, deferred completeness checks and a single authorized transaction path under the archive locks. Verify a complete source inventory again before commit. Propagate invalidation to reviews, caches and reader projections. The temporary view alone cannot do that.

**Offset contract.** Preserve zero-based, half-open UTF-16 code units. Subtract the part start from document text offsets only. Raw offsets are already local to the part. TypeScript rejects malformed text and cuts inside graphemes before storage. The test-only PostgreSQL UTF8 helper counts supplementary scalars as two units and rejects surrogate splits. It does not validate grapheme boundaries independently. The HTML test round-trips emoji, both accent spellings, CJK and raw spacing without Unicode normalization. Before migration, pin the segmentation runtime and test Unicode whitespace parity and repeated section labels. Do not backfill multi-page memberships from one legacy span by guessing.

## Separate no-action compatibility check

The current SQL enum and v1 summary stage list both omit `no_action`. The [temporary example](../supabase/tests/no-action-compatibility.sql) distinguishes a recorded no-action statement from missing minutes. It rejects contradictory examples and an invented motion or vote count. The Boolean is a fixture input only. A future format must require explicit sourced evidence and an agreed policy for votes. Until a versioned contract is reviewed, keep the existing validator block. No decision inference or publication is enabled.

Next review the group and fact identifiers, offset convention and authorization model alongside the #09 source audit. Human benchmark review and the unresolved 1332 kind still gate #11 acceptance.
