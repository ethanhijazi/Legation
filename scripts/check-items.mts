// Development pair only (clip 1319). Checks structure and citations, not accuracy.
// Accuracy needs the human-checked benchmark from card #07.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { readOriginal } from "../src/documents/archive.mts";
import { privateStorage } from "../src/documents/storage.mts";
import { extract } from "../src/extraction/extract.mts";
import { parseAgenda } from "../src/parsing/agenda.mts";
import { uncoveredText } from "../src/parsing/items.mts";
import { parseMinutes } from "../src/parsing/minutes.mts";

const meeting = "granicus:view=1:clip=1319";
const samples = [
  { kind: "agenda", id: "fa97f6d1-fc0e-42af-8d21-8e3038e3fe93", attachments: 35 },
  { kind: "minutes", id: "beb7e593-1735-4650-ab10-69bf207dc579", attachments: null },
] as const;
// The printed order: Action 1-4, Workshop 1-2, then Action continues at 5.
const range = (section: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${meeting}/${section}/${from + i}`);
const expected = [...range("action", 1, 4), ...range("workshop", 1, 2), ...range("action", 5, 25)];

async function verify() {
  const storage = await privateStorage();
  for (const { kind, id, attachments } of samples) {
    const { version, bytes } = await readOriginal(storage, meeting, kind, id);
    const text = extract(version, bytes);
    const parsed =
      kind === "agenda" ? parseAgenda(version, text) : parseMinutes(version, text, bytes);
    const dir = ".discovery/items";
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const path = `${dir}/${id}-${parsed.itemParserVersion}.json`;
    writeFileSync(path, JSON.stringify(parsed, null, 2), { mode: 0o600 });
    const files = parsed.items.reduce((n, i) => n + i.attachments.length, 0);
    console.log({
      path,
      status: parsed.status,
      issues: [...parsed.issues, ...parsed.items.flatMap((i) => i.issues)],
      items: parsed.items.length,
      attachments: files,
      accuracyBenchmarked: parsed.accuracyBenchmarked,
    });
    assert.equal(parsed.status, "parsed");
    assert.deepEqual(
      parsed.items.map((i) => i.key),
      expected,
    );
    assert.equal(uncoveredText(text, parsed), "", "Some extracted words are in no quotation");
    if (attachments !== null) assert.equal(files, attachments);
    else assert.equal(files, bytes.toString("utf8").split("MetaViewer.php?").length - 1);
  }
}
verify().catch((error) => {
  console.error("Item verification failed", error.message);
  process.exitCode = 1;
});
