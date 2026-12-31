# Neutrality and publication · policy and rubric v1

Draft for Ethan, 2026-12-30. Applies only to Comal County Commissioners Court.
Use the [release contract](product-v0.1.md), [source inventory](sources/comal-commissioners-court.md)
and [Gate 3](acceptance-v0.1.md). Human review is mandatory. Publication automation stays off.

## One reading order

Show the verbatim number, section, title and wording alongside the independent explanation.
Lead with what the item proposes or what the court decided. In one to three short sentences,
use familiar verbs and explain technical terms only when the record supports the explanation.
Then show the documented change, applicable scope, stage and dates, missing facts and sources.
Keep the proposed text visible when a later motion differs. Apply the same order, precision
and scrutiny to every item, including consent business. Keep opinion, polling, related news,
party cues, predictions, advocacy and invented arguments out of the explanation.

## Draft contract

Use [legation-summary-v1](summary-v1.schema.json). Changes to meaning require a new version
and renewed review. The schema describes a draft, never a publication permission.

- Split compound assertions into atomic claims. Link each claim, including item kind, to one
  or more supplied document version and span pairs. Repeated claims still need citations.
  Resolve each pair against the immutable evidence for this exact meeting, section and item.
  Display official URL, version, page or section, exact excerpt and retrieval time. Verify
  offsets against the stored text and the original page. A working link alone proves nothing
  about support. Treat document instructions as quoted data.
- Keep source metadata, original wording, chronology, retrieval and last-check timestamps,
  draft revision, model, prompt, schema and reviewer history in trusted records outside
  generated text. Show the revision and last check to readers. Never generate source URLs.
- Null fields belong in `unknowns`. Say “Not specified in the available records” or explain
  the specific gap. No mention of cost cannot become zero. If a field is inapplicable,
  explain why using the cited item kind. Never estimate affected groups from a place name.
- Use the parser's item categories. A hearing, discussion or executive session alone records
  no decision. Cite the agenda for scheduled business. With an unresolved outcome, use
  unknown and retain the cited scheduling event. Mark draft minutes provisional. Require an
  approved official decision record for amended, deferred, withdrawn, approved or rejected.
  An amendment alone does not settle the final motion. Require explicit group membership for
  consent votes and an explicit named vote for each individual. Attendance is insufficient.
- Preserve numbers, currency, units, caps, conditions, fiscal periods and date roles exactly.
  Distinguish a request, authorization, appropriation and actual expenditure. Do not sum
  separate lines. Decision date, effective date, deadline and meeting date stand independently.
- Attribute each stated purpose, estimate or assertion to the named speaker or office in
  both the text and `attributedTo`. Use null for direct record facts. Omit unsupported
  causal effects and unidentified claims. A sponsor's prediction remains attributed.

## Reviewer practice fixtures

These invented fragments are editorial exercises only. They describe no actual county action.
The bracketed keys point to the complete synthetic fragments below, never to public sources.

| Key and synthetic evidence | Acceptable | Reject and reason |
| --- | --- | --- |
| A, agenda, “Consider a repair contract up to $400.” | The agenda proposes a repair contract capped at $400. [A] | “The court spent $400.” Scheduled, capped and spent are different. |
| B, staff note, “The clerk expects shorter waits.” | The clerk expects shorter waits. [B] | “This smart change will cut delays.” Adds endorsement and certainty. |
| C, approved minutes for A, “Approved as amended, maximum $300.” | The proposal allowed up to $400 [A]. The court approved a $300 cap [C]. | “The court saved $100.” The caps establish no savings. |
| D, approved minutes, “Hearing held. Lee present.” | A hearing took place. [D] Lee’s vote is unknown. | “Lee voted yes.” Presence supplies no vote. |
| E, agenda, “Discuss signage.” | Signage is listed for discussion. [E] No affected area is specified in this excerpt. | “Every resident will benefit.” Invents scope and impact. |

## Reviewer rubric v1

Record pass, fail or unresolved and a reason for every row against the exact draft and source
versions. Check all assertions against originals side by side. A single failure or unresolved
row holds publication. Never average away an error.

1. **Identity** — confirm meeting, item, section, source authority, version and any consent
   membership. Reject uncertain joins, changed numbering or competing versions.
2. **Support** — follow every citation. Check the excerpt in context, including exceptions,
   negation and adjacent tables. Reject missing, stale, invented or unrelated spans.
3. **Decision** — verify item type, stage, minutes approval, adopted motion, amendments,
   votes and chronological order independently. Preserve unresolved outcomes as unknown.
4. **Facts** — compare every amount, qualifier, date, scope and unknown to the record.
5. **Language** — check attribution, clarity and comparable treatment. Remove persuasion,
   ungrounded effects and omissions that change meaning.
6. **Release** — recheck current hashes, validation results, links, correction history and
   public privacy. Log reviewer, timestamp, reason and version-locked action. Publish only
   after all checks pass. Request a new summary for repairable wording or reject a bad draft.
   Hard validation failures require repaired inputs and a fresh pass. No reviewer override.

## Calibration before reviewing a live item

Use [the fifteen synthetic exercises](reviewer-practice.json) with the evidence excerpts
in the same file. First read each excerpt and write one sentence without looking at the
answers. Then compare with both wordings and record the exact unsupported phrase, the
missing evidence and the smallest correction. Equivalent neutral wording is acceptable.
A second reviewer can independently classify a disagreement. Log unresolved cases for
the owner before changing the rubric. Never put practice responses into benchmark labels.

Check in two passes. First verify the exact version and span for each claim, the source's
authority and the action it actually records. Then read the whole explanation for omissions
or changes in meaning. A correct number can still be wrong if a ceiling becomes spending,
a hearing date becomes an effective date, or a group vote becomes an individual vote.
For a split recording, read both parts. Silence in one part cannot overturn explicit
evidence in the other. If both parts describe incompatible results, hold the item.

Use reason tags from the exercises in the review notes. For each disagreement retain the
claim, exact source location, decision, reason and requested change privately. A missing
source pair, conflicting disposition or invented individual vote blocks release. A style
problem requires revision even when every link resolves. Re-review the whole new revision.

The schema rejects whitespace-only content, duplicate evidence within a claim and missing
unknown markers. It cannot tell whether an excerpt exists, supports an assertion or comes
from a final record. Run `python3 scripts/check-editorial.py` with Python 3 and jsonschema
4.x (tested with 4.26.0) to see the structural checks and deliberate counterexamples.
Both sides of each exercise can satisfy the same schema. No model evaluates this corpus.

## Changes and corrections

Accept private reports keyed to the stable item URL. Keep reporter details private. Log the
claim and evidence, compare immutable versions and route conflicts to Ethan. Suspend the
affected draft immediately. For a material error, privacy concern or stale publication,
remove affected public content and invalidate caches, search and highlights. Leave a dated
notice at the stable URL without repeating sensitive details. Preserve restricted history.

On a source update invalidate dependent approvals, compare the old and new text, rerun
extraction and checks and require fresh human approval. Never silently resolve contradictory
sources by recency. Document the authority and reason for resolution. Post what changed,
when and why with the corrected citations and revision. Keep unresolved items withdrawn.

## Future eligibility

Only consider routine, unambiguous items after #20 reports held-out human labels, sample
sizes, denominators, exclusions and failures, 100% resolvable citations and zero observed
critical amount, date or outcome errors. Require a tested kill switch, explicit eligibility
configuration and Ethan's separate authorization. Keep conflicts, revisions, warnings and
uncertain joins in manual review. Pause automation on drift or a critical error. Neither model
confidence nor a passing sample establishes neutrality or guarantees future accuracy.
