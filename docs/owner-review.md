# Ethan’s review checklist

## First, review one development meeting

From the repository root on `dev/legation-benchmark`, use the private development machine that already has the approved archive settings. Keep credentials there. Use Node 24, pnpm 12.23.0, installed frozen dependencies, Poppler and util-linux. Check that `LEGATION_APP_ENV` is set to `development` in the environment or ignored `.env.local`.

```sh
pnpm benchmark:review
```

1. Open `.benchmark/worksheet-20-blind.html` locally. If the file already exists, reopen it. The command refuses to overwrite it. It reads the existing PDF pair only.
2. Use one tab. Switch with Alt+A and Alt+M. Page Up and Page Down move between pages. Zoom as needed. Enter your own evidence and mark uncertainty. Use **Find missing fields** before downloading.
3. Save a private backup before switching browsers or moving the file. If another tab changes progress, back up unsaved entries before reloading. Compare copies manually. A restore replaces entries.
4. Check the downloaded reviewed labels privately and return them through the approved private review channel. Keep backups, labels and worksheet out of Git and Trello. Clear local progress only after verifying your copy. The ordinary save command cannot import blind labels.

## Decisions still open

- **#07 and #11** Keep the four reviewed pins unchanged. 1314 and 1315 share one meeting and one result per item from the part recording it. For 1332, the human label is actionable and the parser reports unknown. Review that discrepancy against broader evidence before changing rules. Reserve all three holdouts for authorized human evaluation. #12 stays gated.
- **#14** Review the [paired examples](reviewer-practice.json) against the [rubric](neutrality-and-publication.md). A valid citation ID alone cannot prove support. The [future scenarios](planning/review-contracts.md) are synthetic planning material.
- **#17 and #21** Hosted reviewer identity, MFA, role and recovery checks need an approved development setup. [Layout review](layout-review.md) still needs Safari and assistive technology checks.

## Reproduce offline evidence

With local dependencies, trusted Chromium and fonts installed, run `pnpm benchmark:check`. Use `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm format:check` for code checks. Run `python3 scripts/check-editorial.py -v` with jsonschema 4.26 and `python3 scripts/check-design.py -v` for the synthetic exercises. Run `pnpm shell:check` only in a clean test checkout with a successful test build and no private settings. See [HANDOFF](../HANDOFF.md) for results and limits.
