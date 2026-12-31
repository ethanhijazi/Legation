import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { reviewFixture } from "./review.fixture.mts";
import { digest } from "../drafting/schema.mts";
import {
  review,
  invalidate,
  replace,
  inspectReview,
  openReview,
  type Ledger,
} from "./review.server.mts";
const at = "2000-01-01T00:00:00Z";

// Simulate transaction rollback and one writer per audit sequence.
function memory(initial: Ledger) {
  let stored = structuredClone(initial);
  return {
    read: () => structuredClone(stored),
    apply: (fn: (state: Ledger) => Ledger, fail = false) => {
      const before = stored;
      const next = fn(structuredClone(before));
      if (fail || stored !== before) throw Error("Transaction aborted");
      stored = structuredClone(next);
    },
  };
}
test("authorization is checked on inspect, write and exact replay", async () => {
  const { initial, approve, auth, current } = await reviewFixture();
  const c = approve(initial);
  const denied = { ...auth, allowed: false };
  const done = review(initial, auth, current, c, at);
  expect(() => inspectReview(done, denied, current)).toThrow(/Reviewer/);
  expect(() => review(done, denied, current, c, at)).toThrow(/Reviewer/);
  expect(() =>
    review(initial, auth, current, { ...c, ...{ reviewerId: randomUUID() } }, at),
  ).toThrow();
  expect(review(done, auth, current, c, at)).toBe(done);
  expect(() => review(done, { ...auth, reviewerId: randomUUID() }, current, c, at)).toThrow(
    /conflict/,
  );
  expect(initial.audit).toEqual([]);
});

test("same-version race commits once and aborted audit writes leave no state", async () => {
  const { initial, approve, auth, current } = await reviewFixture();
  const store = memory(initial);
  const c = approve(initial);
  const accept = (s: Ledger) => review(s, auth, current, c, at);
  expect(() => store.apply(accept, true)).toThrow(/aborted/);
  expect(store.read()).toEqual(initial);
  expect(() =>
    store.apply((s) => {
      store.apply(accept);
      return review(
        s,
        auth,
        current,
        { ...c, id: randomUUID(), action: "reject", reason: "wording" },
        at,
      );
    }),
  ).toThrow(/aborted/);
  store.apply(accept);
  expect(store.read().audit).toHaveLength(1);
  expect(() =>
    store.apply((s) => review(s, auth, current, { ...c, id: randomUUID() }, at)),
  ).toThrow(/Stale/);
});

test("authorized approval cannot bypass current blockers or source expiry", async () => {
  const { initial, approve, auth, current, flow, draft, inspect } = await reviewFixture();
  const bad = { ...draft, raw: draft.raw.replace("a cap of $300", "a payment of $300") };
  const state = openReview(randomUUID(), bad);
  const ctx = { ...current, revisionHash: digest([bad.fingerprint, bad.raw]) };
  expect(() => review(state, auth, ctx, approve(state), at)).toThrow(/blocked/);
  const c = approve(initial);
  const done = review(initial, auth, current, c, at);
  flow.pipeline.advance(100);
  expect(inspect(done).approvalCurrent).toBe(false);
  expect(() => review(initial, auth, current, c, at)).toThrow(/blocked/);
});

test("rejection and regeneration preserve original versions and fence late responses", async () => {
  const { initial, approve, auth, current, inspect, draft } = await reviewFixture();
  const c = approve(initial);
  const rejected = review(
    initial,
    auth,
    current,
    { ...c, action: "reject", reason: "unsupported" },
    at,
  );
  const waiting = review(
    rejected,
    auth,
    current,
    { ...approve(rejected), action: "request_new_summary", reason: "clarity" },
    at,
  );
  const token = inspect(waiting).lock;
  const deliver = (state: Ledger) =>
    replace(state, token, randomUUID(), randomUUID(), draft, current, at);
  expect(() =>
    replace(waiting, token, randomUUID(), randomUUID(), { ...draft, raw: "{" }, current, at),
  ).toThrow(/blocked/);
  const next = deliver(waiting);
  expect(next.versions).toHaveLength(2);
  expect(next.versions[0]).toEqual(initial.versions[0]);
  expect(inspect(next).approvalCurrent).toBe(false);
  expect(() => deliver(next)).toThrow(/Stale/);
  expect(() => deliver(invalidate(waiting, token, randomUUID(), "source-revision", at))).toThrow(
    /Stale/,
  );
  expect(() => review(next, auth, current, { ...c, id: randomUUID() }, at)).toThrow(/Stale/);
});

test("corrections and source loss withdraw the simulation and require fresh review", async () => {
  const { initial, approve, auth, current, inspect, draft } = await reviewFixture();
  const c = approve(initial);
  const done = review(initial, auth, current, c, at);
  for (const withdrawn of [
    review(done, auth, current, { ...approve(done), action: "withdraw", reason: "amount" }, at),
    invalidate(done, inspect(done).lock, randomUUID(), "source-loss", at),
  ]) {
    expect(review(withdrawn, auth, current, c, at)).toBe(withdrawn);
    expect(inspect(withdrawn).approvalCurrent).toBe(false);
    const waiting = review(
      withdrawn,
      auth,
      current,
      { ...approve(withdrawn), action: "request_new_summary", reason: "correction" },
      at,
    );
    const next = replace(
      waiting,
      inspect(waiting).lock,
      randomUUID(),
      randomUUID(),
      draft,
      current,
      at,
    );
    expect(next.status).toBe("pending_review");
    const fresh = review(next, auth, current, approve(next), at);
    expect(fresh.audit.map((e) => e.sequence)).toEqual([1, 2, 3, 4, 5]);
    expect(fresh.audit[0]!.summaryVersionId).not.toBe(fresh.audit[4]!.summaryVersionId);
  }
});
