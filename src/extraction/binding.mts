import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { verifyInventoryReadback, type ArchiveInventory } from "../documents/reconcile.mts";
import { manifest } from "../documents/archive.mts";
import { cite, parserVersion, type Extraction } from "./extract.mts";

export interface ExtractionInput {
  meeting: string;
  kind: "agenda" | "minutes";
  extraction: Extraction;
  /** From the trusted extraction run, independent of the returned candidate. */
  expectedExtractionHash: string;
}

export function extractionHash(text: Extraction) {
  return createHash("sha256").update(JSON.stringify(text)).digest("hex");
}

/** Offline only. No parser process, archive access or database client. */
export function bindExtraction(inventory: ArchiveInventory, input: ExtractionInput) {
  const { heads } = verifyInventoryReadback(inventory);
  const head = heads.find((h) => h.meeting === input.meeting && h.kind === input.kind);
  const row = inventory.rows.find((r) => r.id === head?.id);
  if (!head || !row) throw Error("Missing selected version");
  const stream = createHash("sha256")
    .update(head.meeting + "/" + head.kind)
    .digest("hex");
  const path = "versions/" + stream + "/" + (row.supersedes_id ?? "first") + ".json";
  const bytes = inventory.objects.get(path);
  if (!bytes) throw Error("Missing head manifest");
  const version = manifest.strict().parse(JSON.parse(bytes.toString("utf8")));
  const text = structuredClone(input.extraction);
  const digest = extractionHash(text);
  if (
    version.id !== head.id ||
    text.documentVersionId !== version.id ||
    text.sourceUrl !== version.sourceUrl ||
    text.sha256 !== version.sha256 ||
    text.parserVersion !== parserVersion ||
    digest !== input.expectedExtractionHash
  )
    throw Error("Stale or mismatched extraction");
  if (text.status !== "extracted" || text.issues.length || text.ocr !== false || !text.parts.length)
    throw Error("Extraction requires review");
  const pdf = version.contentType === "application/pdf";
  if (!text.engine.startsWith(pdf ? "poppler-layout@" : "cheerio@"))
    throw Error("Unexpected extraction engine");
  let cursor = 0;
  for (const [i, part] of text.parts.entries()) {
    if (
      part.issues.length ||
      part.start !== cursor ||
      !part.text ||
      part.raw.trim().replace(/\s+/gu, " ") !== part.text
    )
      throw Error("Invalid extraction layout");
    if (
      pdf
        ? part.pageNumber !== i + 1 || part.htmlStart !== null || part.sectionLabel !== null
        : part.pageNumber !== null ||
          !part.sectionLabel?.trim() ||
          part.htmlStart === null ||
          !Number.isSafeInteger(part.htmlStart) ||
          part.htmlStart < 0
    )
      throw Error("Missing or invalid locator");
    cursor += part.text.length + 1;
  }
  function resolve(ref: ReturnType<typeof cite>) {
    const actual = cite(text, ref.charStart, ref.charEnd);
    if (!isDeepStrictEqual(actual, ref)) throw Error("Citation does not resolve");
    return { ...actual, sha256: version.sha256, extractionHash: digest };
  }
  return { version, meetingId: row.meeting_id, text: structuredClone(text), resolve };
}
