import { createHash } from "node:crypto";
import { load } from "cheerio";
import type { DocumentVersion } from "../documents/archive.mts";
import type { Extraction } from "../extraction/extract.mts";
import * as read from "./items.mts";
import type { Item, Line, Section } from "./items.mts";

const squash = (text: string) => text.replace(/\s+/gu, "");

/**
 * Granicus minutes mark titles, numbers and attachments in the HTML. The markup shows what
 * each piece of text is. Every value is still quoted from the verified extraction.
 * Motions, votes and outcomes stay uninterpreted until card #12.
 */
export function parseMinutes(version: DocumentVersion, result: Extraction, bytes: Buffer) {
  read.assertInputs(version, result, "minutes");
  if (createHash("sha256").update(bytes).digest("hex") !== version.sha256)
    throw Error("Document integrity failure");
  // Minutes before the HTML format are PDFs with another layout. The pilot does not need them.
  if (version.contentType !== "text/html")
    return read.finish(version, result, [], ["pdf-minutes-not-supported"], []);
  const $ = load(bytes.toString("utf8"));
  const lines = read.readLines(result);
  const issues: string[] = [];
  const drafts: { item: Item; first: number; used: Set<Line> }[] = [];
  const boundaries: number[] = [];
  const seen = new Set<string>();
  let section: Section | null = null;
  let cursor = 0;

  // Move forward only, and match whole lines, so a mention in the discussion is not a title.
  function locate(text: string) {
    const target = squash(text);
    if (!target) return null;
    for (let i = cursor; i < lines.length; i++) {
      let found = "";
      for (let j = i; j < lines.length && lines[j]!.part === lines[i]!.part; j++) {
        found += squash(lines[j]!.text);
        if (found === target) {
          cursor = j + 1;
          return { first: i, lines: lines.slice(i, j + 1) };
        }
        if (!target.startsWith(found)) break;
      }
    }
    issues.push("unlocated-text");
    return null;
  }

  const numberCells = $("td.numberspace").length;
  const marks = 'td.numberspace, strong, a.Document, a[href*="MetaViewer.php"]';
  for (const element of $(marks).toArray()) {
    const node = $(element);
    const draft = drafts.at(-1);
    if (node.is("a")) {
      const text = node.text();
      const at = locate(text);
      if (!at) continue;
      if (!draft) issues.push("attachment-without-item");
      else {
        const url = attachmentUrl(node.attr("href"), version.meeting);
        if (!url) draft.item.issues.push("unexpected-attachment-link");
        draft.item.attachments.push({ title: read.quoteLines(result, at.lines), url });
        at.lines.forEach((line) => draft.used.add(line));
      }
      continue;
    }
    if (node.is("strong")) {
      // Headings are bold, with or without a video link. Most other bold text is discussion.
      if (node.closest("td").length || node.parents("strong").length) continue;
      const text = node.text();
      const heading = read.readHeading(text.replace(/\s+/gu, " ").trim());
      const at = heading && locate(text);
      if (!heading || !at) continue;
      if (heading.continued && !seen.has(heading.key)) issues.push("continued-without-start");
      seen.add(heading.key);
      section = {
        key: heading.key,
        label: heading.label,
        heading: read.quoteLines(result, at.lines),
      };
      boundaries.push(at.first);
      continue;
    }
    // Items that a part of a split meeting did not reach have bold titles without a link.
    const cell = node.next("td");
    const linked = cell.find("a.Agenda").first();
    const titleNode = linked.length ? linked : cell.find("strong").first();
    const text = titleNode.text().trim() === "Department:" ? "" : titleNode.text();
    const printed = node.text().trim();
    const itemNumber = printed.match(/^(\d{1,3})[.)]$/)?.[1];
    const atNumber = itemNumber ? locate(printed) : null;
    const atTitle = atNumber && text ? locate(text) : null;
    if (!itemNumber || !atNumber || !atTitle) {
      issues.push("unparsed-item");
      continue;
    }
    const used = new Set([...atNumber.lines, ...atTitle.lines]);
    const titleLines = [...atTitle.lines];
    const presenter =
      titleLines.length > 1 && read.isPresenter(titleLines.at(-1)!.text) ? titleLines.pop()! : null;
    const title = read.quoteLines(result, titleLines);
    const next = lines[cursor];
    let department: Item["department"] = null;
    if (next?.text.startsWith("Department: ") && squash(cell.text()).includes(squash(next.text))) {
      department = read.quote(result, next.start + "Department: ".length, next.end);
      used.add(next);
      cursor++;
    }
    const { issue, ...kind } = read.classify(title.text, section);
    drafts.push({
      first: atNumber.first,
      used,
      item: {
        key: null,
        section,
        itemNumber,
        printedNumber: read.quoteLines(result, atNumber.lines),
        title,
        ...kind,
        presenter: presenter && read.quoteLines(result, [presenter]),
        department,
        facts: read.readFacts(result, title),
        attachments: [],
        uninterpreted: [],
        issues: issue ? [issue] : [],
      },
    });
    boundaries.push(atNumber.first);
  }
  const tables = result.parts.filter((p) => p.sectionLabel?.startsWith("Table ")).length;
  if (drafts.length !== numberCells || drafts.length !== tables) issues.push("unparsed-item");

  // The clerk's attestation follows the last item but is not part of it.
  const lastItem = drafts.at(-1)?.first ?? 0;
  const attestation = lines.findIndex((l, i) => i > lastItem && l.text === "STATE OF TEXAS");
  boundaries.push(attestation < 0 ? lines.length : attestation);
  const inside = new Set<Line>();
  for (const { item, first, used } of drafts) {
    const own = lines.slice(first, Math.min(...boundaries.filter((b) => b > first)));
    own.forEach((line) => inside.add(line));
    item.uninterpreted = read.quoteRest(result, own, used);
  }
  return read.finish(
    version,
    result,
    drafts.map((d) => d.item),
    issues,
    read.quoteRest(result, lines, inside),
  );
}

function attachmentUrl(href: string | undefined, meeting: string) {
  if (!href || !URL.canParse(href)) return null;
  const url = new URL(href);
  const [, type, id] = meeting.match(/:(clip|event)=(\d+)$/) ?? [];
  const valid =
    url.origin === "https://co-comal-tx.granicus.com" &&
    url.pathname === "/MetaViewer.php" &&
    url.searchParams.get("view_id") === "1" &&
    url.searchParams.get(type + "_id") === id &&
    /^\d+$/.test(url.searchParams.get("meta_id") ?? "");
  return valid ? url.href : null;
}
