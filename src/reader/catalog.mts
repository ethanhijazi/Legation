import type { AgendaItemKind } from "../domain/states.ts";
export type Availability = "ready" | "stale" | "error";
export interface Evidence {
  label: string;
  locator: string | null;
  excerpt: string;
  start: number;
  end: number;
}
export interface ReaderItem {
  synthetic: true;
  id: string;
  meeting: string;
  date: string;
  ordinal: number;
  parts: number;
  session: "unspecified" | "special" | "cancelled";
  minutes: "approved" | "pending" | "missing" | "unavailable";
  section: string;
  number: string;
  kind: AgendaItemKind;
  title: string;
  explanation: string;
  adopted: string | null;
  stage: string;
  claims: { label: string; text: string; evidence: Evidence[] }[];
  timeline: { type: string; evidence: Evidence[] }[];
  unknowns: string[];
  correctedOn: string | null;
}
export const stages = [
  "scheduled",
  "amended",
  "deferred",
  "no_action",
  "withdrawn",
  "approved",
  "rejected",
  "unknown",
];
export const kinds: AgendaItemKind[] = [
  "actionable_proposal",
  "consent_routine",
  "public_hearing",
  "discussion_informational",
  "executive_session",
  "unknown",
];
export function directory(items: readonly ReaderItem[], params: URLSearchParams) {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (seen.has(key) || !["q", "date", "stage", "kind", "page"].includes(key))
      throw Error("Invalid filter");
    seen.add(key);
  }
  const q = (params.get("q") ?? "").trim().toLowerCase(),
    date = params.get("date") || "",
    stage = params.get("stage") || "",
    kind = params.get("kind") || "",
    raw = params.get("page") ?? "1";
  if (
    q.length > 100 ||
    (date &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date)) ||
    (stage && !stages.includes(stage)) ||
    (kind && !kinds.some((k) => k === kind)) ||
    !/^[1-9]\d{0,5}$/.test(raw)
  )
    throw Error("Invalid filter");
  const filtered = items
    .filter(
      (i) =>
        (!date || i.date === date) &&
        (!stage || stage === i.stage) &&
        (!kind || kind === i.kind) &&
        [i.title, i.explanation, i.section, i.number].join(" ").toLowerCase().includes(q),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        a.meeting.localeCompare(b.meeting) ||
        a.ordinal - b.ordinal ||
        a.id.localeCompare(b.id),
    );
  const page = Number(raw),
    size = 10;
  return {
    page,
    total: filtered.length,
    pages: Math.ceil(filtered.length / size),
    items: filtered.slice((page - 1) * size, page * size),
  };
}
export function meetings(items: readonly ReaderItem[]) {
  const groups = new Map<string, ReaderItem[]>();
  for (const item of items) {
    const group = groups.get(item.meeting) ?? [];
    if (
      group.some(
        (i) =>
          i.date !== item.date ||
          i.parts !== item.parts ||
          i.session !== item.session ||
          i.minutes !== item.minutes ||
          i.ordinal === item.ordinal,
      )
    )
      throw Error("Conflicting meeting");
    group.push(item);
    groups.set(item.meeting, group);
  }
  return [...groups]
    .map(([id, group]) => ({
      id,
      date: group[0]!.date,
      parts: group[0]!.parts,
      items: group.sort((a, b) => a.ordinal - b.ordinal),
    }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}
