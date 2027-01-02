import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { readOriginal, type DocumentVersion } from "../documents/archive.mts";
import { cite, extract } from "./extract.mts";

function fixture(bytes: Buffer, pdf = false): DocumentVersion {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const url =
    "https://co-comal-tx.granicus.com/" +
    (pdf ? "Agenda" : "Minutes") +
    "Viewer.php?view_id=1&clip_id=77";
  return {
    id: "00000000-0000-4000-8000-000000000077",
    meeting: "granicus:view=1:clip=77",
    kind: pdf ? "agenda" : "minutes",
    sourceUrl: url,
    resolvedUrl: url,
    sha256,
    byteSize: bytes.length,
    contentType: pdf ? "application/pdf" : "text/html",
    retrievedAt: "2026-01-01T00:00:00Z",
    supersedesId: null,
    objectPath: "sha256/" + sha256,
  };
}
const heading = "<h1>Synthetic Comal County Commissioners Court minutes</h1>";
const table =
  '<table><tr><td class="numberspace">1)</td><td>Example &amp;   sample<br>amount $12.34</td></tr></table>';
const body = heading + table + "<p>Additional synthetic text for testing whitespace only.</p>";
function html(s: string) {
  const bytes = Buffer.from(s);
  return extract(fixture(bytes), bytes);
}
test("links a normalized excerpt to the raw section and source HTML table", () => {
  const result = html(body);
  const part = result.parts[1]!;
  const quote = "Example & sample amount $12.34";
  const start = part.start + part.text.indexOf(quote);
  const ref = cite(result, start, start + quote.length);
  expect(ref).toMatchObject({
    excerpt: quote,
    documentVersionId: result.documentVersionId,
    pageNumber: null,
    sectionLabel: "Table 1",
    htmlStart: heading.length,
  });
  expect(part.raw.slice(ref.rawStart, ref.rawEnd)).toBe("Example &   sample\namount $12.34");
  expect(() => cite(result, 0, start + 1)).toThrow(/cross-section/);
  expect(() => cite(result, start, start)).toThrow();
});
test("drops scripts, styles, active elements, handlers and hidden content without interpreting text", () => {
  const result = html(
    body +
      '<script>unsafe()</script><iframe src="unsafe"></iframe><style>unsafe</style><a onclick="unsafe()">Keep this</a><span hidden>unsafe</span><svg><text>unsafe</text></svg>',
  );
  expect(JSON.stringify(result)).not.toContain("unsafe");
  expect(result.parts.at(-1)?.text).toContain("Keep this");
});
test.each([
  "",
  "<h1>Access denied</h1>",
  body.replace("1)", ""),
  body.replace("</table>", "<tr><td>missing column</td></tr></table>"),
  body + "�",
  heading + "text without tables".repeat(20),
])("holds empty or suspect HTML for review %#", (input) => {
  const result = html(input);
  expect(result.status).toBe("needs_review");
  expect(() => cite(result, 0, 1)).toThrow(/review/);
});
test("refuses an incorrect archive version or corrupt object", async () => {
  const bytes = Buffer.from(body);
  const version = fixture(bytes);
  const storage = {
    read: async (path: string) =>
      path.endsWith("first.json")
        ? Buffer.from(JSON.stringify(version))
        : path === version.objectPath
          ? Buffer.from("broken")
          : null,
  };
  await expect(readOriginal(storage, version.meeting, version.kind)).rejects.toThrow(/mismatched/);
  await expect(
    readOriginal(storage, version.meeting, version.kind, "00000000-0000-4000-8000-000000000078"),
  ).rejects.toThrow(/not archived/);
  expect(() => extract(version, Buffer.alloc(bytes.length))).toThrow(/integrity/);
});

// Build a real two-page PDF with an xref table. No network access or external fixtures.
function samplePdf(blank = false) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
  ];
  for (const content of [6, 7])
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents ${content} 0 R >>`,
    );
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  for (const n of [1, 2]) {
    const data =
      blank && n === 2
        ? ""
        : "BT /F1 12 Tf 40 720 Td (Synthetic public meeting agenda test page " + n + ") Tj ET";
    objects.push("<< /Length " + data.length + " >>\nstream\n" + data + "\nendstream");
  }
  let file = "%PDF-1.4\n";
  const refs = ["0000000000 65535 f "];
  for (const [i, obj] of objects.entries()) {
    refs.push(String(file.length).padStart(10, "0") + " 00000 n ");
    file += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  }
  const offset = file.length;
  return Buffer.from(
    file +
      "xref\n0 8\n" +
      refs.join("\n") +
      "\ntrailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n" +
      offset +
      "\n%%EOF\n",
  );
}
test("maps a citation to page two using Poppler", () => {
  const bytes = samplePdf();
  const r = extract(fixture(bytes, true), bytes);
  expect(r.issues).toEqual([]);
  expect(r.parts).toHaveLength(2);
  const p = r.parts[1]!;
  expect(cite(r, p.start, p.start + p.text.length)).toMatchObject({
    pageNumber: 2,
    excerpt: "Synthetic public meeting agenda test page 2",
  });
});
test("preserves an empty page and holds the document without OCR", () => {
  const bytes = samplePdf(true);
  const r = extract(fixture(bytes, true), bytes);
  expect(r).toMatchObject({ ocr: false, status: "needs_review" });
  expect(r.parts[1]?.issues).toContain("empty-or-scanned");
});
test("routes damaged PDFs to review", () => {
  const bytes = Buffer.from("%PDF-1.7\nbroken\n%%EOF");
  expect(extract(fixture(bytes, true), bytes).status).toBe("needs_review");
});

test("citations preserve UTF-16 coordinates, raw spacing and distinct Unicode spellings", () => {
  const text = "Café Cafe\u0301 👩🏽‍💻 東京";
  const result = html(body.replace("Example &amp;   sample", "📍   " + text));
  const part = result.parts[1]!;
  const start = part.start + part.text.indexOf(text);
  const ref = cite(result, start, start + text.length);
  expect(ref.excerpt).toBe(text);
  expect(ref.charEnd - ref.charStart).toBe(text.length);
  expect(ref.rawStart).toBe(part.raw.indexOf(text));
  expect(part.raw.slice(ref.rawStart, ref.rawEnd)).toBe(text);
  expect([...part.text.slice(0, start - part.start)].length).toBe(start - part.start - 1);
});

test.each(["📍", "e\u0301", "👩🏽‍💻", "🇲🇽"])("rejects both boundaries inside %s", (cluster) => {
  const result = html(body.replace("Example", cluster));
  const part = result.parts[1]!;
  const start = part.start + part.text.indexOf(cluster);
  expect(cite(result, start, start + cluster.length).excerpt).toBe(cluster);
  for (let offset = 1; offset < cluster.length; offset++) {
    expect(() => cite(result, start, start + offset)).toThrow(/grapheme/);
    expect(() => cite(result, start + offset, start + cluster.length)).toThrow(/grapheme/);
  }
});

test("a corrupted raw or normalized string cannot silently become a replacement character", () => {
  for (const field of ["text", "raw"] as const) {
    const result = html(body);
    const part = result.parts[1]!;
    const start = part.start + part.text.indexOf("Example");
    part[field] = part[field].replace("Example", "\ud800xample");
    expect(() => cite(result, start, start + 7)).toThrow(/Unicode/);
  }
});
