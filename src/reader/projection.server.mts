import { z } from "zod";
import type { Ledger } from "../admin/review.server.mts";
import { validateDraft, type Current } from "../drafting/validate.server.mts";
import { digest, parseSummary, roles, type Citation } from "../drafting/schema.mts";
import { assembleSyntheticDecision } from "../parsing/decision.fixture.mts";
import { meetings, type ReaderItem, type Availability } from "./catalog.mts";

export interface Candidate {
  ledger: Ledger;
  current: Current;
  // Separate trusted synthetic release index. Never accept a browser flag.
  release: null | {
    status: "fixture-visible" | "fixture-withdrawn";
    itemKey: string;
    versionId: string;
    approvalId: string;
    revisionHash: string;
    meetingDate: string;
    ordinal: number;
    correctedOn: string | null;
  };
}
const publicKey = (kind: string, id: string) => kind + "-" + digest([kind, id]).slice(0, 24);

function visible({ ledger, current, release }: Candidate): ReaderItem | null {
  const v = ledger.versions.at(-1),
    event = ledger.audit.at(-1);
  if (
    !v ||
    !event ||
    !release ||
    release.status !== "fixture-visible" ||
    ledger.status !== "approved-simulation" ||
    event.action !== "approve-simulation" ||
    event.status !== ledger.status ||
    event.sequence !== ledger.audit.length ||
    event.id !== release.approvalId ||
    event.summaryVersionId !== v.id ||
    release.versionId !== v.id ||
    event.revisionHash !== v.hash ||
    release.revisionHash !== v.hash ||
    current.revisionHash !== v.hash ||
    ledger.itemKey !== release.itemKey ||
    validateDraft(v.draft, current).blockers.length
  )
    return null;
  const s = parseSummary(v.draft.raw);
  if (s.itemKey !== ledger.itemKey) return null;
  const decision = assembleSyntheticDecision(...current.sources);
  const p = decision.proposal;
  const resolve = (pair: Citation) => {
    const ref = v.draft.request.wire.data.evidence.find(
      (e) => e.documentVersionId === pair.documentVersionId && e.spanId === pair.spanId,
    );
    if (!ref) throw Error("Missing citation");
    const part = decision.records.findIndex((r) => r.documentVersionId === ref.documentVersionId);
    // The synthetic minutes line begins with private binding identifiers. Only
    // expose the exact event payload, with its own corrected character range.
    const excerpt = part < 0 ? ref.excerpt : ref.excerpt.slice(ref.excerpt.indexOf("{"));
    if (part >= 0 && !excerpt.startsWith("{")) throw Error("Missing synthetic event");
    return {
      label: part < 0 ? "Agenda" : "Minutes · part " + (part + 1),
      locator: ref.pageNumber ? "Page " + ref.pageNumber : ref.sectionLabel,
      excerpt,
      start: ref.charEnd - excerpt.length,
      end: ref.charEnd,
    };
  };
  const claims = [
    { label: "explanation", values: s.explanation },
    { label: "kind", values: [s.kind] },
    ...roles.map((label) => ({ label, values: s[label] ?? [] })),
  ].flatMap(({ label, values }) =>
    values.map((c) => ({ label, text: c.text, evidence: c.evidence.map(resolve) })),
  );
  const timeline = decision.timeline.map((e) => ({
    type: e.type,
    evidence: e.refs.map((r) => {
      const source = v.draft.request.wire.data.evidence.find(
        (x) =>
          x.role === (e.type === "scheduled" ? "proposal" : e.type) &&
          x.documentVersionId === r.documentVersionId &&
          x.charStart === r.charStart &&
          x.charEnd === r.charEnd,
      );
      if (!source) throw Error("Missing timeline entry");
      return resolve(source);
    }),
  }));
  return {
    synthetic: true,
    id: publicKey("item", s.itemKey),
    meeting: publicKey("meeting", decision.agendaParts[0]!.meeting),
    date: z.iso.date().parse(release.meetingDate),
    ordinal: z.int().positive().parse(release.ordinal),
    parts: decision.agendaParts.length,
    session: "unspecified",
    minutes: "approved",
    section: p.section.label,
    number: p.itemNumber,
    kind: p.kind,
    title: p.title.text,
    explanation: s.explanation.map((c) => c.text).join(" "),
    adopted: decision.adoptedMotion,
    stage: s.stage,
    claims,
    timeline,
    unknowns: [...s.unknowns],
    correctedOn: z.iso.date().nullable().parse(release.correctedOn),
  };
}

/** Invoke afresh for every read. Only the selected result may cross the boundary. */
export function project(
  rows: readonly Candidate[],
  availability: Availability = "ready",
  requestedId?: string,
) {
  const items: ReaderItem[] = [];
  let withdrawn = false;
  try {
    if (!["ready", "stale", "error"].includes(availability)) throw Error("Invalid coverage");
    if (availability === "ready") {
      const seen = new Set<string>();
      for (const row of rows) {
        const r = row.release;
        if (!r) continue;
        const id = publicKey("item", r.itemKey);
        if (seen.has(id)) throw Error("Duplicate release");
        seen.add(id);

        if (
          r.status === "fixture-withdrawn" &&
          r.itemKey === row.ledger.itemKey &&
          id === requestedId &&
          row.ledger.audit.some(
            (e) =>
              e.action === "approve-simulation" &&
              e.id === r.approvalId &&
              e.summaryVersionId === r.versionId &&
              e.revisionHash === r.revisionHash,
          )
        )
          withdrawn = true;
        const item = visible(row);
        if (item) items.push(item);
      }
    }
    meetings(items);
  } catch {
    availability = "error";
    items.length = 0;
    withdrawn = false;
  }
  const detail = items.find((item) => item.id === requestedId) ?? null;
  return {
    synthetic: true as const,
    availability,
    items,
    detail,
    withdrawn,
    withdrawnId: withdrawn ? (requestedId ?? null) : null,
    metadata: {
      title: detail ? "Synthetic · " + detail.title : "Synthetic records",
      robots: "noindex",
    },
    cacheControl: "private, no-store" as const,
    revision: digest([availability, items, detail?.id, withdrawn]),
  };
}
