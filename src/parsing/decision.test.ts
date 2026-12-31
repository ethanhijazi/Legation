import {
  MemoryPipeline,
  StageError,
  fingerprint,
  type Work,
  type Stage,
  type StageInput,
  type Ports,
  type Receipt,
} from "../jobs/pipeline.mts";
import { itemParserVersion } from "./items.mts";
import { planAgendaGroup } from "./reconcile.mts";
import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import {
  verifyInventoryReadback,
  planInventory,
  type ArchiveInventory,
} from "../documents/reconcile.mts";
import { bindExtraction, extractionHash } from "../extraction/binding.mts";
import { parserVersion, extract } from "../extraction/extract.mts";
import { pdf, version } from "../extraction/synthetic.fixture.mts";
import { parseAgenda } from "./agenda.mts";
import {
  assembleSyntheticDecision,
  fixtureAgenda,
  fixtureMinutesBytes,
  fixtureParts,
  type FixtureMinutes,
} from "./decision.fixture.mts";

type Events = FixtureMinutes["events"];
function setup(
  first: Events,
  second: Events = [],
  item: FixtureMinutes["item"] = "action/1",
  authority: FixtureMinutes["authority"] = "approved_minutes",
) {
  const objects = new Map<string, Buffer>();
  const heads: ArchiveInventory["heads"][number][] = [];
  const id = (n: number) => "00000000-0000-4000-8000-00000000000" + n;
  const meetings = fixtureParts.map((external_id, i) => ({
    external_id,
    source_id: "granicus-view-1",
    id: id(i + 1),
  }));
  function add(bytes: Buffer, kind: "agenda" | "minutes", i: number, uuid: string) {
    const v = { ...version(bytes, kind, 900001 + i), id: uuid };
    const prefix = createHash("sha256")
      .update(v.meeting + "/" + kind)
      .digest("hex");
    objects.set("versions/" + prefix + "/first.json", Buffer.from(JSON.stringify(v)));
    objects.set(v.objectPath, bytes);
    heads.push({ meeting: v.meeting, kind, expectedHead: v.id });
    const extraction = extract(v, bytes);
    return {
      v,
      binding: {
        meeting: v.meeting,
        kind,
        extraction,
        expectedExtractionHash: extractionHash(extraction),
      },
    };
  }
  const agendas = fixtureParts.map((_, i) => {
    const { v, binding } = add(pdf(fixtureAgenda), "agenda", i, id(3 + i));
    return { ...binding, parsed: parseAgenda(v, binding.extraction) };
  });
  const sources = fixtureParts.map((meeting, i) => {
    const record: FixtureMinutes = {
      meeting,
      item,
      authority: i ? "approved_minutes" : authority,
      version: id(5 + i),
      events: i ? second : first,
    };
    const { binding } = add(fixtureMinutesBytes(record), "minutes", i, record.version);
    return { record, binding };
  });
  const inventory: ArchiveInventory = { objects, meetings, heads, rows: [] };
  inventory.rows = planInventory(inventory).pending.map((row) => ({
    ...row,
    object_path: "sha256/" + row.sha256,
  }));
  const run = () => assembleSyntheticDecision(inventory, agendas, item, sources);
  return { run, inventory, agendas, sources };
}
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

// Exercise the same closed fixture through the five worker ports. Hashes model
// immutable artifact references. No queues, persistence or worker SDK.
function rehearsal(fixture: ReturnType<typeof setup>) {
  const { inventory, agendas, sources } = fixture;
  const inputs = [...agendas, ...sources.map((s) => s.binding)];
  const work: Work = {
    meetingId: inventory.meetings[0]!.id,
    sourceId: "granicus-view-1",
    textParser: parserVersion,
    itemParser: itemParserVersion,
    policyVersion: "synthetic-action-1/v1",
    documents: inputs.map((i) => {
      const row = inventory.rows.find((r) => r.id === i.extraction.documentVersionId)!;
      return {
        meetingId: row.meeting_id,
        id: row.id,
        kind: i.kind,
        sha256: row.sha256,
        extractionHash: i.expectedExtractionHash,
      };
    }),
  };
  const key = fingerprint(work);
  const artifacts = new Map<string, string>();
  const hash = (s: string) => createHash("sha256").update(s).digest("hex");
  function save<S extends Stage>(stage: S, input: StageInput<S>, value: unknown): Receipt<S> {
    if (fingerprint(input.work) !== key) throw new StageError("invalid");
    const encoded = JSON.stringify(value);
    const artifactHash = hash(encoded);
    artifacts.set(artifactHash, encoded);
    return { stage, jobKey: input.jobKey, artifactHash };
  }
  function requirePrior(ref: Receipt<Stage>, expected: unknown) {
    const artifact = artifacts.get(ref.artifactHash);
    if (!artifact) throw new StageError("missing");
    if (hash(artifact) !== ref.artifactHash || artifact !== JSON.stringify(expected))
      throw new StageError("invalid");
  }
  const readback = () => verifyInventoryReadback(inventory);
  const extracted = () => inputs.map((i) => extractionHash(i.extraction));
  const bound = () => inputs.map((i) => bindExtraction(inventory, i).version.id);
  const reconcile = () =>
    planAgendaGroup(inventory, { canonical: fixtureParts[0], parts: fixtureParts }, agendas);
  const ports: Ports = {
    archive: async (i) => save("archive", i, readback()),
    extract: async (i) => {
      requirePrior(i.previous, readback());
      if (
        inputs.some(
          (input) =>
            input.extraction.status !== "extracted" ||
            input.extraction.parserVersion !== i.work.textParser ||
            extractionHash(input.extraction) !== input.expectedExtractionHash,
        )
      )
        throw new StageError("review");
      return save("extract", i, extracted());
    },
    bind: async (i) => {
      requirePrior(i.previous, extracted());
      return save("bind", i, bound());
    },
    reconcile: async (i) => {
      requirePrior(i.previous, bound());
      return save("reconcile", i, reconcile());
    },
    decision: async (i) => {
      requirePrior(i.previous, reconcile());
      const result = fixture.run();
      if (result.issues.length || !result.decision) throw new StageError("review");
      return save("decision", i, result);
    },
  };
  const pipeline = new MemoryPipeline({
    concurrency: 1,
    maxAttempts: 2,
    leaseMs: 50,
    backoffMs: 2,
    freshnessMs: 100,
  });
  pipeline.select(work, 1);
  const next = () => pipeline.next(work.meetingId, 1, ports);
  const inspect = () => pipeline.inspect(work.meetingId);
  return { pipeline, work, key, next, inspect, artifacts };
}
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
