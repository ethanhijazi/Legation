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

export type Events = FixtureMinutes["events"];
export function setup(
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
// Exercise the same closed fixture through the five worker ports. Hashes model
// immutable artifact references. No queues, persistence or worker SDK.
export function rehearsal(fixture: ReturnType<typeof setup>) {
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
