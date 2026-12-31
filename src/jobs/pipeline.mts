import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { JobRunRow } from "../domain/database.ts";

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const uuid = z.guid().refine((v) => v === v.toLowerCase());
const spec = z.strictObject({
  meetingId: uuid,
  sourceId: z.literal("granicus-view-1"),
  textParser: z.string().trim().min(1),
  itemParser: z.string().trim().min(1),
  policyVersion: z.string().trim().min(1),
  documents: z
    .array(
      z.strictObject({
        meetingId: uuid,
        kind: z.enum(["agenda", "minutes"]),
        id: uuid,
        sha256: hash,
        extractionHash: hash,
      }),
    )
    .min(1),
});
export type Work = z.infer<typeof spec>;
function canonical(input: Work) {
  const w = spec.parse(input);
  w.documents.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const keys = new Set(w.documents.map((d) => d.meetingId + "/" + d.kind));
  if (
    keys.size !== w.documents.length ||
    new Set(w.documents.map((d) => d.id)).size !== keys.size ||
    !keys.has(w.meetingId + "/agenda") ||
    w.documents.some(
      (d) => !keys.has(d.meetingId + "/minutes") || !keys.has(d.meetingId + "/agenda"),
    )
  )
    throw Error("Incomplete or duplicate source pair");
  return w;
}
function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export const fingerprint = (input: Work) => digest(canonical(input));
const order = ["archive", "extract", "bind", "reconcile", "decision"] as const;
export type Stage = (typeof order)[number];
type Previous = {
  archive: null;
  extract: "archive";
  bind: "extract";
  reconcile: "bind";
  decision: "reconcile";
};
export type Receipt<S extends Stage> = { stage: S; artifactHash: string; jobKey: string };
export type StageInput<S extends Stage> = {
  work: Work;
  jobKey: string;
  attempt: number;
  attemptId: string;
  generation: number;
  expires: number;
  previous: Previous[S] extends Stage ? Receipt<Previous[S]> : null;
};
export type Ports = { [S in Stage]: (input: StageInput<S>) => Promise<Receipt<S>> };
export type Failure =
  "transient" | "missing" | "review" | "invalid" | "expired" | "superseded" | "unexpected";
export class StageError extends Error {
  readonly reason: Extract<Failure, "transient" | "missing" | "review" | "invalid">;
  constructor(reason: StageError["reason"]) {
    super(reason);
    this.reason = reason;
  }
}
type Attempt = JobRunRow & {
  meetingId: string;
  generation: number;
  stage: Stage;
  reason: Failure | null;
  expires: number;
};
type Job = {
  work: Work;
  key: string;
  generation: number;
  selectedAt: number;
  receipts: Receipt<Stage>[];
  active?: Attempt;
  attempts: number;
  due: number;
  blocked: boolean;
  checked?: { at: number; ok: boolean };
};
const policy = z.strictObject({
  concurrency: z.int().min(1).max(4),
  maxAttempts: z.int().min(1).max(5),
  leaseMs: z.int().positive().max(300000),
  backoffMs: z.int().positive().max(60000),
  freshnessMs: z.int().positive().max(86400000),
});
const stamp = (ms: number) => new Date(ms).toISOString();

/** Single-process reference coordinator. Each synchronous transition must be
 * a conditional transaction in a durable implementation. Time is injected. */
export class MemoryPipeline {
  private readonly limits;
  private readonly jobs = new Map<string, Job>();
  private readonly versions = new Map<string, string>();
  private readonly history: Attempt[] = [];
  private now = 0;
  constructor(limits: z.infer<typeof policy>) {
    this.limits = policy.parse(limits);
  }
  advance(ms: number) {
    if (!Number.isSafeInteger(ms) || ms < this.now || ms > 8e15) throw Error("Invalid clock");
    this.now = ms;
    for (const job of this.jobs.values()) {
      if (job.active && job.active.expires <= ms) this.finish(job, "expired");
    }
  }
  select(input: Work, generation: number) {
    const work = canonical(input);
    const key = digest(work);
    const old = this.jobs.get(work.meetingId);
    if (!Number.isSafeInteger(generation) || generation < 1 || (old && generation < old.generation))
      throw Error("Stale selection");
    if (old?.key === key) {
      if (old.generation !== generation) throw Error("Duplicate selection cannot reset budget");
      return key;
    }
    if (old && old.generation === generation) throw Error("Conflicting selection");
    // A replay may change parser pins but never the identity of stored bytes.
    const versions = work.documents.map(
      (d) => [d.id, digest([d.meetingId, d.kind, d.sha256])] as const,
    );
    if (versions.some(([id, value]) => this.versions.has(id) && this.versions.get(id) !== value))
      throw Error("Conflicting immutable document");
    for (const [id, value] of versions) this.versions.set(id, value);
    if (old?.active) this.finish(old, "superseded");
    this.jobs.set(work.meetingId, {
      work,
      key,
      generation,
      selectedAt: this.now,
      receipts: [],
      attempts: 0,
      due: this.now,
      blocked: false,
    });
    return key;
  }
  observe(meetingId: string, generation: number, key: string, at: number, ok: boolean) {
    const j = this.jobs.get(meetingId);
    if (
      !j ||
      j.generation !== generation ||
      j.key !== key ||
      typeof ok !== "boolean" ||
      !Number.isSafeInteger(at) ||
      at < j.selectedAt ||
      at > this.now ||
      (j.checked && (at < j.checked.at || (at === j.checked.at && ok)))
    )
      return false;
    j.checked = { at, ok };
    return true;
  }
  private finish(j: Job, reason: Failure | null) {
    const a = j.active!;
    a.status = reason ? "failed" : "succeeded";
    a.finished_at = stamp(this.now);
    a.reason = reason;
    delete j.active;
    if (reason) {
      j.blocked =
        !(reason === "expired" || reason === "transient") || j.attempts >= this.limits.maxAttempts;
      j.due = this.now + this.limits.backoffMs * 2 ** (j.attempts - 1);
    } else {
      j.attempts = 0;
      j.due = this.now;
    }
  }
  async next(meetingId: string, generation: number, ports: Ports) {
    const j = this.jobs.get(meetingId);
    if (!j || j.generation !== generation) return "stale";
    const stage = order[j.receipts.length];
    if (!stage) return "complete";
    if (j.blocked) return "failed";
    if (
      j.active ||
      j.due > this.now ||
      [...this.jobs.values()].filter((job) => job.active).length >= this.limits.concurrency
    )
      return "wait";
    const previous = j.receipts.at(-1) ?? null;
    const jobKey = digest([j.key, generation, stage, previous?.jobKey, previous?.artifactHash]);
    const attempt: Attempt = {
      id: randomUUID(),
      meetingId,
      generation,
      source_id: j.work.sourceId,
      job_key: jobKey,
      stage,
      attempt: ++j.attempts,
      status: "running",
      started_at: stamp(this.now),
      finished_at: null,
      reason: null,
      expires: this.now + this.limits.leaseMs,
    };
    this.history.push(attempt);
    j.active = attempt;
    try {
      // The committed prefix fixes the predecessor type at this dynamic dispatch.
      const execute = ports[stage] as (
        input: Omit<StageInput<Stage>, "previous"> & { previous: Receipt<Stage> | null },
      ) => Promise<Receipt<Stage>>;
      const result = await execute(
        structuredClone({
          work: j.work,
          jobKey,
          attempt: attempt.attempt,
          attemptId: attempt.id,
          generation,
          expires: attempt.expires,
          previous,
        }),
      );
      const receipt = z
        .strictObject({ stage: z.literal(stage), jobKey: z.literal(jobKey), artifactHash: hash })
        .safeParse(result);
      if (!receipt.success) throw new StageError("invalid");
      if (j.active !== attempt) return "stale";
      j.receipts.push(receipt.data);
      this.finish(j, null);
      return "committed";
    } catch (error) {
      if (j.active !== attempt) return "stale";
      const failure = z
        .enum(["transient", "missing", "review", "invalid"])
        .safeParse(error instanceof StageError ? error.reason : null);
      this.finish(j, failure.success ? failure.data : "unexpected");
      return j.blocked ? "failed" : "retry";
    }
  }
  inspect(meetingId: string) {
    const j = this.jobs.get(meetingId);
    if (!j) throw Error("Missing selection");
    const stage = order[j.receipts.length] ?? null;
    return structuredClone({
      key: j.key,
      generation: j.generation,
      stage,
      receipts: j.receipts,
      active: j.active,
      blocked: j.blocked,
      due: j.due,
      checked: j.checked,
      fresh: stage === null && !!j.checked?.ok && this.now - j.checked.at < this.limits.freshnessMs,
    });
  }
  attempts() {
    return structuredClone(this.history);
  }
}
