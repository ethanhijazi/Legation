import { expect, test } from "vitest";
import {
  MemoryPipeline,
  StageError,
  fingerprint,
  type Work,
  type Ports,
  type Receipt,
  type Stage,
} from "./pipeline.mts";

const meetingId = "00000000-0000-4000-8000-000000000001";
const limits = { concurrency: 1, maxAttempts: 2, leaseMs: 10, backoffMs: 2, freshnessMs: 30 };
function spec(): Work {
  return {
    meetingId,
    sourceId: "granicus-view-1",
    textParser: "v1",
    itemParser: "v2",
    policyVersion: "synthetic/v1",
    documents: (["agenda", "minutes"] as const).map((kind, i) => ({
      meetingId,
      kind,
      id: meetingId.slice(0, -1) + (i + 3),
      sha256: "a".repeat(64),
      extractionHash: "b".repeat(64),
    })),
  };
}
function port<S extends Stage>(stage: S) {
  return async ({ jobKey }: { jobKey: string }): Promise<Receipt<S>> => ({
    stage,
    jobKey,
    artifactHash: "d".repeat(64),
  });
}
const ports: Ports = {
  archive: port("archive"),
  extract: port("extract"),
  bind: port("bind"),
  reconcile: port("reconcile"),
  decision: port("decision"),
};
function setup() {
  const q = new MemoryPipeline(limits);
  const work = spec();
  const key = q.select(work, 1);
  const next = (p: Ports = ports) => q.next(meetingId, 1, p);
  const inspect = () => q.inspect(meetingId);
  return { q, work, key, next, inspect };
}
function paused() {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    release,
    slow: {
      ...ports,
      archive: async (input: Parameters<Ports["archive"]>[0]) => {
        await gate;
        return ports.archive(input);
      },
    },
  };
}

test("duplicate triggers and overlapping leases cannot advance twice", async () => {
  const { q, next, work, key, inspect } = setup();
  const { release, slow } = paused();
  const old = next(slow);
  work.documents.reverse();
  expect(q.select(work, 1)).toBe(key);
  expect(await next()).toBe("wait");
  q.advance(10);
  expect(await next()).toBe("wait");
  q.advance(12);
  expect(await next()).toBe("committed");
  release();
  expect(await old).toBe("stale");
  expect(inspect().stage).toBe("extract");
  expect(q.attempts().map((a) => [a.attempt, a.reason])).toEqual([
    [1, "expired"],
    [2, null],
  ]);
});

test("a failed middle stage resumes with the same key and previous evidence", async () => {
  const { q, next, inspect } = setup();
  await next();
  await next();
  const prior = inspect().receipts;
  expect(
    await next({
      ...ports,
      bind: async () => {
        throw new StageError("transient");
      },
    }),
  ).toBe("retry");
  expect(inspect().receipts).toEqual(prior);
  q.advance(2);
  const result = await next({
    ...ports,
    bind: async (input) => {
      expect(input.previous).toEqual(prior[1]);
      expect(input.jobKey).toBe(q.attempts()[2]!.job_key);
      return ports.bind(input);
    },
  });
  expect(result).toBe("committed");
  expect(inspect().stage).toBe("reconcile");
  expect(q.attempts().map((a) => a.stage)).toEqual(["archive", "extract", "bind", "bind"]);
});

test("retry exhaustion, missing inputs, review and invalid receipts fail closed", async () => {
  for (const reason of ["transient", "missing", "review", "invalid", "unexpected"] as const) {
    const { q, next, inspect, work } = setup();
    const broken: Ports = {
      ...ports,
      archive: async (input) => {
        if (reason === "invalid") return { ...(await ports.archive(input)), jobKey: "wrong" };
        if (reason === "unexpected") throw Error("sensitive message");
        throw new StageError(reason);
      },
    };
    await next(broken);
    q.advance(2);
    await next(broken);
    expect(inspect()).toMatchObject({ blocked: true, fresh: false, receipts: [] });
    expect(q.attempts().at(-1)?.reason).toBe(reason);
    expect(JSON.stringify(q.attempts())).not.toContain("sensitive");
    expect(q.attempts()).toHaveLength(reason === "transient" ? 2 : 1);
    q.select(work, 1);
    expect(await next()).toBe("failed");
  }
});

test("a superseded lease cannot commit even after content returns", async () => {
  const { q, next, work, inspect, key } = setup();
  const { release, slow } = paused();
  const old = next(slow);
  const changed = structuredClone(work);
  changed.documents[1]!.id = meetingId.slice(0, -1) + "8";
  expect(() => q.select(changed, 1)).toThrow(/Conflicting/);
  expect(q.select(changed, 2)).not.toBe(key);
  expect(q.select(work, 3)).toBe(key);
  release();
  expect(await old).toBe("stale");
  expect(q.observe(meetingId, 1, key, 0, true)).toBe(false);
  expect(() => q.select(work, 1)).toThrow(/Stale/);
  expect(inspect().receipts).toEqual([]);
  expect(q.attempts()[0]!.reason).toBe("superseded");
});

test("completion never refreshes a source, and failed checks dominate delayed success", async () => {
  const { q, next, work, inspect, key } = setup();
  for (let i = 0; i < 5; i++) expect(await next()).toBe("committed");
  expect(await next()).toBe("complete");
  expect(inspect().fresh).toBe(false);
  q.advance(10);
  expect(q.observe(meetingId, 1, key, 11, true)).toBe(false);
  q.observe(meetingId, 1, key, 10, true);
  expect(inspect().fresh).toBe(true);
  q.advance(40);
  expect(inspect().fresh).toBe(false);
  q.observe(meetingId, 1, key, 40, false);
  expect(q.observe(meetingId, 1, key, 39, true)).toBe(false);
  expect(q.observe(meetingId, 1, key, 40, true)).toBe(false);
  expect(inspect().fresh).toBe(false);
  q.select({ ...work, itemParser: "v3" }, 2);
  expect(inspect()).toMatchObject({ fresh: false, stage: "archive", receipts: [] });
});

test("bounds and complete paired inventory are required", () => {
  const w = spec();
  expect(() => fingerprint({ ...w, documents: w.documents.slice(1) })).toThrow();
  expect(() => fingerprint({ ...w, documents: w.documents.concat(w.documents) })).toThrow();
  expect(fingerprint({ ...w, textParser: "v3" })).not.toBe(fingerprint(w));
  expect(() => new MemoryPipeline({ ...limits, maxAttempts: 1000 })).toThrow();
});
