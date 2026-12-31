# Ethan’s review checklist

Use `dev/legation-benchmark` based on main `666236b`. The worksheet fixes at `16a8f56` separate HTML drafts by print layout. Finish any older HTML draft in its original file. Clip 20 uses PDF drafts and is unaffected.

For a private practice run without credentials or county records, follow the [synthetic browser walkthrough](../sandbox/browser/README.md). The temporary local phrase is for that process only. This cannot complete a benchmark review.

The separate [#09 synchronization checklist](../sandbox/archive-reconciliation.md) includes a credential-free dry run, expected counts and the unresolved recurring-hash decision. It does not require access to any worksheet.

## First, review one development meeting

From the repository root on `dev/legation-benchmark`, use the private development machine that already has the approved archive settings. Keep credentials there. Use Node 24, pnpm 12.23.0, installed frozen dependencies, Poppler and util-linux. Check that `LEGATION_APP_ENV` is set to `development` in the environment or ignored `.env.local`.

```sh
pnpm benchmark:review
```

1. Open `.benchmark/worksheet-20-blind.html` locally. If the file already exists, reopen it. The command refuses to overwrite it. It reads the existing PDF pair only.
2. Use one tab. Switch with Alt+A and Alt+M. Page Up and Page Down move between pages. Zoom as needed. Enter your own evidence and mark uncertainty. Use **Find missing fields** before downloading.
3. Save a private backup before switching browsers or moving the file. If another tab changes progress, back up unsaved entries before reloading. Compare copies manually. A restore replaces entries.
4. Check the downloaded reviewed labels privately and return them through the approved private review channel. Keep backups, labels and worksheet out of Git and Trello. Clear local progress only after verifying your copy. The ordinary save command cannot import blind labels.

## Return clip 20 privately

Keep the original compact download unchanged. Place it at `.benchmark/labels-20.json` in the configured private development checkout. Never commit the file. Before comparing with software, independently count every printed agenda item and verify the reviewer name, evidence and coverage. Use the same approved development settings as for generation.

Run this read-only check first. It reads the existing private PDFs. It makes no archive writes.

```sh
LEGATION_APP_ENV=development node --env-file-if-exists=.env.local --use-env-proxy scripts/benchmark.mts return-blind 20 .benchmark/labels-20.json
```

Compare the reported item total to your independent count. Preserve the original and stop for adjudication on any discrepancy, including parser identity conflicts. Never change the human answer just to match a parser. Missing minutes evidence requires a mismatch and an unclear outcome. The command checks page bounds and agenda keys. It cannot establish factual support, reviewer identity or completeness by itself. PDF minutes inference stays unresolved.

**Only the named human reviewer may attest**, with permission to write to the private development archive. The declaration is “I personally reviewed both PDFs blind and independently verified complete item coverage.” Replace `EXPORT_SHA256` with the exact `exportHash` from the check and `COUNT` with your independently verified count. This command creates private immutable objects.

```sh
LEGATION_APP_ENV=development node --env-file-if-exists=.env.local --use-env-proxy scripts/benchmark.mts return-blind 20 .benchmark/labels-20.json --attest-human-review EXPORT_SHA256 COUNT
```

Require `"stored":true` in the JSON result. Keep the labels and attestation hashes together privately. A failed readback may leave an unpinned object. Retry the identical command only after resolving the failure. The tool checks both byte sequences and never overwrites prior objects.

**Pin separately.** After verifying the receipt and accepting the review, the owner can set only clip 20’s null `labels` in `benchmark/meetings.json` to the returned `labels` hash. Check the diff before committing. Neither the original file digest nor the attestation hash is a labels pin. Storage alone does not pass a benchmark gate.

This route excludes holdouts. See the [decision checklist and synthetic scoring rehearsal](evaluation-rehearsal.md). Before final evaluation the owner still needs to authorize the evaluator, sealed transfer and scoring procedure, including how to adjudicate missing items without exposing answers to parser development.

## Decisions still open

- **#07 and #11** Keep the four reviewed pins unchanged. 1314 and 1315 share one meeting and one result per item from the part recording it. For 1332, the human label is actionable and the parser reports unknown. Review that discrepancy against broader evidence before changing rules. Reserve all three holdouts for authorized human evaluation. #12 stays gated.
- **#14** Review the [paired examples](reviewer-practice.json) against the [rubric](neutrality-and-publication.md). A valid citation ID alone cannot prove support. The [future scenarios](planning/review-contracts.md) are synthetic planning material.
- **#17 and #21** Hosted reviewer identity, MFA, role and recovery checks need an approved development setup. [Layout review](layout-review.md) still needs Safari and assistive technology checks.

## Reproduce offline evidence

With local dependencies, trusted Chromium and fonts installed, run `pnpm benchmark:check`. Use `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm format:check` for code checks. Run `python3 scripts/check-editorial.py -v` with jsonschema 4.26 and `python3 scripts/check-design.py -v` for the synthetic exercises. Run `pnpm shell:check` only in a clean test checkout with a successful test build and no private settings. See [HANDOFF](../HANDOFF.md) for results and limits.

## Delegated sandbox scope

Ethan delegated project decisions to Milo, who authorized isolated synthetic exercises for #12 and later dependencies. They use invented inputs and have no product integration, archive, database, model or publication access. See [sandbox commands and limitations](../sandbox/README.md). Run `python3 -B -m unittest discover -s sandbox`. No simulation constitutes human review or acceptance. The #07 and #11 requirements for actual #12 work still apply.
