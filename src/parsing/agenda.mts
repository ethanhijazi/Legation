import type { DocumentVersion } from "../documents/archive.mts";
import type { Extraction } from "../extraction/extract.mts";
import * as read from "./items.mts";
import type { Item, Line, Section } from "./items.mts";

interface Draft {
  lines: Line[];
  section: Section | null;
  issues: string[];
}
const executiveSession = /^\d+\. EXECUTIVE SESSIONS?:?$/i;
const numbered = /^(\d{1,3})\.(?: |$)/;
const looksNumbered = /^\d{1,3}[A-Za-z]?[.)](?: |$)/;
const fileName = /\S\.(?:pdf|docx?|xlsx?|pptx?|png|jpe?g|tiff?)$/i;
// Two files can share one printed line: "Letter.pdf Grant.pdf".
const eachFile = /\S.*?\.(?:pdf|docx?|xlsx?|pptx?|png|jpe?g|tiff?)(?= |$)/gi;
const closing = /^(?:NOTE:|SIGNED:|I, the undersigned\b)/;

/** Reads the column layout of a digital agenda PDF. Unclear lines are flagged for review. */
export function parseAgenda(version: DocumentVersion, result: Extraction) {
  read.assertInputs(version, result, "agenda");
  const lines = read.readLines(result);
  const issues: string[] = [];
  const items: Item[] = [];
  const used = new Set<Line>();
  const seen = new Set<string>();
  let section: Section | null = null;
  let current = null as Draft | null;
  let closed = false;

  function close() {
    if (!current) return;
    current.lines.forEach((line) => used.add(line));
    items.push(build(result, current.lines, current.section, current.issues));
    current = null;
  }
  for (const line of lines) {
    const heading = read.readHeading(line.text);
    if (heading) {
      close();
      if (closed) issues.push("content-after-closing");
      if (heading.continued && !seen.has(heading.key)) issues.push("continued-without-start");
      seen.add(heading.key);
      section = {
        key: heading.key,
        label: heading.label,
        heading: read.quoteLines(result, [line]),
      };
      continue;
    }
    const open: Draft | null = current;
    const first = open?.lines[0];
    // On the same page a new number sits left of the title column. Wrapped text does not.
    const samePage = first?.part === line.part;
    const outdented = !open || !samePage || line.indent < titleColumn(result, first!);
    if (numbered.test(line.text) && outdented) {
      close();
      if (closed) issues.push("content-after-closing");
      current = { lines: [line], section, issues: [] };
      continue;
    }
    if (closing.test(line.text)) {
      close();
      closed = true;
      continue;
    }
    if (!open) {
      // The preamble and closing are kept in outsideItems. A lost item is an error.
      if (section && looksNumbered.test(line.text)) issues.push("unparsed-number");
      continue;
    }
    const executive = executiveSession.test(first!.text);
    // An executive session can list its own numbered topics, indented under the heading.
    if (looksNumbered.test(line.text) && !(executive && samePage && !outdented))
      open.issues.push("ambiguous-number");
    // Executive sessions print legal text in their own columns under the heading.
    else if (samePage && outdented && !executive) open.issues.push("unexpected-line-position");
    if (/^[A-Z][A-Z ]*:$/.test(line.text)) open.issues.push("unrecognized-heading");
    if (/^(?:page )?\d+(?: of \d+)?$/i.test(line.text)) open.issues.push("possible-page-number");
    open.lines.push(line);
  }
  close();
  return read.finish(version, result, items, issues, read.quoteRest(result, lines, used));
}

function titleColumn(result: Extraction, line: Line) {
  const part = result.parts[line.part]!;
  const token = part.offsets.findIndex((o) => part.start + o.start === line.start);
  const number = part.offsets[token]!;
  const title = part.offsets[token + 1];
  if (!title || part.start + title.start > line.end) return line.indent + number.length + 1;
  return line.indent + title.rawStart - number.rawStart;
}

/** "Non-" at the end of a line and "Capital" on the next is one word. The refs stay verbatim. */
function joinHyphens(text: string, start: number, lines: Line[]) {
  const breaks = new Set(lines.slice(0, -1).map((line) => line.end - start));
  return text.replace(/(?<=[A-Za-z]-) (?=[A-Za-z])/g, (space, at: number) =>
    breaks.has(at) ? "" : space,
  );
}

function build(result: Extraction, lines: Line[], section: Section | null, issues: string[]): Item {
  const [first, ...rest] = lines as [Line, ...Line[]];
  const itemNumber = first.text.match(numbered)![1]!;
  const numberEnd = first.start + itemNumber.length + 1;
  const printedNumber = read.quote(result, first.start, numberEnd);
  const executive = executiveSession.test(first.text);
  let split = executive
    ? 0
    : rest.findIndex((l) => read.isPresenter(l.text) || fileName.test(l.text));
  if (split < 0) split = rest.length;
  const titleEnd = split ? rest[split - 1]!.end : first.end;
  // A number with nothing beside it has no title that we can safely name.
  const bare = first.end === numberEnd;
  if (bare) issues.push("missing-title");
  const titleStart = bare ? first.start : numberEnd + 1;
  const title = read.quote(result, titleStart, titleEnd);
  // A wrapped file name or presenter would otherwise pass as part of the title.
  if (!executive && !/(?:[.?!]\)?|\(Pct\. \d\))$/.test(title.text))
    issues.push("unclear-title-end");

  let presenter: Item["presenter"] = null;
  const attachments: Item["attachments"] = [];
  const unclear: Line[] = [];
  for (const line of rest.slice(split)) {
    const value = read.quoteLines(result, [line]);
    if (executive) unclear.push(line);
    else if (read.isPresenter(line.text) && !presenter && !attachments.length) presenter = value;
    else if (fileName.test(line.text))
      for (const file of line.text.matchAll(eachFile)) {
        const start = line.start + file.index;
        const name = read.quote(result, start, start + file[0].length);
        attachments.push({ title: name, url: null });
      }
    else {
      unclear.push(line);
      issues.push("unclassified-line");
    }
  }
  const { issue, ...kind } = read.classify(title.text, section);
  if (issue) issues.push(issue);
  const known = new Set(rest.filter((line) => !unclear.includes(line)));
  return {
    key: null,
    section,
    itemNumber,
    printedNumber,
    title: { ...title, text: joinHyphens(title.text, titleStart, lines.slice(0, split + 1)) },
    ...kind,
    presenter,
    department: null,
    facts: read.readFacts(result, title),
    attachments,
    uninterpreted: read.quoteRest(result, rest, known),
    issues: [...new Set(issues)],
  };
}
