import { isDeepStrictEqual } from "node:util";
import type { ArchiveInventory } from "../documents/reconcile.mts";
import { bindExtraction, type ExtractionInput } from "../extraction/binding.mts";
import { parseAgenda } from "./agenda.mts";
import {
  itemKey,
  itemParserVersion,
  uncoveredText,
  type ParsedItems,
  type Quote,
} from "./items.mts";

export interface AgendaCandidate extends ExtractionInput {
  parsed: ParsedItems;
}

/** One independently supplied agenda group. The canonical part anchors the agenda
 * only. A later decision may be recorded in a different part. */
export interface AgendaGroup {
  canonical: string;
  parts: readonly string[];
}

function bindPart(inventory: ArchiveInventory, candidate: AgendaCandidate) {
  if (candidate.kind !== "agenda") throw Error("Expected agenda");
  const { version, text, resolve, meetingId } = bindExtraction(inventory, candidate);
  if (version.supersedesId !== null) throw Error("Revised agenda needs identity review");
  const parsed = parseAgenda(version, text);
  if (parsed.status !== "parsed" || uncoveredText(text, parsed))
    throw Error("Agenda requires review");
  if (!isDeepStrictEqual(parsed, candidate.parsed)) throw Error("Parser output mismatch");
  const seen = new Set<string>();
  function evidence(quote: Quote) {
    if (!quote.refs.length) throw Error("Missing evidence");
    return {
      text: quote.text,
      refs: quote.refs.map((ref) => ({ ...resolve(ref), itemParserVersion })),
    };
  }
  const items = parsed.items.map((item) => {
    const section = item.section;
    if (
      !section ||
      !item.key ||
      item.key !== itemKey(version.meeting, section.key, item.itemNumber) ||
      seen.has(item.key) ||
      !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(section.key) ||
      item.kind === "unknown" ||
      !item.kindBasis
    )
      throw Error("Unresolved item identity or classification");
    seen.add(item.key);
    const title = evidence(item.title);
    const heading = evidence(section.heading);
    return {
      key: item.key,
      meetingId,
      section: { key: section.key, label: section.label, heading },
      itemNumber: item.itemNumber,
      printedNumber: evidence(item.printedNumber),
      title,
      kind: item.kind,
      kindBasis: item.kindBasis,
      kindEvidence: item.kindBasis === "section" ? heading : title,
      consentGroup: item.consentGroup,
      presenter: item.presenter ? evidence(item.presenter) : null,
      department: item.department ? evidence(item.department) : null,
      facts: item.facts.map((f) => ({ key: f.key, value: evidence(f.value) })),
      attachments: item.attachments.map((a) => evidence(a.title)),
      uninterpreted: item.uninterpreted.map(evidence),
    };
  });
  return {
    meeting: version.meeting,
    meetingId,
    documentVersionId: version.id,
    sha256: version.sha256,
    items,
  };
}

/** No decisions or publication state. Only one agenda group per scoped inventory. */
export function planAgendaGroup(
  inventory: ArchiveInventory,
  group: AgendaGroup,
  candidates: readonly AgendaCandidate[],
) {
  const parts = new Set(group.parts);
  const inputs = new Map(candidates.map((c) => [c.meeting, c]));
  const agendas = inventory.heads.filter((h) => h.kind === "agenda");
  if (
    !parts.has(group.canonical) ||
    parts.size !== group.parts.length ||
    inputs.size !== candidates.length ||
    inputs.size !== parts.size ||
    agendas.length !== parts.size ||
    agendas.some((h) => !parts.has(h.meeting))
  )
    throw Error("Incomplete or duplicate agenda group");
  const bound = group.parts.map((part) => {
    const candidate = inputs.get(part);
    if (!candidate) throw Error("Missing agenda part");
    return bindPart(inventory, candidate);
  });
  const canonical = bound.find((p) => p.meeting === group.canonical)!;
  const signature = (p: typeof canonical) => {
    const { parts, engine } = inputs.get(p.meeting)!.extraction;
    return { parts, engine };
  };
  for (const part of bound) {
    if (
      part.sha256 !== canonical.sha256 ||
      !isDeepStrictEqual(signature(part), signature(canonical))
    )
      throw Error("Split agenda disagreement");
  }
  return {
    canonical: canonical.meeting,
    parts: bound.map((p) => ({
      meeting: p.meeting,
      meetingId: p.meetingId,
      documentVersionId: p.documentVersionId,
      sha256: p.sha256,
    })),
    items: canonical.items,
    accuracyBenchmarked: false as const,
  };
}

export type AgendaPlan = ReturnType<typeof planAgendaGroup>;

/** Compare complete prior evidence bundles, never infer equality from printed keys alone. */
export function reconcileAgenda(
  inventory: ArchiveInventory,
  group: AgendaGroup,
  candidates: readonly AgendaCandidate[],
  prior: AgendaPlan | null,
) {
  const plan = planAgendaGroup(inventory, group, candidates);
  if (prior === null) return { plan, pending: plan.items, replayed: 0 };
  if (!isDeepStrictEqual(prior, plan)) throw Error("Existing agenda differs, review required");
  return { plan, pending: [], replayed: plan.items.length };
}
