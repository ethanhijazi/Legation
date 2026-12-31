# Offline draft and validation contracts

Run `node_modules/.bin/vitest run src/drafting` and `python3 -B scripts/check-editorial.py` from the repository root. The tests exercise invented documents through archive readback, extraction binding, agenda reconciliation, decision assembly and the in-memory coordinator. They need the existing Poppler and development test dependencies. There is no application, scheduler, provider or database entry point.

## Draft boundary

[D-11](../product-v0.1.md) specifies Gemini despite the earlier OpenAI wording on Trello. [DraftClient](../../src/drafting/draft.server.mts) adds a typed method to SummarizerClient. Only the scripted implementation is used here. A server-side Node guard and built-ins keep these modules out of browser execution. Keep them out of application and client imports.

The trusted caller supplies the exact decision artifact and its committed receipt. The prompt and schema are separate from untrusted source data. The provider gets a projection of evidence with item-specific span IDs. The SHA-256 ID binds role, document UUID and hash, parser and extraction identity, locator, offsets and excerpt. These are local evidence keys, not SQL primary keys. The draft fingerprint includes the whole request, job key, artifact hash, prompt, schema and provider/model identity. Preserve writer serialization order. Fingerprints detect changes but confer no authority.

The [v1 structural parser](../../src/drafting/schema.mts) pins the schema by its serialized digest and requires canonical JSON.stringify encoding except insignificant whitespace. It rejects duplicate keys, unknown properties, unmatched null markers and missing citation pairs. Additional mock limits include 64 KiB request, 16 KiB response, 12 claims per field, 32 references per claim and eight cached inputs per instance. Failed attempts occupy a slot. This bounds the rehearsal only. Prompt separation cannot guarantee provider behavior.

## Independent checks

[Validation](../../src/drafting/validate.server.mts) requires separately trusted source inputs, coordinator and latest revision digest. Compute the latter as `digest([fingerprint, raw])` at immutable draft capture. Never reconstruct that trusted value from a review submission. Rebuild the current evidence and require an exact match to the fresh decision receipt, provider identity and stored request. The validator reuses the source bytes, pinned extraction and citation checks. It does not independently rerun OCR or establish upstream authenticity.

Only explicit, narrowly defined statements about this closed fixture can clear deterministic checks. A deadline is not a meeting date. A proposed ceiling differs from the approved ceiling, appropriation and actual payment. The amended amount needs both the amendment and disposition references. Unsupported roles must remain null with matching unknown markers. Alternate wording, vote-bearing records and dispositions outside the tested vocabulary can be blocked even when correct. No action has no equivalent v1 stage. Do not force it into a different state.

A clean report still returns `publishable: false`. Semantic support, omissions, attribution, neutrality and real-world accuracy require independent review. No reviewer or model override exists here.

## Later integration

1. Resolve #07, #09 and #11–14 gates. Review durable ordered evidence IDs, the authority of each source and the treatment of no action. Keep split-part membership and extraction digests independent of model output.
2. Before any provider integration, verify current official Gemini documentation. Allow only approved public official evidence on the free tier. Reject private or mixed inputs before dispatch. Enforce real token and cost budgets, timeouts, bounded retries, server-only access and durable deduplication by request fingerprint.
3. Store immutable request metadata, output revision digest and evidence mapping privately. Persist reason codes against that exact revision. Recheck source freshness and version fences transactionally at review time. Invalidate stale revisions and preserve prior findings. Require human review and a separate audited publication gate. No automatic publishing.
