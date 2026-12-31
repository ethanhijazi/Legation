# Synthetic decision assembly

Run `node_modules/.bin/vitest run src/parsing/decision.test.ts` with the repository's offline test dependencies and Poppler. Only the test imports [the assembler](../../src/parsing/decision.fixture.mts). No route, worker, database, benchmark, model or source connector runs it.

## Input boundary

- The two invented clip keys, fixed agenda PDF and three section-aware item keys form a closed fixture. The canonical agenda supplies the proposal. Both source parts must have complete unrevised #09 readback. #10 verifies extraction pins and ranges. #11 replays the agenda parser. Supplying the extraction pin from the same test is suitable only for these invented documents.
- Each item exercise has its own two synthetic HTML records. Structured event fields determine the exact expected bytes, including authority, minutes UUID, item, part and ordinal. The entire record must match before binding each table citation. No free-form factual input is accepted. These records cannot establish real approval or detect omissions outside the supplied inventory.
- The timeline orders the scheduling citation first, then the supplied part order and event ordinals. It makes no claims about real timestamps. A silent approved part is different from a missing part. A draft anywhere blocks a final result. Conflicting statements stay visible with their original citations and suppress derived fields.
- Only a direct final event, adopted wording or explicit consent inclusion records a disposition. The invented amendment must precede the linked adopted wording in the same part. A group action requires explicit membership. A separately recorded individual disposition stands on its own. Pulls require review.
- A named ballot follows its final event in the same part. Five seats is a fixture constraint. Presence, absence, aggregate totals and abstention cannot supply another person's vote. No threshold rule infers approval. Repeated or incompatible records require review.

## Decisions before persistence

The current decision enum cannot distinguish explicit no action from missing evidence. Keep `no_action` local until a representation is reviewed. One `decision_events.span_id` cannot retain the multiple ordered references, conflicting sources, document authority, attendance, ballots and amendment links. Decide how to represent those relationships and preserve event order across split records before adding a writer. Keep the scheduled proposal and any adopted wording separate.

The current test assumes independent source pins and a known canonical grouping. Real source authority, group membership, amendment linkage and voter identity require separate verification. The human benchmark and item acceptance gates remain open. This exercise provides no accuracy estimate.
