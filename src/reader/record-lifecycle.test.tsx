import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { reviewFixture } from "../admin/review.fixture.mts";
import {
  inspectReview,
  openReview,
  replace,
  review,
  type Ledger,
} from "../admin/review.server.mts";
import { reviewView } from "../admin/review-view.server.mts";
import { ReviewQueue } from "../admin/ReviewQueue";
import { planInventory } from "../documents/reconcile.mts";
import { mockWorker, ScriptedClient } from "../drafting/draft.server.mts";
import { digest, roles } from "../drafting/schema.mts";
import { answer } from "../drafting/summary.fixture.mts";
import { validateDraft, type Current } from "../drafting/validate.server.mts";
import { bindExtraction } from "../extraction/binding.mts";
import { cite } from "../extraction/extract.mts";
import { assembleSyntheticDecision } from "../parsing/decision.fixture.mts";
import { setup, rehearsal } from "../parsing/workflow.fixture.mts";
import { project, type Candidate } from "./projection.server.mts";
import { directory, meetings } from "./catalog.mts";
import { Directory } from "./Directory";
import { ReaderHome, highlights } from "./ReaderHome";
import { MeetingArchive } from "./MeetingArchive";
import { ProposalDetail } from "./ProposalDetail";

// Only in-memory fixtures. Fail on accidental use of application services.
vi.mock("../config/env", () => {
  throw Error("Application configuration is off limits");
});
vi.mock("../documents/storage.mts", () => {
  throw Error("No storage port");
});
vi.mock("../admin/reviewer.ts", () => {
  throw Error("No live reviewer session");
});
const network = vi.fn(() => {
  throw Error("No fetch");
});
beforeEach(() => {
  vi.stubGlobal("fetch", network);
});
afterEach(() => {
  vi.unstubAllGlobals();
  expect(network).not.toHaveBeenCalled();
});
const at = "2000-01-02T00:00:00Z";

function hidden(candidate: Candidate, id: string, meeting: string, withdrawn = false) {
  const catalog = project([candidate], "ready", id);
  expect(catalog).toMatchObject({
    availability: "ready",
    items: [],
    detail: null,
    withdrawn,
    metadata: { title: "Synthetic records" },
  });
  expect(directory(catalog.items, new URLSearchParams("q=cap")).total).toBe(0);
  expect(meetings(catalog.items)).toEqual([]);
  expect(highlights(catalog.items)).toEqual([]);
  const html = renderToStaticMarkup(
    <>
      <ReaderHome catalog={catalog} />
      <Directory catalog={catalog} />
      <MeetingArchive catalog={catalog} path="meetings" />
      <MeetingArchive catalog={catalog} path={"meeting/" + meeting} />
      <ProposalDetail catalog={catalog} path={"item/" + id} />
    </>,
  );
  expect(html + JSON.stringify(catalog)).not.toMatch(
    /\$400|\$300|\$900|synthetic cap|Ignore instructions|scripted-v1/,
  );
  expect(html.includes("This record was withdrawn.")).toBe(withdrawn);
  return catalog.revision;
}

test("one split meeting from archive readback through correction, withdrawal and fresh review", async () => {
  const { auth, current, flow, draft } = await reviewFixture();
  const [inventory, agendas, , minutes] = current.sources;
  const planned = planInventory({ ...inventory, rows: [] });
  expect(planned.pending.map((r) => r.id)).toEqual(inventory.rows.map((r) => r.id));
  expect(planned.pending).toHaveLength(4);
  expect(planInventory(inventory)).toMatchObject({ pending: [], replayed: 4 });
  const state = flow.inspect();
  expect(state.receipts.map((r) => r.stage)).toEqual([
    "archive",
    "extract",
    "bind",
    "reconcile",
    "decision",
  ]);
  const receipt = state.receipts.at(-1)!;
  if (receipt.stage !== "decision") throw Error("No decision receipt");
  const decision = assembleSyntheticDecision(...current.sources);
  const wrong = await mockWorker(
    new ScriptedClient((w) => {
      const d = answer(w);
      d.approvedAmount![0]!.text = "The court approved a cap of $900 as amended.";
      return JSON.stringify(d);
    }),
  )(decision, { ...receipt, stage: "decision" });
  const bad = { ...current, revisionHash: digest([wrong.fingerprint, wrong.raw]) };
  const initial = openReview(randomUUID(), wrong);
  const command = (s: Ledger, ctx: Current = current) => ({
    id: randomUUID(),
    lock: inspectReview(s, auth, ctx).lock,
    action: "approve-simulation" as const,
    reason: "context-checked" as const,
  });
  expect(validateDraft(wrong, bad).blockers).toContain("unsupported-approvedAmount");
  expect(() => review(initial, auth, bad, command(initial, bad), at)).toThrow(/blocked/);
  expect(
    renderToStaticMarkup(<ReviewQueue entries={[reviewView(initial, auth, bad)]} />),
  ).toContain("Approval blocked");
  const request = review(
    initial,
    auth,
    bad,
    { ...command(initial, bad), action: "request_new_summary", reason: "correction" },
    at,
  );
  const regenerate = (s: Ledger) =>
    replace(s, command(s).lock, randomUUID(), randomUUID(), draft, current, at);
  const corrected = regenerate(request);
  const accept = command(corrected);
  const release = {
    status: "fixture-visible" as const,
    itemKey: corrected.itemKey,
    versionId: corrected.versions.at(-1)!.id,
    approvalId: accept.id,
    revisionHash: current.revisionHash,
    meetingDate: "2000-01-01",
    ordinal: 1,
    correctedOn: null,
  };
  const approved = review(corrected, auth, current, accept, at);
  const candidate = { ledger: approved, current, release };
  const visible = project([candidate]);
  expect(visible.items).toHaveLength(1);
  const { id, meeting } = visible.items[0]!;
  hidden({ ...candidate, ledger: initial, current: bad }, id, meeting);
  hidden({ ...candidate, ledger: corrected }, id, meeting);
  hidden({ ...candidate, release: null }, id, meeting);
  const direct = project([candidate], "ready", id);
  const item = direct.detail!;
  expect(item).toEqual(directory(direct.items, new URLSearchParams("q=cap")).items[0]);
  expect(item.title).toContain("$400");
  expect(item.adopted).toContain("$300");
  expect(item.timeline.map((e) => e.type)).toEqual(["scheduled", "amendment", "adopted"]);
  const detail = renderToStaticMarkup(<ProposalDetail catalog={direct} path={"item/" + id} />);
  expect(detail).toContain("$300");
  expect(detail).not.toContain("$900");
  // Resolve each projected subrange independently, including the stripped minutes prefix.
  const agenda = bindExtraction(inventory, agendas[0]!);
  const recorded = bindExtraction(inventory, minutes[1]!.binding);
  for (const group of [...item.claims, ...item.timeline]) {
    expect(group.evidence.length).toBeGreaterThan(0);
    for (const e of group.evidence) {
      const bound = e.label === "Agenda" ? agenda : recorded;
      const actual = bound.resolve(cite(bound.text, e.start, e.end));
      expect(actual.excerpt).toEqual(e.excerpt);
      expect(actual.sha256).toBe(bound.version.sha256);
      expect(actual.pageNumber ? "Page " + actual.pageNumber : actual.sectionLabel).toEqual(
        e.locator,
      );
    }
  }
  const withdrawn = review(
    approved,
    auth,
    current,
    { ...command(approved), action: "withdraw", reason: "amount" },
    at,
  );
  expect(hidden({ ...candidate, ledger: withdrawn }, id, meeting)).not.toBe(direct.revision);
  hidden(
    { ...candidate, ledger: withdrawn, release: { ...release, status: "fixture-withdrawn" } },
    id,
    meeting,
    true,
  );
  const waiting = review(
    withdrawn,
    auth,
    current,
    { ...command(withdrawn), action: "request_new_summary", reason: "correction" },
    at,
  );
  const next = regenerate(waiting);
  expect(review(next, auth, current, accept, at)).toBe(next);
  expect(() => review(next, auth, current, { ...accept, id: randomUUID() }, at)).toThrow(/Stale/);
  const fresh = command(next);
  const marker = {
    ...release,
    versionId: next.versions.at(-1)!.id,
    approvalId: fresh.id,
    correctedOn: "2000-01-02",
  };
  hidden({ ...candidate, ledger: next, release: marker }, id, meeting);
  const reviewed = review(next, auth, current, fresh, at);
  hidden({ ...candidate, ledger: reviewed }, id, meeting);
  const restored = project([{ ...candidate, ledger: reviewed, release: marker }], "ready", id);
  expect(restored.detail).toMatchObject({
    id,
    correctedOn: marker.correctedOn,
    adopted: item.adopted,
  });
  expect(restored.revision).not.toEqual(direct.revision);
  expect(reviewed.versions).toHaveLength(3);
  expect(JSON.stringify(restored)).not.toContain(auth.reviewerId);
  const damaged = new Map(inventory.objects);
  damaged.delete(recorded.version.objectPath);
  inventory.objects = damaged;
  hidden({ ...candidate, ledger: reviewed, release: marker }, id, meeting);
});

test("explicit no action is preserved but unrepresentable in v1, while missing minutes fail earlier", async () => {
  const fixture = setup([{ type: "final", state: "no_action" }]);
  const flow = rehearsal(fixture);
  flow.pipeline.observe(flow.work.meetingId, 1, flow.key, 0, true);
  for (let i = 0; i < 5; i++) expect(await flow.next()).toBe("committed");
  const decision = fixture.run();
  expect(decision).toMatchObject({
    decision: "no_action",
    adoptedMotion: null,
    individualVotes: null,
  });
  const receipt = flow.inspect().receipts.at(-1)!;
  const draft = await mockWorker(
    new ScriptedClient(({ data }) => {
      const pair = (role: string) => {
        const { spanId, documentVersionId } = data.evidence.find((e) => e.role === role)!;
        return [{ spanId, documentVersionId }];
      };
      const claim = {
        text: "The court approved the item.",
        attributedTo: null,
        evidence: pair("final"),
      };
      const unknowns = roles;
      return JSON.stringify({
        schema: "legation-summary-v1",
        itemKey: data.itemKey,
        kind: { ...claim, text: data.kind, evidence: pair("kind") },
        stage: "approved",
        stageEvidence: pair("final"),
        explanation: [claim],
        unknowns,
        ...Object.fromEntries(unknowns.map((k) => [k, null])),
      });
    }),
  )(decision, { ...receipt, stage: "decision" });
  const current: Current = {
    sources: [fixture.inventory, fixture.agendas, "action/1", fixture.sources],
    pipeline: flow.pipeline,
    revisionHash: digest([draft.fingerprint, draft.raw]),
  };
  expect(validateDraft(draft, current).blockers).toContain("outcome");
  const noAction = openReview(randomUUID(), draft);
  const auth = { allowed: true, reviewerId: randomUUID() };
  expect(() =>
    review(
      noAction,
      auth,
      current,
      {
        id: randomUUID(),
        lock: inspectReview(noAction, auth, current).lock,
        action: "approve-simulation",
        reason: "context-checked",
      },
      at,
    ),
  ).toThrow(/blocked/);
  const missing = setup([]);
  const interrupted = rehearsal(missing);
  const objects = new Map(missing.inventory.objects);
  objects.delete(missing.inventory.rows.find((r) => r.kind === "minutes")!.object_path);
  missing.inventory.objects = objects;
  expect(await interrupted.next()).toBe("failed");
  expect(interrupted.inspect()).toMatchObject({
    fresh: false,
    blocked: true,
    receipts: [],
    stage: "archive",
  });
  expect(() => missing.run()).toThrow(/blob/);
});
