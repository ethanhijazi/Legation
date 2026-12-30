import type { DocumentVersion } from "../documents/archive.mts";
import type { AgendaItemKind } from "../domain/states.ts";
import { cite, type Extraction } from "../extraction/extract.mts";

export const itemParserVersion = "legation-items-v4";

/** Verbatim words with only whitespace normalized. A page break splits the references. */
export interface Quote {
  text: string;
  refs: ReturnType<typeof cite>[];
}
export interface Section {
  key: string;
  label: string;
  heading: Quote;
}
export interface Attachment {
  title: Quote;
  url: string | null;
}
export interface Item {
  /** Null when the printed identity is ambiguous. Never store an item without a key. */
  key: string | null;
  section: Section | null;
  itemNumber: string;
  printedNumber: Quote;
  title: Quote;
  kind: AgendaItemKind;
  kindBasis: "title" | "section" | null;
  consentGroup: string | null;
  presenter: Quote | null;
  department: Quote | null;
  facts: { key: "amount" | "date"; value: Quote }[];
  attachments: Attachment[];
  /** Printed text under the item. Not interpreted, so it never implies an outcome. */
  uninterpreted: Quote[];
  issues: string[];
}
export interface Line {
  text: string;
  start: number;
  end: number;
  indent: number;
  part: number;
}

/** Printed lines in document order, with offsets that cite() accepts. */
export function readLines(result: Extraction) {
  const lines: Line[] = [];
  result.parts.forEach((part, index) => {
    let token = 0;
    let rawStart = 0;
    for (const raw of part.raw.split("\n")) {
      const rawEnd = rawStart + raw.length;
      const first = part.offsets[token];
      while (token < part.offsets.length && part.offsets[token]!.rawStart < rawEnd) token++;
      const last = part.offsets[token - 1];
      if (first && last && first.rawStart < rawEnd) {
        const end = last.start + last.length;
        lines.push({
          text: part.text.slice(first.start, end),
          start: part.start + first.start,
          end: part.start + end,
          indent: first.rawStart - rawStart,
          part: index,
        });
      }
      rawStart = rawEnd + 1;
    }
  });
  return lines;
}

export function quote(result: Extraction, start: number, end: number): Quote {
  const refs = result.parts
    .filter((p) => p.text && p.start < end && p.start + p.text.length > start)
    .map((p) => cite(result, Math.max(start, p.start), Math.min(end, p.start + p.text.length)));
  if (!refs.length) throw Error("Empty quotation");
  return { text: refs.map((r) => r.excerpt).join(" "), refs };
}
export const quoteLines = (result: Extraction, lines: Line[]) =>
  quote(result, lines[0]!.start, lines.at(-1)!.end);

/** Quote every line that is not in `used`, joining neighbours. */
export function quoteRest(result: Extraction, lines: Line[], used: Set<Line>) {
  const runs: Line[][] = [];
  let open = false;
  for (const line of lines) {
    if (used.has(line)) open = false;
    else if (open) runs.at(-1)!.push(line);
    else {
      runs.push([line]);
      open = true;
    }
  }
  return runs.map((run) => quoteLines(result, run));
}

const headingPattern = /^(?:\d{1,2}:\d{2} [AP]M )?((?:[A-Z]+ )*AGENDA)( CONTINUED)?:$/;
/**
 * The key leaves out the clock time and "CONTINUED". The agenda prints 8:30 AM where the
 * minutes print 8:31 AM, and the action agenda resumes its numbering after the workshop.
 */
export function readHeading(text: string) {
  const match = text.match(headingPattern);
  if (!match) return null;
  const label = match[1]!;
  const key = label
    .replace(/ AGENDA$/, "")
    .toLowerCase()
    .replaceAll(" ", "-");
  return { key, label, continued: Boolean(match[2]) };
}

export const itemKey = (meeting: string, sectionKey: string, itemNumber: string) =>
  meeting + "/" + sectionKey + "/" + itemNumber;

/** "(Name, Title)" on its own line, with room for "(Nickname)". "(Pct. 1)" is part of the title. */
export const isPresenter = (text: string) =>
  /^\((?:[^(),]|\([^(),]*\))+, (?:[^()]|\([^()]*\))+\)$/.test(text);

const actionWords =
  /\b(?:consider|consideration|approve|approval|accept|adopt|authorize|ratify)\b/i;
export function classify(
  title: string,
  section: Section | null,
): Pick<Item, "kind" | "kindBasis" | "consentGroup"> & { issue?: string } {
  const consentGroup = section?.key.split("-").includes("consent") ? section.label : null;
  if (/^EXECUTIVE SESSIONS?\b/i.test(title))
    return { kind: "executive_session", kindBasis: "title", consentGroup };
  if (/^PUBLIC HEARING\b/i.test(title))
    return { kind: "public_hearing", kindBasis: "title", consentGroup };
  if (consentGroup) return { kind: "consent_routine", kindBasis: "section", consentGroup };
  const action = actionWords.test(title);
  if (section?.key === "workshop")
    return action
      ? { kind: "unknown", kindBasis: null, consentGroup, issue: "action-wording-in-workshop" }
      : { kind: "discussion_informational", kindBasis: "section", consentGroup };
  if (action) return { kind: "actionable_proposal", kindBasis: "title", consentGroup };
  // The action agenda says that its subjects will be "acted upon".
  if (section?.key === "action")
    return { kind: "actionable_proposal", kindBasis: "section", consentGroup };
  return { kind: "unknown", kindBasis: null, consentGroup, issue: "unknown-kind" };
}

const months =
  "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
const factPatterns = {
  amount: /\$\d+(?:,\d{3})*(?:\.\d+)?(?: (?:thousand|million|billion)\b)?/g,
  date: new RegExp(`\\b${months} (?:\\d{1,2}(?:-\\d{1,2})?, )?\\d{4}\\b`, "g"),
} as const;
/** Only amounts and dates printed in the title. The role of each one is left unstated. */
export function readFacts(result: Extraction, title: Quote): Item["facts"] {
  // Parts are joined by one character, so title indexes match document offsets.
  const start = title.refs[0]!.charStart;
  return (["amount", "date"] as const).flatMap((key) =>
    [...title.text.matchAll(factPatterns[key])].map((m) => ({
      key,
      value: quote(result, start + m.index, start + m.index + m[0].length),
    })),
  );
}

export function assertInputs(
  version: DocumentVersion,
  result: Extraction,
  kind: DocumentVersion["kind"],
) {
  if (version.kind !== kind) throw Error("Expected " + kind);
  if (version.id !== result.documentVersionId || version.sha256 !== result.sha256)
    throw Error("Extraction belongs to a different document version");
  if (result.status !== "extracted") throw Error("Extraction requires review");
}

/** Assign keys and flag anything that the printed numbering leaves unclear. */
export function finish(
  version: DocumentVersion,
  result: Extraction,
  items: Item[],
  issues: string[],
  outsideItems: Quote[],
) {
  const last = new Map<string, number>();
  const keys = new Map<string, Item[]>();
  let previous = 0;
  for (const item of items) {
    const number = Number(item.itemNumber);
    if (!item.section) {
      item.issues.push("missing-section");
      previous = number;
      continue;
    }
    const { key } = item.section;
    const before = last.get(key);
    // A new section restarts at 1 or carries on from the previous section.
    const expected = before === undefined ? [1, previous + 1] : [before + 1];
    if (!expected.includes(number)) item.issues.push("unexpected-number");
    last.set(key, number);
    previous = number;
    item.key = itemKey(version.meeting, key, item.itemNumber);
    keys.set(item.key, [...(keys.get(item.key) ?? []), item]);
  }
  for (const group of keys.values())
    if (group.length > 1)
      for (const item of group) {
        item.key = null;
        item.issues.push("duplicate-number-in-section");
      }
  // Even an uninterrupted 1..N sequence can refer to different proposals after
  // a revision. Keep printed evidence, but never join revised rows by number.
  if (version.kind === "agenda" && version.supersedesId !== null) {
    issues.push("revised-agenda-needs-owner-review");
    for (const item of items) {
      item.key = null;
      item.issues.push("unresolved-revision-identity");
    }
  }
  if (!items.length) issues.push("no-items");
  return {
    meeting: version.meeting,
    documentKind: version.kind,
    documentVersionId: version.id,
    supersedesId: version.supersedesId,
    sourceUrl: version.sourceUrl,
    sha256: version.sha256,
    textParserVersion: result.parserVersion,
    itemParserVersion,
    // Clean parsing is not proof of accuracy. Only the card #07 benchmark can show that.
    accuracyBenchmarked: false as const,
    status:
      issues.length || items.some((i) => i.issues.length)
        ? ("needs_review" as const)
        : ("parsed" as const),
    issues: [...new Set(issues)],
    items,
    outsideItems,
  };
}
export type ParsedItems = ReturnType<typeof finish>;

/**
 * Extracted text that no quotation covers. Throws if two quotations overlap.
 * Only the "Department:" label is expected to be left over.
 */
export function uncoveredText(result: Extraction, parsed: ParsedItems) {
  const quotes = parsed.items.flatMap((i) => [
    i.printedNumber,
    i.title,
    ...(i.presenter ? [i.presenter] : []),
    ...(i.department ? [i.department] : []),
    ...i.attachments.map((a) => a.title),
    ...i.uninterpreted,
  ]);
  const text = result.parts.map((p) => p.text).join("\n");
  const refs = [...quotes, ...parsed.outsideItems].flatMap((q) => q.refs);
  let end = 0;
  let left = "";
  for (const ref of refs.sort((a, b) => a.charStart - b.charStart)) {
    if (ref.charStart < end) throw Error("Overlapping quotations");
    left += text.slice(end, ref.charStart);
    end = ref.charEnd;
  }
  return (left + text.slice(end)).replaceAll("Department:", "").trim();
}
