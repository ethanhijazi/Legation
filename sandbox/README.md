# Legation offline rehearsal

Run from the repository root with Python 3.12 and the already available jsonschema 4.26.0. No credentials, service startup or package downloads are needed in the tested scratch environment.

```sh
python3 -B -m unittest discover -s sandbox
python3 -B sandbox/exercise.py
python3 -B sandbox/projection.py
python3 -B sandbox/health.py
```

The first command exercises all ten entry points and their negative controls. The remaining commands print a deterministic regression report, a schema compatibility report and a simulated alert. Commands accept no input paths, meeting IDs or live switches. The tests use invented examples only. Do not point this code at a real record or a returned worksheet.

## Archive reconciliation

Run `python3 -B sandbox/reconcile.py` for [the #09 synthetic manifest-to-SQL rehearsal](archive-reconciliation.md). Only a disposable in-memory SQLite database is used.

## Private browser exercise

For the separate loopback-only server, [follow these steps](browser/README.md). It uses the existing simulations and four preset examples. No application routes are mounted. The ten closed CLI checks above do not start a web server.

## What the results mean

| Exercise                  | Observed in the scratch checkout                                                                                                           | Limit                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Motions and split records | 16 invented items, seven dispositions, nine unresolved, 33 event ranges checked. Nine additional procedure examples are tested separately. | Fixed vocabulary with a pinned source inventory. No natural language accuracy estimate.                                 |
| Schema compatibility      | 15 structural examples with 64 references, including repeated citations. Nine have unknown stage. One explicit no-action case is held.     | Shape does not establish factual support. No changes to v1.                                                             |
| Queue recovery            | Five logical stages committed once after an interrupted claim. Tests include overlapping jobs and rollback before ticket issuance.         | Serialized transitions with simulated time. In-memory snapshots detect accidental corruption only.                      |
| Drafts and validation     | One scripted call for two identical requests. Ten seeded failures blocked, including a ceiling misrepresented as spending.                 | Exact synthetic clauses, document versions and offsets. No provider or general semantic verification.                   |
| Review and correction     | Two concurrent mock reviewers yield one decision. A lost or stale source triggers withdrawal. Recovery requires fresh review.              | Process-local lock, logical sequence numbers and mock roles. No human review, database durability or public transition. |
| Health                    | A simulated outage and exhausted attempt allowance appear together. Pause, retry, delayed review and redaction are tested.                 | One unit per scripted attempt, including timeouts. No actual pricing, notifications or service thresholds.              |

The motion projection uses [invented review cases](../docs/planning/review-cases.json). The repair draft uses a different invented pair and the [v1 summary contract](../docs/summary-v1.schema.json). Similar amounts do not join the two cases. Input hashes deliberately stop the tests if either document changes. Review changes before updating a pin. Do not substitute a benchmark file.

## Decisions for the next integration review

- Require explicit presence of every expected split part. An absent file and a present record with no action on this item have different meanings.
- Keep explicit no action separate from rejection and uncertainty. The isolated [policy experiment](test_policy_variant.py) supports a distinct stage only with direct disposition evidence. A proposed schema version would also need compatible event storage and review of migration behavior. Existing labels remain untouched.
- Keep the ceiling qualifier and do not infer motion wording from a recorded disposition. Preserve independent citations for each amendment, decision and named vote.
- Never accept a lease from before a restore. Real distributed leases would need a durable incarnation identifier and transactional checks. Never replace a readable draft with malformed regenerated content.
- Use D-11 for any separately authorized provider integration. Trello's OpenAI reference conflicts with that decision. This rehearsal uses only a scripted client.
- No simulated result satisfies a Trello acceptance gate. For actual #07 and #11 next steps see the [owner checklist](../docs/owner-review.md). Keep holdouts sealed. No publication, polling or automatic approval is offered here.

The isolation tests monitor selected Python audit events and arguments. They are regression checks only. Run trusted repository code in an isolated environment.
