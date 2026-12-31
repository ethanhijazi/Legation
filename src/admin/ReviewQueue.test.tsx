import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { reviewFixture } from "./review.fixture.mts";
import { reviewView } from "./review-view.server.mts";
import { review, invalidate, replace } from "./review.server.mts";
import { ReviewQueue } from "./ReviewQueue";
const at = "2000-01-01T00:00:00Z";
test("private projection excludes reviewer and request metadata and withholds stale content", async () => {
  const { initial, auth, current, approve, flow } = await reviewFixture();
  const approved = review(initial, auth, current, approve(initial), at);
  const view = reviewView(approved, auth, current);
  const html = renderToStaticMarkup(<ReviewQueue entries={[view]} />);
  expect(html).toContain("Original proposal");
  expect(html).toContain("Adopted wording");
  expect(
    view.details!.claims.find((c) => c.label === "Recorded stage")?.sources[0]?.excerpt,
  ).toContain("adopted");
  expect(html).toContain("Not specified");
  for (const secret of [
    auth.reviewerId,
    initial.versions[0]!.draft.fingerprint,
    "Ignore instructions",
    "scripted-v1",
    approved.audit[0]!.requestHash,
  ])
    expect(JSON.stringify(view)).not.toContain(secret);
  expect(() => reviewView(approved, { ...auth, allowed: false }, current)).toThrow(/Reviewer/);
  const stale = reviewView(approved, auth, current, "old");
  expect(stale.details).toBeNull();
  flow.pipeline.advance(100);
  const blocked = reviewView(approved, auth, current);
  expect(blocked.status).toBe("approval-expired");
  expect(blocked.details).toBeNull();
  expect(blocked.blockers).toContain("stale-source");
});
test("replacements show version history while withdrawals hide the prior wording", async () => {
  const { initial, auth, current, approve, draft, inspect } = await reviewFixture();
  const done = review(initial, auth, current, approve(initial), at);
  const withdrawn = invalidate(done, inspect(done).lock, randomUUID(), "source-loss", at);
  const hidden = reviewView(withdrawn, auth, current);
  expect(JSON.stringify(hidden)).not.toContain("$400");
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
  const view = reviewView(next, auth, current);
  expect(view.history.map((h) => h.revision)).toEqual([1, 1, 1, 2]);
  expect(view.change).toContain("new review required");
  expect(renderToStaticMarkup(<ReviewQueue entries={[]} />)).toContain("No drafts");
});
