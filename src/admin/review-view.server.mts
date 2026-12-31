import type { Current } from "../drafting/validate.server.mts";
import { parseSummary, roles } from "../drafting/schema.mts";
import { inspectReview, type Ledger, type Authority } from "./review.server.mts";

const actions = {
  "approve-simulation": "Simulation approved",
  reject: "Rejected",
  request_new_summary: "New summary requested",
  withdraw: "Withdrawn",
  "source-invalidated": "Source withdrawn",
  replacement: "New version",
} as const;
const reasons = new Map(
  Object.entries({
    "context-checked": "Context checked",
    unsupported: "Unsupported claim",
    wording: "Wording",
    clarity: "Clarity",
    "missing-source": "Missing source",
    correction: "Correction",
    amount: "Amount",
    privacy: "Privacy",
    misleading: "Misleading wording",
    "source-error": "Source error",
    "source-loss": "Source lost",
    "source-revision": "Source revised",
    "new-version": "Fresh review required",
  }),
);

/** Private display projection. Never serialize the ledger, provider request or audit actors. */
export function reviewView(state: Ledger, auth: Authority, current: Current, expected?: string) {
  const info = inspectReview(state, auth, current);
  const stale = expected !== undefined && expected !== info.lock;
  const blocked = info.report.blockers.length > 0;
  const hide = stale || blocked || ["withdrawn", "regenerating", "rejected"].includes(state.status);
  const latest = state.versions.at(-1)!;
  const previous = state.versions.at(-2);
  const history = state.audit.map((event) => ({
    sequence: event.sequence,
    action: actions[event.action],
    reason: reasons.get(event.reasonTag) ?? "Restricted",
    date: event.createdAtIso.slice(0, 10),
    revision: state.versions.findIndex((v) => v.id === event.summaryVersionId) + 1,
  }));
  function details() {
    const summary = parseSummary(latest.draft.raw);
    const evidence = latest.draft.request.wire.data.evidence;
    const claims = [
      { label: "Item type", claim: summary.kind },
      {
        label: "Recorded stage",
        claim: { text: summary.stage, evidence: summary.stageEvidence ?? [] },
      },
      ...summary.explanation.map((claim) => ({ label: "Explanation", claim })),
      ...roles.flatMap((role) => (summary[role] ?? []).map((claim) => ({ label: role, claim }))),
    ];
    return {
      stage: summary.stage,
      unknowns: summary.unknowns,
      claims: claims.map(({ label, claim }) => ({
        label,
        text: claim.text,
        sources: claim.evidence.map((pair) => {
          const e = evidence.find(
            (r) => r.documentVersionId === pair.documentVersionId && r.spanId === pair.spanId,
          );
          if (!e) throw Error("Missing evidence");
          return {
            locator: e.pageNumber === null ? e.sectionLabel : "Page " + e.pageNumber,
            excerpt: e.excerpt,
            start: e.charStart,
            end: e.charEnd,
            version: e.documentVersionId,
          };
        }),
      })),
    };
  }
  return {
    revision: info.revision,
    lock: info.lock,
    stale,
    blocked,
    blockers: info.report.blockers,
    status:
      state.status === "approved-simulation" && !info.approvalCurrent
        ? "approval-expired"
        : state.status,
    change: previous
      ? previous.hash === latest.hash
        ? "Same draft content, new review required"
        : "Draft or evidence changed"
      : null,
    history,
    details: hide ? null : details(),
  };
}
export type ReviewView = ReturnType<typeof reviewView>;
