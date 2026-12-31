import { randomUUID } from "node:crypto";
import { test, expect } from "vitest";
import { invalidate, review } from "../admin/review.server.mts";
import { project } from "./projection.server.mts";
import { readerFixture } from "./reader.fixture.mts";
import { directory, meetings } from "./catalog.mts";
const at = "2000-01-02T00:00:00Z";
test("one allowlist feeds direct, search, metadata and meeting reads", async () => {
  const { row, f, release } = await readerFixture();
  const visible = project([row]);
  const item = visible.items[0]!;
  expect(item.parts).toBe(2);
  expect(item.timeline.map((e) => e.type)).toEqual(["scheduled", "amendment", "adopted"]);
  expect(item.claims.find((c) => c.label === "motion")!.evidence[0]!.label).toContain("part 2");
  const direct = project([row], "ready", item.id);
  expect(direct.detail).toEqual(
    directory(visible.items, new URLSearchParams("q=synthetic&stage=approved")).items[0],
  );
  expect(direct.metadata.title).toContain(item.title);
  expect(meetings(visible.items)[0]!.items).toEqual([item]);
  const json = JSON.stringify(direct);
  for (const hidden of [
    f.auth.reviewerId,
    release.versionId,
    release.revisionHash,
    release.approvalId,
    release.itemKey,
    "Ignore instructions",
    "scripted-v1",
    "object_path",
    "documentVersionId",
    ...f.current.sources[0].rows.map((r) => r.id),
  ])
    expect(json).not.toContain(hidden);
  expect(
    project([{ ...row, release: { ...release, correctedOn: "2000-01-02" } }]).items[0]!.id,
  ).toBe(item.id);
});
test("no receipt, rejected, stale, superseded, damaged and withdrawn all lose visibility", async () => {
  const { row, f, release } = await readerFixture();
  const before = project([row]);
  const id = before.items[0]!.id;
  const rejected = review(
    f.initial,
    f.auth,
    f.current,
    { ...f.approve(f.initial), action: "reject", reason: "wording" },
    at,
  );
  const withdrawn = invalidate(
    row.ledger,
    f.inspect(row.ledger).lock,
    randomUUID(),
    "source-revision",
    at,
  );
  for (const change of [
    { ledger: f.initial },
    { ledger: rejected },
    { ledger: withdrawn },
    { release: null },
    { release: { ...release, versionId: randomUUID() } },
    { current: { ...row.current, revisionHash: "wrong" } },
  ]) {
    const after = project([{ ...row, ...change }], "ready", id);
    expect(after).toMatchObject({
      items: [],
      detail: null,
      withdrawn: false,
      cacheControl: "private, no-store",
    });
    expect(after.revision).not.toBe(before.revision);
    expect(JSON.stringify(after)).not.toContain("$400");
    expect(directory(after.items, new URLSearchParams("q=cap")).total).toBe(0);
  }
  const gone = {
    ...row,
    ledger: withdrawn,
    release: { ...release, status: "fixture-withdrawn" as const },
  };
  expect(project([gone], "ready", id)).toMatchObject({ withdrawn: true, items: [], detail: null });
  expect(project([gone, row], "ready", id)).toMatchObject({
    availability: "error",
    detail: null,
    items: [],
  });
  expect(project([gone], "ready", "unknown").withdrawn).toBe(false);
  f.flow.pipeline.advance(100);
  expect(project([row], "ready", id).detail).toBeNull();
});
test("unavailable coverage never falls back to cached copies", async () => {
  const { row } = await readerFixture();
  for (const availability of ["stale", "error"] as const)
    expect(project([row], availability)).toMatchObject({ items: [], availability });
  expect(project([row, row])).toMatchObject({ items: [], availability: "error" });
});
test("ordered pagination retains routine items, validates filters and groups splits once", async () => {
  const { row } = await readerFixture();
  const seed = project([row]).items[0]!;
  const samples = Array.from({ length: 13 }, (_, index) => ({
    ...seed,
    id: "item-" + index,
    ordinal: index + 1,
    kind: index === 4 ? ("consent_routine" as const) : seed.kind,
  })).reverse();
  expect(directory(samples, new URLSearchParams("page=2")).items.map((i) => i.ordinal)).toEqual([
    11, 12, 13,
  ]);
  expect(directory(samples, new URLSearchParams("kind=consent_routine")).total).toBe(1);
  expect(meetings(samples)).toHaveLength(1);
  expect(meetings(samples)[0]!.items[0]!.ordinal).toBe(1);
  for (const value of [
    "q=x&q=y",
    "page=0",
    "date=2000-02-31",
    "stage=draft",
    "private=true",
    "kind=secret",
    "q=" + "z".repeat(101),
  ])
    expect(() => directory(samples, new URLSearchParams(value))).toThrow();
});
