import { expect, test } from "vitest";
import { reviewFixture } from "../admin/review.fixture.mts";
import { review } from "../admin/review.server.mts";
import { mockWorker, ScriptedClient, mockAttemptLimit } from "../drafting/draft.server.mts";
import { answer, example } from "../drafting/summary.fixture.mts";
import { rehearsal, setup } from "../parsing/workflow.fixture.mts";
import { healthSnapshot } from "./health.mts";

test("failed archive cannot report fresh coverage despite successful source observation", async () => {
  const fixture = setup([]);
  const { pipeline, work, key, next } = rehearsal(fixture);
  pipeline.observe(work.meetingId, 1, key, 0, true);
  fixture.inventory.objects = new Map();
  expect(await next()).toBe("failed");
  const inputs = {
    pipeline,
    meetingIds: [work.meetingId, work.meetingId],
    reviews: [],
    client: { calls: 0 },
    paused: false,
  };
  const snapshot = healthSnapshot(inputs);
  expect(snapshot.coverage).toEqual({ total: 1, stale: 1, fresh: false });
  expect(snapshot.failures.archive).toBe(1);
  expect(snapshot.lastSuccessfulPipeline).toBeNull();
  expect(snapshot.lastAttempt).not.toBeNull();
  expect(snapshot.holds).toContain("stage-blocked");
  expect(healthSnapshot({ ...inputs, meetingIds: [] }).coverage.fresh).toBe(false);
});

test("projection counts pending items and exposes no ledger, identity or source details", async () => {
  const f = await reviewFixture();
  const done = review(f.initial, f.auth, f.current, f.approve(f.initial), "2000-01-02T00:00:00Z");
  const inputs = {
    pipeline: f.flow.pipeline,
    meetingIds: [f.flow.work.meetingId],
    reviews: [f.initial],
    client: { calls: 0 },
    paused: true,
  };
  const before = inputs.pipeline.attempts();
  const snapshot = healthSnapshot(inputs);
  expect(snapshot.pendingReviews).toBe(1);
  expect(snapshot.holds).toEqual(["operator-pause"]);
  expect(snapshot.coverage.fresh).toBe(true);
  expect(inputs.pipeline.attempts()).toEqual(before);
  for (const secret of [
    f.auth.reviewerId,
    f.initial.itemKey,
    f.draft.fingerprint,
    f.flow.work.meetingId,
    before[0]!.id,
    "$400",
    "cost",
    "spend",
    "price",
  ])
    expect(JSON.stringify(snapshot)).not.toContain(secret);
  inputs.pipeline.advance(100);
  const after = healthSnapshot({ ...inputs, reviews: [done], paused: false });
  expect(after.pendingReviews).toBe(0);
  expect(after.coverage.fresh).toBe(false);
  expect(after.lastSuccessfulPipeline).toBe(snapshot.lastSuccessfulPipeline);
  expect(after.holds).toEqual(["stale-or-incomplete"]);
});

test("mock warnings track real scripted calls including cache reuse and exhaustion", async () => {
  const { flow, decision, receipt } = await example();
  const client = new ScriptedClient((w) => JSON.stringify(answer(w)));
  const run = mockWorker(client);
  const read = () =>
    healthSnapshot({
      pipeline: flow.pipeline,
      meetingIds: [flow.work.meetingId],
      reviews: [],
      client,
      paused: false,
      warnAt: 2,
    });
  const call = (i: number) =>
    run(decision, { ...receipt, jobKey: i.toString(16).padStart(64, "0") });
  await call(0);
  await call(0);
  expect(read().mockAttempts).toMatchObject({ used: 1, warning: false });
  await call(1);
  expect(read().mockAttempts.warning).toBe(true);
  for (let i = 2; i < mockAttemptLimit; i++) await call(i);
  await expect(call(mockAttemptLimit)).rejects.toThrow(/budget/);
  expect(read().holds).toContain("mock-budget-exhausted");
  expect(read().mockAttempts.used).toBe(mockAttemptLimit);
});
