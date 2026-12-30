// Card #07. Never opens holdout documents: only development meetings pass openMeeting().
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { firstPassSchema, labelsSchema, score, selectionSchema } from "../src/benchmark/labels.mts";
import { worksheet } from "../src/benchmark/worksheet.mts";
import { readOriginal } from "../src/documents/archive.mts";
import { privateStorage } from "../src/documents/storage.mts";
import { extract } from "../src/extraction/extract.mts";
import { parseAgenda } from "../src/parsing/agenda.mts";
import { parseMinutes } from "../src/parsing/minutes.mts";

const selectionPath = "benchmark/meetings.json";
const selection = selectionSchema.parse(JSON.parse(readFileSync(selectionPath, "utf8")));
const digest = (body: Buffer) => createHash("sha256").update(body).digest("hex");

function openMeeting(clip: string | undefined) {
  const entry = selection.meetings.find((m) => m.meeting === "granicus:view=1:clip=" + clip);
  if (!entry) throw Error("Choose a clip number from " + selectionPath);
  if (entry.split === "holdout") throw Error("Holdout meetings stay closed until final evaluation");
  return entry;
}
async function parse(meeting: string) {
  const storage = await privateStorage();
  const agenda = await readOriginal(storage, meeting, "agenda");
  const minutes = await readOriginal(storage, meeting, "minutes");
  return {
    storage,
    pdf: agenda.bytes,
    agenda: parseAgenda(agenda.version, extract(agenda.version, agenda.bytes)),
    minutes: parseMinutes(minutes.version, extract(minutes.version, minutes.bytes), minutes.bytes),
  };
}
function pageImages(pdf: Buffer) {
  const dir = mkdtempSync(join(tmpdir(), "legation-pages-"));
  try {
    const limits = ["--as=536870912", "--cpu=20", "--core=0", "--"];
    const result = spawnSync(
      "/usr/bin/prlimit",
      [...limits, "pdftoppm", "-r", "110", "-gray", "-png", "-", join(dir, "page")],
      {
        input: pdf,
        timeout: 30000,
        env: { NODE_ENV: "production", PATH: "/usr/bin:/bin", LANG: "C", HOME: "/nonexistent" },
      },
    );
    if (result.status !== 0) throw Error("Could not draw the agenda pages");
    return readdirSync(dir)
      .sort()
      .map((f) => "data:image/png;base64," + readFileSync(join(dir, f)).toString("base64"));
  } finally {
    rmSync(dir, { recursive: true });
  }
}
async function run() {
  const [command, clip, file] = process.argv.slice(2);
  if (command === "list") return console.table(selection.meetings, ["meeting", "date", "split"]);
  const entry = openMeeting(clip);
  const objectPath = (hash: string) => `benchmark/labels/${clip}/${hash}.json`;
  if (command === "worksheet") {
    const { agenda, minutes, pdf } = await parse(entry.meeting);
    mkdirSync(".benchmark", { recursive: true, mode: 0o700 });
    const path = `.benchmark/worksheet-${clip}${file ? "-assisted" : ""}.html`;
    const firstPass = file
      ? firstPassSchema.parse(JSON.parse(readFileSync(file, "utf8")))
      : undefined;
    writeFileSync(path, worksheet(agenda, minutes, pageImages(pdf), firstPass), { mode: 0o600 });
    console.log({ path, items: agenda.items.length });
  } else if (command === "save" && file) {
    const labels = labelsSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    const { storage, agenda, minutes } = await parse(entry.meeting);
    if (labels.minutesSha256 !== minutes.sha256) throw Error("Labels used different minutes");
    score(labels, agenda);
    // Labels are hours of human work, so keep them in private storage and pin the hash in Git.
    const body = Buffer.from(JSON.stringify(labels));
    const hash = digest(body);
    await storage.create(objectPath(hash), body, "application/json");
    if (!(await storage.read(objectPath(hash)))?.equals(body)) throw Error("Labels were not saved");
    entry.labels = hash;
    writeFileSync(selectionPath, JSON.stringify(selection, null, 2) + "\n");
    console.log({ saved: labels.items.length, labels: hash });
  } else if (command === "score") {
    if (!entry.labels) throw Error("This meeting has no reviewed labels yet");
    const { storage, agenda } = await parse(entry.meeting);
    const body = await storage.read(objectPath(entry.labels));
    if (!body || digest(body) !== entry.labels) throw Error("Missing or changed labels");
    const result = score(labelsSchema.parse(JSON.parse(body.toString("utf8"))), agenda);
    console.dir(result, { depth: null });
  } else throw Error("Use list, worksheet CLIP [FIRST_PASS], save CLIP FILE or score CLIP");
}
run().catch((error) => {
  console.error("Benchmark failed:", error.message);
  process.exitCode = 1;
});
