import type { Ledger } from "../admin/review.server.mts";
import { mockAttemptLimit, type ScriptedClient } from "../drafting/draft.server.mts";
import type { MemoryPipeline, Stage } from "./pipeline.mts";

interface Inputs {
  pipeline: Pick<MemoryPipeline, "inspect" | "attempts">;
  meetingIds: readonly string[];
  reviews: readonly Pick<Ledger, "status">[];
  client: Readonly<Pick<ScriptedClient, "calls">>;
  paused: boolean;
  warnAt?: number;
}

/** One mock worker and one current ledger per item. Aggregate only. */
export function healthSnapshot({
  pipeline,
  meetingIds,
  reviews,
  client,
  paused,
  warnAt = 6,
}: Inputs) {
  const used = client.calls;
  if (
    !Number.isSafeInteger(used) ||
    used < 0 ||
    !Number.isSafeInteger(warnAt) ||
    warnAt < 1 ||
    warnAt > mockAttemptLimit
  )
    throw Error("Invalid synthetic usage");
  const jobs = new Map([...new Set(meetingIds)].map((id) => [id, pipeline.inspect(id)]));
  const failures: Record<Stage, number> = {
    archive: 0,
    extract: 0,
    bind: 0,
    reconcile: 0,
    decision: 0,
  };
  const attempts = pipeline
    .attempts()
    .filter((a) => jobs.get(a.meetingId)?.generation === a.generation);
  let lastSuccess: string | null = null;
  for (const a of attempts) {
    if (a.status === "failed") failures[a.stage]++;
    if (
      a.stage === "decision" &&
      a.status === "succeeded" &&
      a.finished_at &&
      (!lastSuccess || a.finished_at > lastSuccess)
    )
      lastSuccess = a.finished_at;
  }
  const stale = [...jobs.values()].filter((j) => !j.fresh || j.blocked).length;
  const holds: string[] = [];
  if (paused) holds.push("operator-pause");
  if (!jobs.size) holds.push("no-coverage");
  if (stale) holds.push("stale-or-incomplete");
  if ([...jobs.values()].some((j) => j.blocked)) holds.push("stage-blocked");
  if (used >= mockAttemptLimit) holds.push("mock-budget-exhausted");
  return {
    synthetic: true as const,
    coverage: { total: jobs.size, stale, fresh: jobs.size > 0 && stale === 0 },
    failures,
    lastAttempt: attempts.at(-1)?.started_at ?? null,
    lastSuccessfulPipeline: lastSuccess,
    pendingReviews: reviews.filter((r) => r.status === "pending_review").length,
    mockAttempts: { used, limit: mockAttemptLimit, warning: used >= warnAt },
    holds,
  };
}
