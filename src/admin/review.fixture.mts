import { randomUUID } from "node:crypto";
import { example, answer } from "../drafting/summary.fixture.mts";
import { mockWorker, ScriptedClient } from "../drafting/draft.server.mts";
import { digest } from "../drafting/schema.mts";
import type { Current } from "../drafting/validate.server.mts";
import { openReview, inspectReview, type Ledger } from "./review.server.mts";

export async function reviewFixture() {
  const { fixture, flow, decision, receipt } = await example();
  const draft = await mockWorker(new ScriptedClient((w) => JSON.stringify(answer(w))))(
    decision,
    receipt,
  );
  const current: Current = {
    sources: [fixture.inventory, fixture.agendas, "action/1", fixture.sources],
    pipeline: flow.pipeline,
    revisionHash: digest([draft.fingerprint, draft.raw]),
  };
  const auth = { allowed: true, reviewerId: randomUUID() };
  const initial = openReview(randomUUID(), draft);
  const inspect = (s: Ledger) => inspectReview(s, auth, current);
  const approve = (s: Ledger) => ({
    id: randomUUID(),
    lock: inspect(s).lock,
    action: "approve-simulation" as const,
    reason: "context-checked" as const,
  });
  return { initial, auth, current, inspect, approve, draft, flow, decision, receipt };
}
