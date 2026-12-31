# #09 archive reconciliation rehearsal

**Status · offline design only.** No Postgres importer was found in the current application or scripts. The local archive writer already handles downloads, attempts and private object verification. Do not duplicate it. This exercise models only the missing step from a complete manifest inventory to document version rows. It never writes items, opens the private archive or executes repository migrations.

## Owner check now

From the repository root on `dev/legation-benchmark`, use Python 3.12 with its standard SQLite module. No account, environment file, package install, server or database address is needed.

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

## Next session checklist

- [ ] Compare the live branch, handoff and Trello #05, #06, #08 and #09 prerequisites. Resolve the document-key convention and recurring-hash policy. Check archive inventory permissions and role boundaries without printing credentials.
- [ ] Run the two offline commands above. In a separately authorized disposable Postgres environment, test actual migrations, generated columns, UUID and timestamp handling, foreign keys, grants and RLS. Exercise two writers, duplicate roots, divergent heads, failed readback and atomic rollback with synthetic rows only.
- [ ] Only after those checks and explicit development authorization, implement a private read-only reconciliation report first. Restrict it to an approved development allowlist, never holdouts. Compare counts and source versions with an independent inventory. No live sync command exists today. Review a separate guarded transaction path before any development writes.
- [ ] For #10 and #11, require each evidence span to resolve to its exact imported document UUID, parser version, location and meeting. Verify the section-aware key `(meeting_id, section_key, item_number)` from [the section migration](../supabase/migrations/20261230000300_item_sections.sql). Keep ambiguous or revised identities unresolved as [the parser](../src/parsing/items.mts) requires. A new manifest does not authorize remapping old items or approving a decision.
- [ ] Keep #07 human labels, the #11 classification discrepancy and sealed evaluation separate from database parity. No actual #12 work, hosted change, polling or publication follows from this rehearsal.
