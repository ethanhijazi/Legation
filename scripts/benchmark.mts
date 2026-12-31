// Card #07. Only blind image rendering can access holdouts.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { printMinutes } from "../src/benchmark/print-minutes.mts";
import { blindWorksheet } from "../src/benchmark/blind.mts";
import {
  firstPassSchema,
  labelsSchema,
  score,
  selectionSchema,
  validateWorksheetImport,
} from "../src/benchmark/labels.mts";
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
  if (!pdf.length || pdf.length > 25 * 1024 * 1024) throw Error("Invalid PDF size");
  const dir = mkdtempSync(join(tmpdir(), "legation-pages-"));
  try {
    const limits = ["--as=536870912", "--cpu=20", "--fsize=8388608", "--core=0", "--"];
    const result = spawnSync(
      "/usr/bin/prlimit",
      [
        ...limits,
        "pdftoppm",
        "-l",
        "151",
        "-scale-to",
        "1500",
        "-gray",
        "-png",
        "-",
        join(dir, "page"),
      ],
      {
        input: pdf,
        timeout: 30000,
        env: { NODE_ENV: "production", PATH: "/usr/bin:/bin", LANG: "C", HOME: "/nonexistent" },
      },
    );
    if (result.status !== 0) throw Error("Could not draw document pages");
    const files = readdirSync(dir);
    if (!files.length || files.length > 150) throw Error("Invalid page count");
    const bytes = files.reduce((sum, f) => sum + statSync(join(dir, f)).size, 0);
    if (bytes > 32 * 1024 * 1024)
      throw Error("Rendered pages exceed the private worksheet size limit");
    return files
      .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
      .map((f) => "data:image/png;base64," + readFileSync(join(dir, f)).toString("base64"));
  } finally {
    rmSync(dir, { recursive: true });
  }
}
async function run() {
  const [command, clip, file] = process.argv.slice(2);
  if (command === "list") return console.table(selection.meetings, ["meeting", "date", "split"]);
  if (command === "blind") {
    const entry = selection.meetings.find((m) => m.meeting === "granicus:view=1:clip=" + clip);
    if (selection.status !== "approved" || !entry || process.argv.length !== 5)
      throw Error("Choose one approved clip and exactly one blind review mode");
    if (entry.split === "holdout") {
      if (file !== "--evaluation") throw Error("Holdouts require --evaluation at final evaluation");
    } else if (file !== "--development" || entry.labels !== null) {
      throw Error("Use --development only for unlabelled development meetings");
    }
    const storage = await privateStorage();
    const minutes = await readOriginal(storage, entry.meeting, "minutes");
    if (
      minutes.version.contentType !== "application/pdf" &&
      minutes.version.contentType !== "text/html"
    )
      throw Error("Unsupported minutes format");
    const agenda = await readOriginal(storage, entry.meeting, "agenda");
    if (agenda.version.contentType !== "application/pdf") throw Error("Expected PDF agenda");
    const html = blindWorksheet(
      entry.meeting,
      agenda.version.sha256,
      minutes.version.sha256,
      pageImages(agenda.bytes),
      pageImages(
        minutes.version.contentType === "text/html"
          ? await printMinutes(minutes.bytes)
          : minutes.bytes,
      ),
      minutes.version.contentType === "text/html",
    );
    mkdirSync(".benchmark", { recursive: true, mode: 0o700 });
    const path = `.benchmark/worksheet-${clip}-blind.html`;
    writeFileSync(path, html, { mode: 0o600, flag: "wx" });
    console.log({ path });
    return;
  }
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
    validateWorksheetImport(labels, agenda, minutes);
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
  } else
    throw Error(
      "Use list, worksheet CLIP [FIRST_PASS], blind CLIP --development or --evaluation, save CLIP FILE or score CLIP",
    );
}
run().catch((error) => {
  console.error("Benchmark failed:", error.message);
  process.exitCode = 1;
});
