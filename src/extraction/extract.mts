import { createHash } from "node:crypto";
import type { DocumentVersion } from "../documents/archive.mts";
import { limit } from "../documents/download.mts";
import { parseHtml, parsePdf, type Parsed, type Part } from "./formats.mts";

export const parserVersion = "legation-text-v2";
function normalize(part: Part) {
  const issues = [...part.issues];
  // Each word preserves its exact spelling. Only whitespace changes.
  const words: string[] = [];
  const offsets: { start: number; rawStart: number; length: number }[] = [];
  let start = 0;
  for (const m of part.raw.matchAll(/\S+/gu)) {
    const word = m[0];
    offsets.push({ start, rawStart: m.index, length: word.length });
    words.push(word);
    start += word.length + 1;
  }
  const text = words.join(" ");
  if (!text) issues.push("empty-or-scanned");
  else if (part.pageNumber !== null && (words.length < 5 || text.length < 32))
    issues.push("sparse-page");
  if (
    /[\uFFFD\p{Cc}\p{Co}]/u.test(text) ||
    /(?:\(cid:\d+\)|\S{150,}|[|?]{4,})/u.test(text) ||
    (text.length > 50 && (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < text.length * 0.3)
  )
    issues.push("corrupt-text");
  const pipes = part.raw
    .split("\n")
    .filter((line) => line.includes("|"))
    .map((line) => line.split("|").length);
  if (pipes.length >= 2 && new Set(pipes).size > 1) issues.push("irregular-table");
  return { ...part, text, offsets, issues };
}
export function extract(version: DocumentVersion, bytes: Buffer) {
  if (
    bytes.length !== version.byteSize ||
    createHash("sha256").update(bytes).digest("hex") !== version.sha256
  )
    throw Error("Document integrity failure");
  let parsed: Parsed = { engine: "none", issues: ["unsupported-format"], parts: [] };
  try {
    if (bytes.length > limit) parsed.issues = ["size-limit"];
    else if (version.contentType === "application/pdf") parsed = parsePdf(bytes);
    else if (version.contentType === "text/html" && version.kind === "minutes")
      parsed = parseHtml(bytes);
  } catch {
    parsed.issues = ["parser-unavailable-or-failed"];
  }
  let cursor = 0;
  const parts = parsed.parts.map((p) => {
    const part = normalize(p);
    const start = cursor;
    cursor += part.text.length + 1;
    return { ...part, start };
  });
  const issues = new Set([...parsed.issues, ...parts.flatMap((p) => p.issues)]);
  if (!parts.length || !parts.some((p) => p.text)) issues.add("empty-or-scanned");
  if (version.contentType === "text/html") {
    const text = parts.map((p) => p.text).join(" ");
    if (
      !/commissioners['’]? court/i.test(text) ||
      !/(comal|county clerk)/i.test(text) ||
      !/(minutes|attest)/i.test(text) ||
      text.length < 100
    )
      issues.add("unrecognized-minutes");
  }
  return {
    documentVersionId: version.id,
    sourceUrl: version.sourceUrl,
    sha256: version.sha256,
    parserVersion,
    engine: parsed.engine,
    ocr: false,
    status: issues.size ? "needs_review" : "extracted",
    issues: [...issues],
    parts,
  };
}
export type Extraction = ReturnType<typeof extract>;

// Preserve original code units. Never repair malformed input or expand a citation.
const graphemes = new Intl.Segmenter("und", { granularity: "grapheme" });
function checkBoundaries(text: string, start: number, end: number) {
  if (!text.isWellFormed() || text.includes("\0")) throw Error("Invalid Unicode citation text");
  const segments = graphemes.segment(text);
  for (const offset of [start, end]) {
    if (offset !== text.length && segments.containing(offset)?.index !== offset)
      throw Error("Citation splits a grapheme");
  }
}

// Inputs are zero-based, half-open UTF-16 offsets in normalized document text (one newline between parts).
export function cite(result: Extraction, charStart: number, charEnd: number) {
  if (result.status !== "extracted") throw Error("Extraction requires review");
  const part = result.parts.find((p) => charStart >= p.start && charEnd <= p.start + p.text.length);
  if (
    !part ||
    !Number.isSafeInteger(charStart) ||
    !Number.isSafeInteger(charEnd) ||
    charStart >= charEnd
  )
    throw Error("Invalid or cross-section citation");
  const a = charStart - part.start,
    b = charEnd - part.start;
  function rawOffset(index: number) {
    const tokens = part!.offsets;
    let low = 0,
      high = tokens.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (tokens[mid]!.start <= index) low = mid + 1;
      else high = mid;
    }
    const token = tokens[low - 1];
    if (!token || index >= token.start + token.length)
      throw Error("Citation must start and end on text");
    return token.rawStart + index - token.start;
  }
  const rawStart = rawOffset(a),
    rawEnd = rawOffset(b - 1) + 1;
  checkBoundaries(part.text, a, b);
  checkBoundaries(part.raw, rawStart, rawEnd);
  const excerpt = part.text.slice(a, b);
  if (part.raw.slice(rawStart, rawEnd).replace(/\s+/gu, " ") !== excerpt)
    throw Error("Unresolvable citation");
  return {
    documentVersionId: result.documentVersionId,
    parserVersion: result.parserVersion,
    engine: result.engine,
    pageNumber: part.pageNumber,
    sectionLabel: part.sectionLabel,
    htmlStart: part.htmlStart,
    charStart,
    charEnd,
    rawStart,
    rawEnd,
    excerpt,
  };
}
