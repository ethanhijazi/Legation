import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { readOriginal } from "../src/documents/archive.mts";
import { privateStorage } from "../src/documents/storage.mts";
import { extract } from "../src/extraction/extract.mts";
async function run() {
  const [meeting, kind, id, ...extra] = process.argv.slice(2);
  if (!meeting || (kind !== "agenda" && kind !== "minutes") || extra.length)
    throw Error("Expected meeting ID, agenda or minutes, and optional version UUID");
  const { version, bytes } = await readOriginal(await privateStorage(), meeting, kind, id);
  const result = extract(version, bytes);
  const dir = ".discovery/extractions";
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = dir + "/" + version.id + "-" + result.parserVersion + "-" + result.engine + ".json";
  const data = JSON.stringify(result);
  if (existsSync(path)) {
    if (readFileSync(path, "utf8") !== data)
      throw Error("Existing extraction differs for the same version");
  } else writeFileSync(path, data, { flag: "wx", mode: 0o600 });
  console.log({
    path,
    status: result.status,
    issues: result.issues,
    parts: result.parts.length,
    characters: result.parts.reduce((n, p) => n + p.text.length, 0),
  });
  if (result.status === "needs_review") process.exitCode = 2;
}
run().catch((error) => {
  console.error("Extraction failed", error.message);
  process.exitCode = 1;
});
