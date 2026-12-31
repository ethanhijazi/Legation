# Reviewer rehearsal for #14

These [invented examples](review-cases.json) define what reviewers should challenge in future work. They aren't benchmark labels. Run `python3 scripts/check-design.py -v` to check the examples and exercise a scripted stand-in. No application parser, worker, provider or accuracy score is involved.

## #12 evidence questions

Keep the agenda request and proposed amount intact. Record the amendment as a separate event, preserve its span and require a final disposition of the underlying motion. A second or a successful amendment alone leaves the decision unknown. A tally cannot identify individuals. Record named votes only with their own evidence. Explicit no action differs from missing evidence. A null decision means hold for review, including for disputed versions. Preserve every version and its authority.

Ethan approved treating 1314 and 1315 as one meeting. Keep both source IDs and their versions. Use the approved mapping to a single canonical agenda and one result per item. Take evidence from the part recording the action. Silence in the other part never overrides that evidence. Preserve existing part labels, including the second part's no-action annotation, without promoting silence to a meeting decision. Conflicting evidence goes to review with both references. Never join meetings by title alone.

Before implementation resolve two storage gaps. The decision enum lacks explicit no action. A single decision event span cannot capture both amendment and disposition references. Review a migration for explicit state and ordered event-to-span links with immutable version IDs and evidence roles. Keep review state and ingestion state independent.

## #13 replay exercise

Use a logical key over source, canonical meeting and item where applicable, ordered document versions, stage, parser and configuration versions. Keep attempts separate. The current job attempt constraint alone cannot serialize logical work. Claim with a lease and increasing fencing token. In one transaction verify the token and current inputs, insert the unique result and enqueue the next stage through a unique outbox entry. Acknowledge only after commit.

| Synthetic interruption | Expected durable effect |
| --- | --- |
| Crash before commit | No result or outbox entry. Retry after lease expiry. |
| Crash after commit before acknowledgement | Replay returns existing result and one next-stage entry. |
| Expired worker returns late | Reject stale token, preserve newer result. |
| One split document changes | New key, retain history, invalidate dependent review. |
| Rate limit or timeout | Bounded retries with backoff and retry deadline. Escalate on exhaustion. |
| Missing authority or blocked robots policy | Stop before retrieval. Require review. |
| Missing final evidence | Hold, no guessed decision or automatic publication. |

## #15 draft rehearsal

Trello's OpenAI wording conflicts with approved D-11. Retain Gemini behind the server-only SummarizerClient boundary. No integration change here. Before any future free-tier call allow only verified public official records. Reject mixed inputs, account data, private submissions, and instructions embedded in records as commands. Page views never initiate generation.

For a future worker, cache by ordered evidence hashes and span IDs, prompt and schema versions, provider, model and generation settings. Separate failed attempts from usable drafts. Validate shape, span membership, version, semantic support and neutrality independently. A citation can exist and still contradict a claim. Refusal, timeout, malformed output or unsupported text cannot become a published result. The offline double returns small fragments for rehearsal only. A reviewer still checks each claim against the exact source.
