// Build a finite walkthrough with the real fixture ports. Only display projections leave Node.
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { readerFixture } from "../src/reader/reader.fixture.mts";
import { project, type Candidate } from "../src/reader/projection.server.mts";
import { reviewView } from "../src/admin/review-view.server.mts";
import {
  openReview,
  review,
  replace,
  inspectReview,
  type Ledger,
} from "../src/admin/review.server.mts";
import { answer } from "../src/drafting/summary.fixture.mts";
import { ScriptedClient, mockWorker } from "../src/drafting/draft.server.mts";
import { digest } from "../src/drafting/schema.mts";

export async function walkthrough() {
  const { row, release, f } = await readerFixture();
  const { current, auth, draft } = f;
  const at = "2000-01-02T00:00:00Z";
  const visible = project([row]);
  const id = visible.items[0]!.id;
  const wrong = await mockWorker(
    new ScriptedClient((w) => {
      const d = answer(w);
      d.approvedAmount![0]!.text = "The court approved a cap of $900 as amended.";
      return JSON.stringify(d);
    }),
  )(f.decision, f.receipt);
  const bad = { ...current, revisionHash: digest([wrong.fingerprint, wrong.raw]) };
  const blocked = openReview(randomUUID(), wrong);
  const command = (s: Ledger, ctx = current) => ({
    id: randomUUID(),
    lock: inspectReview(s, auth, ctx).lock,
  });
  assert.throws(
    () =>
      review(
        blocked,
        auth,
        bad,
        { ...command(blocked, bad), action: "approve-simulation", reason: "context-checked" },
        at,
      ),
    /blocked/,
  );
  function correct(s: Ledger, ctx = current) {
    const pending = review(
      s,
      auth,
      ctx,
      { ...command(s, ctx), action: "request_new_summary", reason: "correction" },
      at,
    );
    return replace(pending, command(pending).lock, randomUUID(), randomUUID(), draft, current, at);
  }
  function approve(s: Ledger, correctedOn: string | null) {
    const c = f.approve(s);
    return {
      ledger: review(s, auth, current, c, at),
      release: { ...release, approvalId: c.id, versionId: s.versions.at(-1)!.id, correctedOn },
    };
  }
  const fixed = correct(blocked, bad);
  const accepted = approve(fixed, null);
  const withdrawn = review(
    accepted.ledger,
    auth,
    current,
    { ...command(accepted.ledger), action: "withdraw", reason: "amount" },
    at,
  );
  const removed = { ...accepted.release, status: "fixture-withdrawn" as const };
  const replacement = correct(withdrawn);
  const restored = approve(replacement, "2000-01-02");
  function frame(ledger: Ledger, marker: Candidate["release"], ctx = current) {
    const { availability, items, withdrawnId } = project(
      [{ ledger, current: ctx, release: marker }],
      "ready",
      id,
    );
    assert.equal(availability, "ready");
    const view = reviewView(ledger, auth, ctx);
    return {
      catalog: { availability, items, withdrawnId },
      view: { ...view, lock: "demo-" + view.history.length },
    };
  }
  const steps = [
    frame(blocked, null, bad),
    frame(fixed, null),
    frame(accepted.ledger, accepted.release),
    frame(withdrawn, removed),
    frame(replacement, removed),
    frame(restored.ledger, restored.release),
  ];
  assert.deepEqual(
    steps.map((s) => s.catalog.items.length),
    [0, 0, 1, 0, 0, 1],
  );
  assert.equal(steps[3]!.catalog.withdrawnId, id);
  assert(steps[0]!.view.blockers.includes("unsupported-approvedAmount"));
  return { id, start: { availability: visible.availability, items: visible.items }, steps };
}
