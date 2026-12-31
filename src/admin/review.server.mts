import { z } from "zod";
import type { isReviewer } from "./reviewer.ts";
import type { ReviewDecisionRecord } from "../domain/records.ts";
import { digest } from "../drafting/schema.mts";
import { validateDraft, type Current } from "../drafting/validate.server.mts";

type Draft = Parameters<typeof validateDraft>[0];
export interface Authority {
  reviewerId: ReviewDecisionRecord["reviewerId"];
  allowed: Awaited<ReturnType<typeof isReviewer>>;
}
const base = { id: z.uuid(), lock: z.string().regex(/^[0-9a-f]{64}$/) };
const command = z.discriminatedUnion("action", [
  z.strictObject({
    ...base,
    action: z.literal("approve-simulation"),
    reason: z.literal("context-checked"),
  }),
  z.strictObject({
    ...base,
    action: z.literal("reject"),
    reason: z.enum(["unsupported", "wording"]),
  }),
  z.strictObject({
    ...base,
    action: z.literal("request_new_summary"),
    reason: z.enum(["clarity", "missing-source", "correction"]),
  }),
  z.strictObject({
    ...base,
    action: z.literal("withdraw"),
    reason: z.enum(["amount", "privacy", "misleading", "source-error"]),
  }),
]);
export type ReviewCommand = z.infer<typeof command>;
type Status = "pending_review" | "approved-simulation" | "rejected" | "regenerating" | "withdrawn";
type Version = { id: string; hash: string; draft: Draft };
type Event = Omit<ReviewDecisionRecord, "action"> & {
  action: ReviewCommand["action"] | "source-invalidated" | "replacement";
  sequence: number;
  revisionHash: string;
  requestHash: string;
  status: Status;
};
export interface Ledger {
  itemKey: string;
  versions: readonly Version[];
  audit: readonly Event[];
  status: Status;
}
const hashOf = (d: Draft) => digest([d.fingerprint, d.raw]);
function authorize(auth: Authority) {
  if (auth?.allowed !== true || !z.uuid().safeParse(auth.reviewerId).success)
    throw Error("Reviewer required");
}
export function openReview(id: string, draft: Draft): Ledger {
  return {
    itemKey: draft.request.wire.data.itemKey,
    versions: [{ id: z.uuid().parse(id), hash: hashOf(draft), draft: structuredClone(draft) }],
    audit: [],
    status: "pending_review",
  };
}
function lock(state: Ledger) {
  const v = state.versions.at(-1)!;
  return digest([state.itemKey, v.id, v.hash, state.status, state.audit.length]);
}
function check(state: Ledger, current: Current) {
  const v = state.versions.at(-1)!;
  if (v.hash !== hashOf(v.draft) || state.itemKey !== v.draft.request.wire.data.itemKey)
    throw Error("Damaged review");
  return validateDraft(v.draft, current);
}
export function inspectReview(state: Ledger, auth: Authority, current: Current) {
  authorize(auth);
  const report = check(state, current);
  return {
    lock: lock(state),
    status: state.status,
    revision: state.versions.length,
    report,
    approvalCurrent: state.status === "approved-simulation" && !report.blockers.length,
  };
}

function append(
  state: Ledger,
  status: Status,
  action: Event["action"],
  id: string,
  reviewerId: string,
  reasonTag: string,
  requestHash: string,
  at: string,
): Ledger {
  const v = state.versions.at(-1)!;
  const createdAtIso = z.iso.datetime().parse(at);
  if (
    state.audit.some((e) => e.id === id) ||
    Date.parse(at) < Date.parse(state.audit.at(-1)?.createdAtIso ?? at)
  )
    throw Error("Invalid audit sequence");
  const event: Event = {
    id: z.uuid().parse(id),
    summaryVersionId: v.id,
    revisionHash: v.hash,
    reviewerId,
    action,
    reasonTag,
    requestHash,
    createdAtIso,
    status,
    sequence: state.audit.length + 1,
  };
  return { ...state, status, audit: [...state.audit, event] };
}

/** Caller obtains authority and current evidence inside the same trusted transaction. */
export function review(
  state: Ledger,
  auth: Authority,
  current: Current,
  input: ReviewCommand,
  at: string,
): Ledger {
  authorize(auth);
  const c = command.parse(input);
  const requestHash = digest([auth.reviewerId, c]);
  const prior = state.audit.find((e) => e.id === c.id);
  if (prior) {
    if (prior.requestHash !== requestHash) throw Error("Request ID conflict");
    return state;
  }
  if (c.lock !== lock(state)) throw Error("Stale review");
  switch (c.action) {
    case "approve-simulation":
      if (state.status !== "pending_review" || check(state, current).blockers.length)
        throw Error("Approval blocked");
      return append(
        state,
        "approved-simulation",
        c.action,
        c.id,
        auth.reviewerId,
        c.reason,
        requestHash,
        at,
      );
    case "reject":
      if (state.status !== "pending_review") throw Error("Not pending");
      return append(state, "rejected", c.action, c.id, auth.reviewerId, c.reason, requestHash, at);
    case "request_new_summary":
      if (!["pending_review", "rejected", "withdrawn"].includes(state.status))
        throw Error("Cannot regenerate");
      return append(
        state,
        "regenerating",
        c.action,
        c.id,
        auth.reviewerId,
        c.reason,
        requestHash,
        at,
      );
    case "withdraw":
      if (state.status !== "approved-simulation") throw Error("Not approved");
      return append(state, "withdrawn", c.action, c.id, auth.reviewerId, c.reason, requestHash, at);
  }
}

// Trusted worker transitions. A source change fences pending regeneration too.
export function invalidate(
  state: Ledger,
  expected: string,
  id: string,
  reason: "source-loss" | "source-revision",
  at: string,
) {
  if (expected !== lock(state)) throw Error("Stale source event");
  return append(
    state,
    "withdrawn",
    "source-invalidated",
    id,
    "system",
    reason,
    digest([expected, reason]),
    at,
  );
}
export function replace(
  state: Ledger,
  expected: string,
  id: string,
  versionId: string,
  draft: Draft,
  current: Current,
  at: string,
) {
  if (expected !== lock(state) || state.status !== "regenerating") throw Error("Stale replacement");
  if (
    state.versions.some((v) => v.id === versionId) ||
    draft.request.wire.data.itemKey !== state.itemKey ||
    validateDraft(draft, current).blockers.length
  )
    throw Error("Replacement blocked");
  const next = {
    ...state,
    versions: [...state.versions, ...openReview(versionId, draft).versions],
  };
  return append(
    next,
    "pending_review",
    "replacement",
    id,
    "system",
    "new-version",
    digest([expected, versionId]),
    at,
  );
}
