# Closed evaluation rehearsal · #07

Run `node scripts/rehearse-evaluation.mts` with the installed Node 24 dependencies. No arguments are allowed. The program has no archive, stdin, manifest, external file or network input. It runs negative controls before printing JSON. There is no live mode or authorization switch. It never grades human work, modifies a parser or publishes a pass result.

## Owner decisions before any real evaluation

- [ ] Name the human reviewer and a separate evaluator. Confirm who can adjudicate disagreements and who may see the final report.
- [ ] Approve a sealed transfer location, access list, retention period and deletion procedure. The reviewer sees only private page images and submits an independent item inventory, source versions, hashes and signed completeness declaration. Keep private names and answers out of Git, Trello and logs.
- [ ] Freeze the candidate build, settings, document pair, inventory rules and scoring policy before opening the evaluation. Decide how to handle partial evidence, revised documents, exclusions and unsupported formats. Approve independent citation and critical error checks.
- [ ] Approve a single evaluation and disclosure policy. The evaluator alone compares sealed inputs. Withhold examples, mismatches and intermediate scores from parser developers. Even aggregates can leak information on small samples. Use fresh unseen records after tuning. Require separate implementation review before enabling any live route.

The mock identities and hashes check consistency only. They do not authenticate a person. The synthetic inventory exists independently of both candidate and reviewer arrays. Missing or duplicate review identities, mismatched source versions or digests, altered commitments and role conflicts stop the run. A candidate omission is a measured failure. Never correct a blind review to agree with software.

## Reading legation-rehearsal-v1

The two scenarios exercise HTML and PDF handling. Do not add their counts to estimate sample size. Every report is marked synthetic, unauthorized and unevaluated. No private rows or individual disagreements appear in the output.

| Count | Meaning |
| --- | --- |
| reviewed | Unique items independently inventoried and fully accounted for by the mock reviewer |
| matched, missing | Reviewed keys with and without a matching candidate. Their sum is reviewed. |
| extra, unkeyed | Unexpected candidate keys and candidates without a usable identity. Together with matched they sum to candidates. No fuzzy joins. |
| unresolvedMatched | Distinct matched items with an unknown reference, an abstention or unsupported evidence in at least one field. Overlaps field counts. |
| referenceUnknown | Unknown, unclear or null reference values excluded for this field only. Empty lists and false are known values. |
| denominator | All reviewed items minus referenceUnknown, including candidate misses. Zero means no evidence for a rate. |
| numerator | Exact matches on known supported values, preserving array order. |
| missing, unsupported, abstained, disagreed | Mutually exclusive field failures in that priority order. Together with numerator they sum to denominator. |

For the PDF example, three outcomes have known references. One candidate is missing and the other two are unsupported. The fourth reference is unclear. The numerator is zero even if a mock candidate happens to guess correctly. PDF minutes wording and outcomes always remain unresolved in this rehearsal.

This is a proposed counting convention. The example does not resolve citations, establish semantic support or measure critical error rates. No #20 gate can be inferred from it.
