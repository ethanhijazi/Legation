import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import type { DocumentVersion } from "../documents/archive.mts";
import { cite, extract } from "../extraction/extract.mts";
import { parseAgenda } from "./agenda.mts";
import { classify, type ParsedItems, readHeading, uncoveredText } from "./items.mts";
import { parseMinutes } from "./minutes.mts";

// All documents here are synthetic. No county records or network access.
function version(bytes: Buffer, kind: "agenda" | "minutes", clip: number): DocumentVersion {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const url = `https://co-comal-tx.granicus.com/${kind === "agenda" ? "Agenda" : "Minutes"}Viewer.php?view_id=1&clip_id=${clip}`;
  return {
    id: "00000000-0000-4000-8000-000000000077",
    meeting: "granicus:view=1:clip=" + clip,
    kind,
    sourceUrl: url,
    resolvedUrl: url,
    sha256,
    byteSize: bytes.length,
    contentType: kind === "agenda" ? "application/pdf" : "text/html",
    retrievedAt: "2026-01-01T00:00:00Z",
    supersedesId: null,
    objectPath: "sha256/" + sha256,
  };
}

/** Prints fixed-width lines on real PDF pages, so Poppler rebuilds the columns. */
function pdf(pages: string[]) {
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
  ];
  pages.forEach((page, i) => {
    const shown = page
      .split("\n")
      .map((l) => "(" + l.replace(/[\\()]/g, "\\$&") + ") Tj T*")
      .join("\n");
    const data = `BT /F1 8 Tf 10 TL 20 760 Td\n${shown}\nET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${data.length} >>\nstream\n${data}\nendstream`,
    );
  });
  let file = "%PDF-1.4\n";
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  objects.forEach((object, i) => {
    xref += String(file.length).padStart(10, "0") + " 00000 n \n";
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const start = file.length;
  return Buffer.from(
    `${file}${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`,
  );
}
function agenda(pages: string[], clip = 77) {
  const bytes = pdf(pages);
  const v = version(bytes, "agenda", clip);
  const text = extract(v, bytes);
  expect(text.issues).toEqual([]);
  return { text, parsed: parseAgenda(v, text) };
}
const row = (n: string, title: string) =>
  `<table><tr><td class="numberspace">${n}</td><td><a class="Agenda" name="x">${title}</a><br><br><strong>Department:</strong> Sample Office</td></tr></table>`;
const head = (text: string) => `<strong><a class="Agenda">${text}</a></strong>`;
const file = (name: string, clip = 77) =>
  `<div><a class="Document" href="https://co-comal-tx.granicus.com/MetaViewer.php?view_id=1&clip_id=${clip}&meta_id=5">${name}</a></div>`;
function minutes(body: string) {
  const bytes = Buffer.from(
    `<html><body><h1>Synthetic Comal County Commissioners Court minutes for tests</h1>${body}<div>STATE OF TEXAS</div><div>Synthetic attestation</div></body></html>`,
  );
  const v = version(bytes, "minutes", 77);
  const text = extract(v, bytes);
  expect(text.issues).toEqual([]);
  return { text, parsed: parseMinutes(v, text, bytes), v, bytes };
}
const keys = (parsed: ParsedItems) => parsed.items.map((i) => i.key?.split("clip=")[1] ?? null);

const pageOne = `
                 NOTICE OF SYNTHETIC MEETING
8:30 AM ACTION AGENDA:
The following subjects will be discussed, considered, and acted upon:

    1.      Approve Sample Claims.

    2.      Proclamation recognizing October 2-3, 2026 as Sample Week.
            Sample Week.docx

WORKSHOP AGENDA:

    1.      Citizen Comments. (Limited to three (3) minutes.)`;
const pageTwo = `
    2.   Reports by Staff on items of interest.
ACTION AGENDA CONTINUED:

    3.   PUBLIC HEARING to consider a sample road.
         (Sam Sample, County Engineer)
         Legal Notice.pdf
    4.   Discuss and consider approval of a sample contract in the amount of $1,234.50 for a
         term that crosses`;
const pageThree = `
         onto the next page in October 2027. (Pct. 1).
         (Sam Sample, County Engineer)
         Pct. 1 - Contract.pdf
         Pct. 1 - Plat.PDF

    5.   EXECUTIVE SESSIONS:
         The Court may convene in a closed session.
             (A) Deliberate a sample matter.
NOTE: Synthetic closing text.`;

test("keeps repeated numbers apart by section, including a section that resumes", () => {
  const { parsed } = agenda([pageOne, pageTwo, pageThree]);
  expect(parsed.status).toBe("parsed");
  expect(keys(parsed)).toEqual([
    "77/action/1",
    "77/action/2",
    "77/workshop/1",
    "77/workshop/2",
    "77/action/3",
    "77/action/4",
    "77/action/5",
  ]);
  expect(parsed.items[2]).toMatchObject({
    itemNumber: "1",
    printedNumber: { text: "1." },
    section: { label: "WORKSHOP AGENDA" },
  });
  expect(parsed.items[4]?.section?.heading.text).toBe("ACTION AGENDA CONTINUED:");
});
test("keeps the same section and number apart in different meetings", () => {
  const first = agenda([pageOne], 77).parsed;
  const second = agenda([pageOne], 78).parsed;
  expect(first.items[0]?.key).toBe("granicus:view=1:clip=77/action/1");
  expect(second.items[0]?.key).toBe("granicus:view=1:clip=78/action/1");
});
test("gives the agenda and minutes the same key although their printed times differ", () => {
  expect(readHeading("8:30 AM ACTION AGENDA:")).toEqual(readHeading("8:31 AM ACTION AGENDA:"));
  expect(readHeading("ACTION AGENDA CONTINUED:")).toMatchObject({ key: "action", continued: true });
  expect(readHeading("9:00 AM SPECIAL AGENDA:")?.key).toBe("special");
  expect(readHeading("The action agenda:")).toBeNull();
});

const section = (heading: string, ...items: string[]) =>
  [
    "Synthetic Commissioners Court agenda page for unit tests",
    heading,
    ...items.map((i) => "    " + i),
  ].join("\n");
test("refuses to choose between duplicate numbers in one section", () => {
  const { parsed } = agenda([
    section("ACTION AGENDA:", "1.   Approve one.", "1.   Approve another."),
  ]);
  expect(parsed.status).toBe("needs_review");
  expect(keys(parsed)).toEqual([null, null]);
  expect(parsed.items[0]?.issues).toContain("duplicate-number-in-section");
});
test.each([
  [
    "a skipped number",
    section("ACTION AGENDA:", "1.   Approve one.", "3.   Approve three."),
    "unexpected-number",
  ],
  ["no section heading", section("CALL TO ORDER:", "1.   Approve one."), "missing-section"],
  [
    "a lettered number",
    section("ACTION AGENDA:", "1.   Approve one.", "1A.  Approve more."),
    "ambiguous-number",
  ],
  [
    "a wrapped file name",
    section("ACTION AGENDA:", "1.   Approve one.", "     A long file", "     name.pdf"),
    "unclear-title-end",
  ],
  [
    "a page number",
    section("ACTION AGENDA:", "1.   Approve one for", "     12"),
    "possible-page-number",
  ],
  [
    "an unknown heading",
    section("ACTION AGENDA:", "1.   Approve one.", "OTHER MATTERS:"),
    "unrecognized-heading",
  ],
  [
    "a continued section that never started",
    section("ACTION AGENDA CONTINUED:", "1.   Approve one."),
    "continued-without-start",
  ],
  [
    "action wording in a workshop",
    section("WORKSHOP AGENDA:", "1.   Consider approval of a sample."),
    "action-wording-in-workshop",
  ],
  [
    "an item after the closing",
    section("ACTION AGENDA:", "1.   Approve one.", "NOTE: Closing.", "2.   Approve two."),
    "content-after-closing",
  ],
])("sends %s to review", (_, page, issue) => {
  const { parsed } = agenda([page]);
  expect(parsed.status).toBe("needs_review");
  expect([...parsed.issues, ...parsed.items.flatMap((i) => i.issues)]).toContain(issue);
});
test("does not mistake a wrapped line that starts with a number for an item", () => {
  const { parsed } = agenda([
    section("ACTION AGENDA:", "1.   Approve the sample bond ending in", "     22. (Pct. 1)."),
  ]);
  expect(parsed.items).toHaveLength(1);
  expect(parsed.items[0]?.issues).toContain("ambiguous-number");
});

test("accepts layouts found on the development meetings", () => {
  const { parsed } = agenda([
    section(
      "ACTION AGENDA:",
      "1.   Approve a sample transfer.",
      "     (Samuel (Sam) Sample, Case Manager)",
      "2.   Approve a sample plat. (Pct. 1)",
      "     Plat.pdf",
      "3.   EXECUTIVE SESSIONS:",
      "     (C) Deliberate a sample matter.",
      "         1. Receive advice about a sample.",
    ),
  ]);
  expect(parsed.status).toBe("parsed");
  expect(parsed.items.map((i) => i.itemNumber)).toEqual(["1", "2", "3"]);
  expect(parsed.items[0]?.presenter?.text).toBe("(Samuel (Sam) Sample, Case Manager)");
  expect(parsed.items[1]?.title.text).toBe("Approve a sample plat. (Pct. 1)");
  expect(parsed.items[2]?.uninterpreted[0]?.text).toContain("1. Receive advice");
});
test("splits a title at a page break and cites both pages", () => {
  const { parsed, text } = agenda([pageOne, pageTwo, pageThree]);
  const item = parsed.items[5]!;
  expect(item.title.text).toBe(
    "Discuss and consider approval of a sample contract in the amount of $1,234.50 for a term that crosses onto the next page in October 2027. (Pct. 1).",
  );
  expect(item.title.refs.map((r) => r.pageNumber)).toEqual([2, 3]);
  expect(item.presenter?.text).toBe("(Sam Sample, County Engineer)");
  expect(item.attachments.map((a) => a.title.text)).toEqual([
    "Pct. 1 - Contract.pdf",
    "Pct. 1 - Plat.PDF",
  ]);
  expect(item.facts.map((f) => [f.key, f.value.text, f.value.refs[0]?.pageNumber])).toEqual([
    ["amount", "$1,234.50", 2],
    ["date", "October 2027", 3],
  ]);
  for (const ref of item.title.refs) expect(cite(text, ref.charStart, ref.charEnd)).toEqual(ref);
});
test("separates kinds and leaves missing details empty", () => {
  const { parsed } = agenda([pageOne, pageTwo, pageThree]);
  expect(parsed.items.map((i) => [i.kind, i.kindBasis])).toEqual([
    ["actionable_proposal", "title"],
    ["actionable_proposal", "section"],
    ["discussion_informational", "section"],
    ["discussion_informational", "section"],
    ["public_hearing", "title"],
    ["actionable_proposal", "title"],
    ["executive_session", "title"],
  ]);
  expect(parsed.items[0]).toMatchObject({
    presenter: null,
    department: null,
    consentGroup: null,
    facts: [],
    attachments: [],
  });
  expect(parsed.items[6]).toMatchObject({
    title: { text: "EXECUTIVE SESSIONS:" },
    uninterpreted: [
      { text: "The Court may convene in a closed session. (A) Deliberate a sample matter." },
    ],
  });
  expect(classify("Canvass of sample results.", null)).toMatchObject({ kind: "unknown" });
});
test("keeps consent items in their printed group", () => {
  const { parsed } = agenda([
    section("ACTION AGENDA:", "1.   Approve one.") +
      "\nCONSENT AGENDA:\n    1.   Approve a routine sample.\n    2.   Accept another sample.",
  ]);
  expect(parsed.status).toBe("parsed");
  expect(keys(parsed)).toEqual(["77/action/1", "77/consent/1", "77/consent/2"]);
  expect(parsed.items.map((i) => [i.kind, i.consentGroup])).toEqual([
    ["actionable_proposal", null],
    ["consent_routine", "CONSENT AGENDA"],
    ["consent_routine", "CONSENT AGENDA"],
  ]);
});

const minutesBody =
  head("8:31 AM ACTION AGENDA:") +
  row("1)", "Approve Sample Claims.") +
  "<div>A motion was made about the budget. All voting AYE.</div>" +
  file("Claims") +
  head("WORKSHOP AGENDA:") +
  row("1)", "Citizen Comments.") +
  "<div>No comments. A $500 estimate was mentioned.</div>" +
  head("ACTION AGENDA CONTINUED:") +
  row("2)", "Discuss and consider a sample for $20.<br>(Sam Sample, Director)");
test("reads minutes structure without interpreting motions or votes", () => {
  const { parsed } = minutes(minutesBody);
  expect(parsed.status).toBe("parsed");
  expect(keys(parsed)).toEqual(["77/action/1", "77/workshop/1", "77/action/2"]);
  expect(parsed.items[0]).toMatchObject({
    printedNumber: { text: "1)" },
    title: { text: "Approve Sample Claims." },
    department: { text: "Sample Office" },
    attachments: [
      { title: { text: "Claims" }, url: expect.stringContaining("clip_id=77&meta_id=5") },
    ],
    uninterpreted: [{ text: "A motion was made about the budget. All voting AYE." }],
  });
  // An amount from the discussion is not a fact about the proposal.
  expect(parsed.items[1]?.facts).toEqual([]);
  expect(parsed.items[2]).toMatchObject({
    title: { text: "Discuss and consider a sample for $20." },
    presenter: { text: "(Sam Sample, Director)" },
    facts: [{ key: "amount", value: { text: "$20" } }],
  });
  expect(JSON.stringify(parsed.items)).not.toMatch(/approved|decision|attestation/i);
  expect(parsed.accuracyBenchmarked).toBe(false);
});
test("reads items and headings that have no video link", () => {
  const unlinked = minutes(
    minutesBody
      .replace(/<a class="Agenda" name="x">(.*?)<\/a>/g, "<strong>$1</strong>")
      .replace(/<strong><a class="Agenda">(.*?)<\/a><\/strong>/g, "<strong>$1</strong>"),
  ).parsed;
  const linked = minutes(minutesBody).parsed;
  expect(unlinked.status).toBe("parsed");
  expect(keys(unlinked)).toEqual(keys(linked));
  expect(unlinked.items.map((i) => i.title.text)).toEqual(linked.items.map((i) => i.title.text));
});
test("names PDF minutes as unsupported", () => {
  const lines = ["Synthetic Commissioners Court minutes of Comal County", "ACTION AGENDA:"];
  const bytes = pdf([lines.join("\n")]);
  const v: DocumentVersion = { ...version(bytes, "minutes", 77), contentType: "application/pdf" };
  expect(parseMinutes(v, extract(v, bytes), bytes)).toMatchObject({
    status: "needs_review",
    issues: ["pdf-minutes-not-supported", "no-items"],
  });
});
test("holds minutes with items or attachments that cannot be read", () => {
  const lost = minutes(minutesBody.replace('<a class="Agenda" name="x">Citizen', "<a>Citizen"));
  expect(lost.parsed).toMatchObject({ status: "needs_review", issues: ["unparsed-item"] });
  const other = minutes(minutesBody.replace("clip_id=77&", "clip_id=78&"));
  expect(other.parsed.items[0]).toMatchObject({
    issues: ["unexpected-attachment-link"],
    attachments: [{ url: null }],
  });
});

test("accounts for every word once", () => {
  for (const { parsed, text } of [agenda([pageOne, pageTwo, pageThree]), minutes(minutesBody)]) {
    expect(uncoveredText(text, parsed)).toBe("");
    const lost = { ...parsed, items: parsed.items.slice(1) };
    expect(uncoveredText(text, lost)).toContain("Approve Sample Claims.");
    const repeated = { ...parsed, items: [...parsed.items, parsed.items[0]!] };
    expect(() => uncoveredText(text, repeated)).toThrow(/Overlapping/);
  }
});
test("refuses unreviewed extractions and mismatched documents", () => {
  const { v, text, bytes } = minutes(minutesBody);
  expect(() => parseAgenda(v, text)).toThrow(/Expected agenda/);
  expect(() => parseMinutes(v, { ...text, status: "needs_review" }, bytes)).toThrow(/review/);
  expect(() => parseMinutes({ ...v, sha256: "0" }, text, bytes)).toThrow(/different/);
  expect(() => parseMinutes(v, text, Buffer.from("changed"))).toThrow(/integrity/);
});

test("reads amounts before a comma, two files on one line and words split at a hyphen", () => {
  const { text, parsed } = agenda([
    `8:30 AM ACTION AGENDA:
    1.   Discuss and consider a sample grant for $29,260, to support FROM: Non-
         Capital Equipment and pre- existing work, plus $1,234.50, and $500.
         (Sam Sample, County Engineer)
         Letter_2026.03.01 (2).pdf Grant 380_SOGA.pdf
         Budget.pdf`,
  ]);
  const [item] = parsed.items;
  expect(item!.issues).toEqual([]);
  expect(item!.facts.map((f) => f.value.text)).toEqual(["$29,260", "$1,234.50", "$500"]);
  expect(item!.attachments.map((a) => a.title.text)).toEqual([
    "Letter_2026.03.01 (2).pdf",
    "Grant 380_SOGA.pdf",
    "Budget.pdf",
  ]);
  expect(item!.title.text).toContain("Non-Capital Equipment and pre- existing work");
  expect(item!.title.refs[0]!.excerpt).toContain("Non- Capital");
  expect(uncoveredText(text, parsed)).toBe("");
});

test("a superseding agenda cannot inherit item keys even with continuous numbering", () => {
  const bytes = pdf([pageOne, pageTwo, pageThree]);
  const source = version(bytes, "agenda", 77);
  const revision = { ...source, supersedesId: "00000000-0000-4000-8000-000000000076" };
  const text = extract(revision, bytes);
  const parsed = parseAgenda(revision, text);
  expect(parsed.status).toBe("needs_review");
  expect(parsed.supersedesId).toBe(revision.supersedesId);
  expect(parsed.issues).toContain("revised-agenda-needs-owner-review");
  expect(parsed.items).toHaveLength(7);
  for (const item of parsed.items) {
    expect(item.key).toBeNull();
    expect(item.issues).toContain("unresolved-revision-identity");
    expect(item.printedNumber.refs.length).toBeGreaterThan(0);
    expect(item.title.refs[0]?.documentVersionId).toBe(revision.id);
  }
  expect(uncoveredText(text, parsed)).toBe("");
});
