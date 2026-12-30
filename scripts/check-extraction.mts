// Development sample only. No holdout reads, generated labels or publication.
import assert from "node:assert/strict";
import { privateStorage } from "../src/documents/storage.mts";
import { readOriginal } from "../src/documents/archive.mts";
import { cite, extract } from "../src/extraction/extract.mts";

const meeting = "granicus:view=1:clip=1319";
const samples = [
  {
    kind: "agenda",
    id: "fa97f6d1-fc0e-42af-8d21-8e3038e3fe93",
    hash: "d5b493673d1d6c92b8934f2a9f454339c479213c62543a3f2477974e7fc477b9",
    anchors: [
      "Approve Claims.",
      "Reports by County Staff",
      "FTFC-23570",
      "HUB Policy",
      "EXECUTIVE SESSIONS:",
    ],
  },
  {
    kind: "minutes",
    id: "beb7e593-1735-4650-ab10-69bf207dc579",
    hash: "1a8a0dce8f4ca9a405236fc8e4603143dc39f1277519e029706a2242ab2df1e5",
  },
] as const;
async function verify() {
  const storage = await privateStorage();
  for (const sample of samples) {
    const { version, bytes } = await readOriginal(storage, meeting, sample.kind, sample.id);
    assert.equal(version.sha256, sample.hash);
    const result = extract(version, bytes);
    assert.equal(result.status, "extracted", result.issues.join(", "));
    const tables = result.parts.filter((part) => part.sectionLabel?.startsWith("Table "));
    if (sample.kind === "agenda") {
      assert.equal(result.parts.length, sample.anchors.length);
      sample.anchors.forEach((anchor, i) => {
        const page = result.parts[i]!;
        assert.equal(page.pageNumber, i + 1);
        assert.ok(page.text.includes(anchor), "Missing page anchor " + (i + 1));
      });
    } else {
      const html = bytes.toString("utf8");
      assert.equal(tables.length, 27);
      for (const part of tables)
        assert.match(html.slice(part.htmlStart!, part.htmlStart! + 10), /^<table\b/i);
      assert.ok(tables[0]?.text.includes("Approve Claims."));
      assert.ok(tables.at(-1)?.text.includes("EXECUTIVE SESSIONS:"));
    }
    let count = 0;
    for (const part of result.parts) {
      const ref = cite(result, part.start, part.start + part.text.length);
      assert.equal(ref.documentVersionId, sample.id);
      assert.equal(ref.excerpt, part.raw.trim().replace(/\s+/gu, " "));
      for (const token of part.offsets) {
        const start = part.start + token.start;
        const word = cite(result, start, start + token.length);
        assert.equal(word.excerpt, part.raw.slice(token.rawStart, token.rawStart + token.length));
        count++;
      }
    }
    console.log({
      kind: sample.kind,
      engine: result.engine,
      parts: result.parts.length,
      tableSections: tables.length,
      verifiedTokens: count,
    });
  }
}
verify().catch((error) => {
  console.error("Extraction verification failed", error.message);
  process.exitCode = 1;
});
