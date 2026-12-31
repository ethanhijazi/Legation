import { expect, test } from "vitest";
import { assembleSyntheticDecision, fixtureParts } from "./decision.fixture.mts";
import { setup, rehearsal, type Events } from "./workflow.fixture.mts";
const amended = { type: "adopted", motion: "Synthetic cap of $300 as amended." } as const;
const change = { type: "amendment", cap: "$300" } as const;
const approved = { type: "final", state: "approved" } as const;
const dissent = { type: "vote", member: "Lee", choice: "no" } as const;

test("one split result preserves proposal, amendment, motion and only explicit votes", () => {
  const result = setup(
    [],
    [
      change,
      amended,
      dissent,
      { type: "vote", member: "Kim", choice: "abstain" },
      { type: "attendance", member: "Pat", status: "absent" },
      { type: "tally", yes: 2, no: 1 },
    ],
  ).run();
  expect(result.proposal.title.text).toContain("$400");
  expect(result).toMatchObject({
    decision: "approved",
    adoptedMotion: amended.motion,
    recordedIn: fixtureParts[1],
    issues: [],
    tally: { yes: 2, no: 1 },
  });
  expect(result.individualVotes).toEqual({ Lee: "no", Kim: "abstain" });
  const record = result.records[1]!;
  for (const [i, e] of record.events.entries())
    expect(e.ref).toMatchObject({
      documentVersionId: record.documentVersionId,
      sha256: record.sha256,
      sectionLabel: "Table " + (i + 1),
    });
});

test("conflicting records retain both cited events and suppress the disposition", () => {
  const r = setup([approved], [{ type: "final", state: "rejected" }]).run();
  expect(r.decision).toBeNull();
  expect(r.records.map((p) => p.events[0]!.ref.excerpt)).toEqual([
    expect.stringContaining('"approved"'),
    expect.stringContaining('"rejected"'),
  ]);
});

test("draft, silence, hearing and no action stay distinct", () => {
  const draft = setup([approved], [], "action/1", "draft").run();
  expect(draft.decision).toBeNull();
  expect(draft.issues).toContain("provisional");
  expect(setup([]).run().decision).toBeNull();
  expect(setup([{ type: "hearing_held" }]).run().decision).toBeNull();
  expect(setup([{ type: "final", state: "no_action" }]).run().decision).toBe("no_action");
  const bare = setup([approved, { type: "attendance", member: "Lee", status: "present" }]).run();
  expect(bare).toMatchObject({ decision: "approved", individualVotes: null, adoptedMotion: null });
});

test("consent requires exact inclusion with no removal", () => {
  const consent = { type: "consent", members: ["consent/2"] } satisfies Events[number];
  expect(setup([consent], [], "consent/2").run().decision).toBe("approved");
  expect(setup([consent], [], "consent/1").run().decision).toBeNull();
  expect(setup([{ type: "pulled" }, consent], [], "consent/2").run().decision).toBeNull();
});

test("unlinked changes, votes and contradictions never resolve", () => {
  const vectors: [Events, Events][] = [
    [[change], []],
    [[amended], []],
    [[change], [amended]],
    [[approved], [approved]],
    [[approved], [dissent]],
    [[approved, dissent, dissent], []],
    [[approved, dissent, { type: "attendance", member: "Lee", status: "absent" }], []],
    [[approved, dissent, { type: "tally", yes: 3, no: 0 }], []],
    [[approved, { type: "unclear" }], []],
  ];
  for (const [a, b] of vectors)
    expect(setup(a, b).run()).toMatchObject({
      decision: null,
      individualVotes: null,
      tally: null,
      adoptedMotion: null,
    });
});

test("rejects dropped, relabelled, stale or manufactured evidence", () => {
  const { sources, run, inventory, agendas } = setup([approved], [dissent]);
  const s = sources[0]!;
  const original = s.record;
  for (const patch of [
    { events: [] },
    { events: [{ ...dissent, inferred: true }] },
    { authority: "draft" },
    { authority: "opinion" },
    { item: "consent/1" },
    { version: sources[1]!.record.version },
    { meeting: fixtureParts[1] },
  ]) {
    s.record = Object.assign({}, original, patch);
    expect(run).toThrow();
  }
  s.record = original;
  expect(() => assembleSyntheticDecision(inventory, agendas, "action/1", [s])).toThrow();
  s.binding.expectedExtractionHash = "0".repeat(64);
  expect(run).toThrow(/Stale/);
  inventory.rows = inventory.rows.slice(1);
  expect(run).toThrow(/Incomplete/);
});

test("a silent provisional part cannot certify the other part or lose its status", () => {
  const r = setup([], [approved], "action/1", "draft").run();
  expect(r.issues).toContain("provisional");
  expect(r.decision).toBeNull();
  expect(r.timeline.map((e) => e.type)).toEqual(["scheduled", "final"]);
});
test("a vote can never determine a disposition or move from an amendment", () => {
  const cases: Events[] = [
    [change, dissent, amended],
    [{ type: "tally", yes: 5, no: 0 }],
    [approved, { type: "tally", yes: 0, no: 2 }],
    [
      approved,
      { type: "tally", yes: 4, no: 1 },
      { type: "attendance", member: "Pat", status: "absent" },
    ],
    [{ type: "final", state: "no_action" }, dissent],
  ];
  for (const events of cases)
    expect(setup(events).run()).toMatchObject({
      decision: null,
      individualVotes: null,
      tally: null,
    });
});
test("explicit procedural dispositions never supply adopted language", () => {
  for (const state of ["deferred", "withdrawn", "rejected"] as const) {
    const result = setup([{ type: "final", state }]).run();
    expect(result).toMatchObject({
      decision: state,
      adoptedMotion: null,
      recordedIn: fixtureParts[0],
    });
  }
});
test("revised streams, missing part and a relabelled canonical agenda fail closed", () => {
  const { inventory, run, agendas, sources } = setup([approved]);
  expect(() =>
    assembleSyntheticDecision(inventory, agendas, "action/1", [sources[0]!, sources[0]!]),
  ).toThrow(/split/);
  const first = agendas[0]!;
  const title = first.parsed.items[0]!.title;
  title.text = "Changed proposal";
  expect(run).toThrow(/mismatch/);
  inventory.rows = inventory.rows.map((r) => ({ ...r, supersedes_id: r.id }));
  expect(run).toThrow(/unrevised/);
});

test("offline stage receipts resolve through the existing split decision assembler", async () => {
  const { pipeline, work, key, next, inspect, artifacts } = rehearsal(setup([], [change, amended]));
  pipeline.observe(work.meetingId, 1, key, 0, true);
  for (let i = 0; i < 5; i++) {
    expect(inspect().fresh).toBe(false);
    expect(await next()).toBe("committed");
  }
  const result = inspect();
  expect(result.fresh).toBe(true);
  expect(result.receipts.map((r) => r.stage)).toEqual([
    "archive",
    "extract",
    "bind",
    "reconcile",
    "decision",
  ]);
  expect(JSON.parse(artifacts.get(result.receipts[4]!.artifactHash)!)).toMatchObject({
    decision: "approved",
    adoptedMotion: amended.motion,
    synthetic: true,
  });
  expect(await next()).toBe("complete");
  expect(pipeline.attempts()).toHaveLength(5);
});
test("missing prior artifact or unresolved decision prevents completion despite source check", async () => {
  for (const missing of [false, true]) {
    const { pipeline, work, key, next, inspect, artifacts } = rehearsal(
      setup([approved], [approved]),
    );
    pipeline.observe(work.meetingId, 1, key, 0, true);
    for (let i = 0; i < 4; i++) expect(await next()).toBe("committed");
    if (missing) artifacts.clear();
    expect(await next()).toBe("failed");
    expect(pipeline.attempts().at(-1)!.reason).toBe(missing ? "missing" : "review");
    expect(inspect()).toMatchObject({ fresh: false, blocked: true, stage: "decision" });
  }
});
