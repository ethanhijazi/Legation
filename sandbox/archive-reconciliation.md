# #09 archive reconciliation rehearsal

**Status · offline design only.** No Postgres importer was found in the current application or scripts. The local archive writer already handles downloads, attempts and private object verification. Do not duplicate it. The Python exercise models only the missing step from a complete manifest inventory to document version rows. It never writes items, opens the private archive or executes repository migrations.

## Owner check now

From the repository root on `dev/legation-clickable`, use Python 3.12 with its standard SQLite module. No account, environment file, package install, server or database address is needed.

```sh
python3 -B sandbox/reconcile.py
python3 -B -m unittest discover -s sandbox -p test_reconcile.py -v
```

The first command prints a synthetic JSON report. Both modes operate solely on an in-memory SQLite database that disappears when the process exits. The CLI takes no arguments. The second command runs 12 checks, including a read-only comparison against key constraints in [the records migration](../supabase/migrations/20261230000100_records.sql).

| Step                   | Additions | Unchanged | Revision holds |
| ---------------------- | --------: | --------: | -------------: |
| Dry run, rolled back   |         2 |         0 |              0 |
| First commit to memory |         2 |         0 |              0 |
| Replay                 |         0 |         2 |              0 |
| Changed agenda         |         1 |         2 |              1 |

A hold counts a stream with revisions. It is a warning for item identity review, not a failed version insert. The fault test aborts the minutes insert only after a new agenda version exists in the same transaction. The old agenda remains intact. Retry inserts two pending rows and a second replay inserts none.

## Mapping to the real contracts

| Existing source                                           | Intended mapping and guard                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Archive writer and reader](../src/documents/archive.mts) | Walk `versions/<sha256(meeting + "/" + kind)>/first.json`, then each predecessor UUID plus `.json`. Check each manifest against the expected meeting, kind, predecessor and a complete inventory. Trace by links, never timestamp order.                                                                                                                                                                                                                         |
| Discovery identity                                        | Resolve exactly one existing meeting by `(source_id, external_id)`. The source ID follows the local seed convention `granicus-view-1`. Meeting external ID is the full discovery key. Never invent a date or merge meetings by title, agenda hash or item number.                                                                                                                                                                                                |
| Manifest identity                                         | Preserve `id` as the version UUID. Proposed document `external_id` is the stable string `meeting + "/" + kind`, distinct from the version ID. Confirm this convention against existing rows before any real import. Stop on an unmapped stream.                                                                                                                                                                                                                  |
| Content integrity                                         | Verify the blob at `sha256/<digest>` for every version, including replays. Check size, digest and type. SQL generates `object_path`. Read the inserted row back and compare every mapped field. Shared bytes can belong to different meetings and kinds.                                                                                                                                                                                                         |
| Provenance                                                | Map `sourceUrl`, `resolvedUrl`, `contentType`, `sha256`, `byteSize`, `retrievedAt` and `supersedesId` to the corresponding snake-case columns. Preserve the exact redirect in the immutable manifest. The table has no redirect column. The double uses only fixed fixture.invalid URLs and invented byte strings. A real adapter must reuse [source, redirect and content checks](../src/documents/download.mts), including the validated final S3 translation. |
| Failure and revision                                      | A removed, failed or unreachable attempt is not a new version. Keep attempt state separate from stored evidence. If a blob goes missing, keep prior database history, fail the check and block downstream use. Reconcile only complete streams.                                                                                                                                                                                                                  |

## Decisions before a real adapter

1. **Recurring hash.** An unchanged consecutive fetch reuses the existing manifest. But A → B → A appends a third UUID in the archive while SQL uniqueness on `(meeting_id, external_id, sha256)` rejects it. The rehearsal returns `historical-hash-reuse` and leaves previous rows unchanged. Preserve the third occurrence in storage. Before enabling that case, review a separate schema change representing occurrences independently from content. Never redirect a predecessor to the first A, forge a new stream ID or discard an event.
2. **Lineage and concurrency.** A unique nullable predecessor still permits multiple roots. For a future adapter, lock affected meetings in stable order, verify one root per stream, and compare the entire existing chain within a transaction. Review a partial unique root index after auditing existing roots. On a conflict, roll back and reconcile afresh. Never use blanket conflict-ignore. SQLite's single-writer test does not establish Postgres locking behavior.
3. **Inventory completeness.** The double has a complete dictionary of objects. A terminal missing successor alone cannot distinguish the end of history from an omitted suffix. Require a bounded authoritative inventory or separately trusted head, verify it before and after staging and retry on change. Never promote a partial list or turn listing errors into empty results. The four-stream and 32-version limits are rehearsal bounds only.
4. **Split meetings.** Keep distinct source meeting rows and private versions even when content is identical. The owner-approved split mapping belongs in later canonical item reconciliation. Do not collapse source meeting IDs in #09.

## Recurring content proof · proposed contract only

Run the existing 12 contract checks and four experimental checks from the repository root.

```sh
python3 -B -m unittest discover -s sandbox -p 'test_reconcile*.py' -v
```

Only [the experimental tests](test_reconcile_lineage.py) select `Mirror(occurrences=True)`. The default rehearsal still models today's SQL and holds a reversion. Neither mode runs a migration.

| Successful fetch | Content key | Manifest occurrence | Predecessor |
| ---------------- | ----------- | ------------------- | ----------- |
| 1                | A           | v1                  | None        |
| 2                | A           | reuse v1            | None        |
| 3                | B           | v3                  | v1          |
| 4                | A           | v4                  | v3          |
| 5                | A           | reuse v4            | v3          |

The blob key is the digest. The revision identity is the manifest UUID. Fetch attempts belong to the separate attempt log, including unchanged observations. The archive cannot reconstruct unchanged attempts from manifests alone. Preserve those logs separately if full retrieval history is required. A citation to v1 still resolves to v1 after v4 becomes current. Both use the same A bytes. The test uses a minimal citation foreign key and an observation table only as witnesses.

**Smallest proposed change.** Keep existing UUIDs, paths, composite predecessor foreign key and unique successor constraint. Replace uniqueness on `(meeting_id, external_id, sha256)` with a nonunique lookup index. Require a unique root on `(meeting_id, kind)` for agendas and minutes where `supersedes_id IS NULL`. Changing an external alias cannot bypass the root check. Keep a separate hash uniqueness index for attachments. Audit collisions between attachments and other kinds before changing the original cross-kind constraint. No new blob table is necessary. Under the stream lock, require the current leaf as predecessor and compare bytes only with that leaf for consecutive deduplication. Compare a replayed UUID with every immutable field. Reject adjacent same-hash successor manifests, branches, missing links or divergent history. Current means the sole reachable leaf of a complete chain, never the greatest timestamp. Recompute under lock after contention. Invalidate downstream approvals even when returned bytes match an earlier version.

**Compatibility and risk.** Audit duplicate roots, orphaned chains, dependent constraints and callers using hash-based conflict targets or single-row hash lookups first. Review locking and index-build costs. Existing citations need no reassignment. Indexes alone do not enforce immutability, adjacency or complete chains. Restrict writes to an append-only transaction path. Once repeated hashes exist the old uniqueness constraint cannot be restored without losing valid history. Stop ingestion and use a forward fix if needed. Do not delete occurrences or retarget citations for rollback.

## Disposable PostgreSQL verification · 2027-01-02

Run `bash sandbox/check-postgres.sh` from the repository root on Linux with Bash 4+, a local Docker socket and an **already cached** `postgres:17` image. The [runner](check-postgres.sh) inspects the local image ID before starting a new container, forbids pulls, disables networking and TCP listening, uses temporary memory for the database and removes the container on exit. It accepts no database address or credentials. It copies only the named SQL fixtures, migrations and synthetic seed. Never run the SQL on a hosted database.

Verified on PostgreSQL 17.12 with cached image ID `sha256:4b444e65387d720c34e85ca9a6ae6b1c232d0d02d23f874dbaf8779a34c35359`. Each phase used the same fresh database with stop-on-error.

1. [Standard tests](../supabase/tests/run.sql) and [archive regression](../supabase/tests/archive-plan.sql) passed. The existing hash constraint rejected the second A, the failed batch left no B, and a B-only retry preserved the original evidence reference. The regression rolled back.
2. [Temporary proposal](../supabase/tests/recurring-hash-proof.sql) tested the index changes above and a single-stream observation helper. Five observations yielded three UUIDs with a shared A object path. A deliberately older timestamp on the last A verified predecessor ordering. Duplicate roots, forks, cross-stream predecessors, stale expected heads and a conflicting UUID failed. The conflicting batch left the three-row chain intact. Anonymous read, authenticated deletion and service-role update were denied. After rollback the original constraint and seed row remained and both proposed indexes were gone.
3. With the **original schema restored**, one connection staged B under a transaction advisory lock. A second connection failed to take the same lock and saw only A. After the first committed, a retry acquired the lock and saw B with the evidence still on A. Only this synthetic commit persisted until container teardown.

**Limits and next decision.** The lock key is fixed for one invented stream. The concurrency probe checks cooperative exclusion on the baseline, not concurrent writes under the proposed indexes. The helper models observations, not untrusted manifest import or replay. The indexes alone cannot reject adjacent repeated bytes, multiple disconnected cycles or an incomplete inventory. No live role parity, durability, migration safety or hosted access is established. Keep the planner's recurring-hash refusal. Before a migration, review the stream key, lock ordering, dependency and duplicate-root audit, and forward recovery policy. The adapter rehearsal below tests concurrent imports under the proposed indexes separately.

## Transactional adapter rehearsal

The project lead approved this identity model for synthetic testing only. Use Node 24 and the existing repository dependencies with the Docker prerequisites above. Run `bash sandbox/check-postgres.sh --adapter`. There is no target database option. The wrapper starts a fresh isolated container, runs the baseline and rollback tests, then commits the [test indexes](../supabase/tests/occurrence-indexes.inc) only inside the disposable database so both clients can see them. It destroys the database on exit. The normal command still runs the original-schema contention probe.

- **Inputs.** The [runner](../scripts/test-archive-adapter.mts) calls the actual archive writer with invented HTML and injected memory storage. Only minutes streams 900001 and 900002 are in scope. The two roots share A bytes but have different meeting and version UUIDs. AABAA and AAC become three and two revisions. An evidence span cites the first A before its successors are inserted.
- **Plan.** [The shared planner](../src/documents/reconcile.mts) retains the current schema's recurrence rejection for every normal caller. Only `planSyntheticOccurrences` allows nonadjacent recurrence for these fixture IDs. The [test transaction](archive/transaction.mts) caps each object at 64 KiB, the inventory at 64 objects and the batch at 32 versions. It compares every raw path and byte by digest, pinned chain heads, source meeting mappings and the entire SQL prefix. The query includes unrelated rows with matching version UUIDs and unexpected aliases for either selected meeting/kind.
- **Apply.** Both clients operate as the simulated service role. No grants or definer functions are added. Under READ COMMITTED the adapter acquires transaction advisory locks in sorted numeric order, then reads a fresh snapshot and replans before any insert. It appends only the missing suffixes in predecessor order. Before commit it checks inventory again, requires zero missing rows and compares every immutable field including generated paths. After commit a separate session confirms exact replay adds zero rows and the original citation still resolves.
- **Faults.** The exercise rejects a stale inventory, omitted suffix and reused UUID with changed retrieval time. Application faults after one and all three pending inserts, a corrupt readback path and a changed source during final validation all roll back. The competing client plans in reverse order. PostgreSQL must show its blocked advisory lock before the winner continues. The loser then rejects its obsolete prefix and must replan.
- **Before any real use.** Audit the actual mapping from source meeting and kind to external IDs, existing roots, forks, disconnected cycles, attachment overlaps and downstream hash lookups. Require a complete independently trusted inventory and a stable archive generation through commit. Rechecking in-memory objects cannot fence an external writer. All database writers must follow one lock protocol. The service role still has direct insert rights and advisory locks are cooperative. Review least privilege, real driver bindings, bounded retries, uncertain commit recovery by independent readback, correction invalidation and forward recovery before migration review. The fixture's psql transport and temporary role simulation do not establish hosted security or durable storage.

## Next session checklist

- [ ] Compare the live branch, handoff and Trello #05, #06, #08 and #09 prerequisites. Resolve the document-key convention and recurring-hash policy. Check archive inventory permissions and role boundaries without printing credentials.
- [x] Verify the baseline SQL, rollback-only recurring-hash proposal and baseline lock contention in disposable PostgreSQL with synthetic records.
- [x] Exercise the synthetic adapter under contention and fail closed on incorrect readback.
- [ ] Review the real inventory generation and transaction boundary before any development write path.
- [ ] Only after those checks and explicit development authorization, implement a private read-only reconciliation report first. Restrict it to an approved development allowlist, never holdouts. Compare counts and source versions with an independent inventory. No live sync command exists today. Review a separate guarded transaction path before any development writes.
- [ ] For #10 and #11, require each evidence span to resolve to its exact imported document UUID, parser version, location and meeting. Verify the section-aware key `(meeting_id, section_key, item_number)` from [the section migration](../supabase/migrations/20261230000300_item_sections.sql). Keep ambiguous or revised identities unresolved as [the parser](../src/parsing/items.mts) requires. A new manifest does not authorize remapping old items or approving a decision.
- [ ] Keep #07 human labels, the #11 classification discrepancy and sealed evaluation separate from database parity. No actual #12 work, hosted change, polling or publication follows from this rehearsal.
