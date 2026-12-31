import { isDeepStrictEqual } from "node:util";
import type { MemoryPipeline, Receipt } from "../jobs/pipeline.mts";
import { assembleSyntheticDecision } from "../parsing/decision.fixture.mts";
import {
  buildRequest,
  requestFingerprint,
  type Decision,
  type Request,
  type mockWorker,
} from "./draft.server.mts";
import { checkIds, digest, parseSummary, roles, type Summary, type Claim } from "./schema.mts";

type Draft = Awaited<ReturnType<ReturnType<typeof mockWorker>>>;
export interface Current {
  // Always supplied by the worker separately from the returned draft.
  sources: Parameters<typeof assembleSyntheticDecision>;
  pipeline: MemoryPipeline;
  revisionHash: string;
}
export type Blocker =
  | "malformed"
  | "source-incomplete"
  | "stale-source"
  | "stale-revision"
  | "stale-request"
  | "evidence-mismatch"
  | "unknown-citation"
  | "outcome"
  | "unsupported-claim"
  | `unsupported-${keyof Summary}`;
function report(...blockers: Blocker[]) {
  return {
    blockers,
    warnings: ["human-context-review-required"] as const,
    publishable: false as const,
  };
}

/** A deliberately small positive list of literal, cited statements. Semantic
 * paraphrases outside this vocabulary need a new draft or a reviewed rule. */
function supported(d: Decision, request: Request, s: Summary) {
  const issues = new Set<Blocker>();
  const allowed = new Map<keyof Summary, Claim[]>();
  const evidence = request.wire.data.evidence;
  function pairs(...names: string[]) {
    return evidence
      .filter((e) => names.includes(e.role))
      .map(({ documentVersionId, spanId }) => ({ documentVersionId, spanId }));
  }
  function allow(field: keyof Summary, text: string, ...refs: string[]) {
    const ids = pairs(...refs);
    if (!ids.length || refs.some((role) => !evidence.some((e) => e.role === role))) return;
    const fact = { text, evidence: ids, attributedTo: null };
    allowed.set(field, [...(allowed.get(field) ?? []), fact]);
  }
  const p = d.proposal;
  allow("kind", p.kind, "kind");
  allow("proposal", p.title.text, "proposal");
  const amount = p.facts.find((f) => f.key === "amount")?.value.text;
  const deadline = p.facts.find((f) => f.key === "date")?.value.text;
  // Qualifiers here are specific to the pinned, invented agenda. No generic
  // classifier promotes arbitrary date or currency matches into facts.
  if (amount && p.title.text.includes("synthetic cap of " + amount))
    allow("proposedCost", "Proposed cap of " + amount + ".", "proposal");
  if (deadline && p.title.text.includes("deadline of " + deadline))
    allow("deadline", "Proposed deadline of " + deadline + ".", "proposal");
  const disposition = pairs("adopted", "final", "consent");
  if (
    !d.decision ||
    d.decision === "no_action" ||
    s.stage !== d.decision ||
    disposition.length !== 1 ||
    !isDeepStrictEqual(s.stageEvidence, disposition)
  )
    issues.add("outcome");
  if (d.adoptedMotion) {
    allow("motion", d.adoptedMotion, "adopted");
    const match = /^Synthetic cap of (\$\d+)( as amended)?\.$/.exec(d.adoptedMotion);
    if (match && d.decision === "approved") {
      const text = "The court approved a cap of " + match[1] + (match[2] ?? "") + ".";
      const refs = match[2] ? ["amendment", "adopted"] : ["adopted"];
      allow("approvedAmount", text, ...refs);
      allow("explanation", text, ...refs);
    }
  } else if (d.decision === "approved" || d.decision === "rejected") {
    allow(
      "explanation",
      "The court " + d.decision + " the item.",
      p.consentGroup && pairs("consent").length ? "consent" : "final",
    );
  }
  // One statement per supported role. Every other nullable field must remain
  // unknown. This also rejects a supported amount cited in the wrong role.
  for (const field of ["kind", "explanation", ...roles] as const) {
    const expected = allowed.get(field);
    const actual = field === "kind" ? [s.kind] : s[field];
    if (!isDeepStrictEqual(actual, expected ?? null))
      issues.add(field === "explanation" ? "unsupported-claim" : `unsupported-${field}`);
  }
  if (d.individualVotes || d.tally) issues.add("unsupported-votes");
  return report(...issues);
}

export function validateDraft(draft: Draft, current: Current) {
  let s: Summary;
  try {
    s = parseSummary(draft.raw);
  } catch {
    return report("malformed");
  }
  try {
    const [inventory, agendas, item, sources] = current.sources;
    const decision = assembleSyntheticDecision(inventory, agendas, item, sources);
    const state = current.pipeline.inspect(decision.proposal.meetingId);
    const receipt = state.receipts.at(-1);
    if (!state.fresh || receipt?.stage !== "decision" || receipt.artifactHash !== digest(decision))
      return report("stale-source");
    const request = buildRequest(decision, receipt as Receipt<"decision">);
    const client = { providerName: "offline", modelId: "scripted-v1", allowPrivateUserData: false };
    if (
      draft.provider !== client.providerName ||
      draft.model !== client.modelId ||
      draft.verified !== false ||
      draft.fingerprint !== requestFingerprint(request, client)
    )
      return report("stale-request");
    if (!isDeepStrictEqual(request, draft.request)) return report("evidence-mismatch");
    try {
      checkIds(s, request.wire.data.itemKey, request.wire.data.evidence);
    } catch {
      return report("unknown-citation");
    }
    const result = supported(decision, request, s);
    if (digest([draft.fingerprint, draft.raw]) !== current.revisionHash)
      result.blockers.push("stale-revision");
    return result;
  } catch {
    return report("source-incomplete");
  }
}
