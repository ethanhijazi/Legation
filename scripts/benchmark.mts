// Card #07. Only blind image rendering can access holdouts.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  constants,
  openSync,
  closeSync,
  fstatSync,
  readSync,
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
function readExport(path: string) {
  try {
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const info = fstatSync(fd);
      if (!info.isFile() || !info.size || info.size > 4 * 1024 * 1024) throw Error();
      const data = Buffer.alloc(info.size);
      if (readSync(fd, data) !== data.length || readSync(fd, Buffer.alloc(1)) !== 0) throw Error();
      return data;
    } finally {
      closeSync(fd);
    }
  } catch {
    throw Error("Expected a readable regular worksheet export up to 4 MiB, without a file symlink");
  }
}

// #07: the returned export is untrusted. Never accept a meeting or storage path from it.
async function returnedBlind(args: string[]) {
  const [clip, file, flag, expected, count] = args;
  const saving = args.length === 5 && flag === "--attest-human-review";
  if (
    clip !== "20" ||
    !file ||
    (!saving && args.length !== 2) ||
    process.env.LEGATION_APP_ENV !== "development"
  )
    throw Error(
      "Use return-blind 20 FILE in development, optionally with --attest-human-review SHA256 COUNT",
    );
  const entry = openMeeting(clip);
  if (
    selection.status !== "approved" ||
    entry.labels !== null ||
    entry.sharesAgendaWith ||
    selection.meetings.some((m) => m.sharesAgendaWith === entry.meeting)
  )
    throw Error("Only an approved, unpinned, independent development meeting is eligible");
  const bytes = readExport(file);
  const exportHash = digest(bytes);
  if (saving && expected !== exportHash)
    throw Error("Attestation does not match the checked export");
  // Require the compact original export. Re-encoding also detects duplicate JSON properties.
  let raw;
  try {
    raw = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw Error("Invalid worksheet JSON");
  }
  const result = labelsSchema.safeParse(raw);
  if (!result.success || !Buffer.from(JSON.stringify(raw)).equals(bytes))
    throw Error("Use the original unmodified worksheet export");
  const labels = result.data;
  if (
    labels.method !== "blind" ||
    labels.meeting !== entry.meeting ||
    labels.items.length > 500 ||
    labels.missingItems.length ||
    labels.extraItems.length ||
    Date.parse(labels.completedAt) > Date.now() ||
    labels.items.some((i) => i.verdict !== "confirmed") ||
    (saving && count !== String(labels.items.length))
  )
    throw Error("Check blind provenance, completion time and independent item count");
  const keys = new Set(labels.items.map((i) => i.key));
  if (keys.size !== labels.items.length) throw Error("Repeated worksheet item");
  const storage = await privateStorage();
  const agenda = await readOriginal(storage, entry.meeting, "agenda");
  const minutes = await readOriginal(storage, entry.meeting, "minutes");
  for (const [kind, doc, hash] of [
    ["agenda", agenda, labels.agendaSha256],
    ["minutes", minutes, labels.minutesSha256],
  ] as const) {
    if (
      doc.version.meeting !== entry.meeting ||
      doc.version.kind !== kind ||
      doc.version.contentType !== "application/pdf" ||
      doc.version.sha256 !== hash ||
      digest(doc.bytes) !== hash
    )
      throw Error("Archived PDF pair changed or does not match");
  }
  // Reconcile identities only AFTER review. Never fill gaps from the parser.
  const parsed = parseAgenda(agenda.version, extract(agenda.version, agenda.bytes));
  if (
    parsed.issues.length ||
    parsed.items.length !== keys.size ||
    parsed.items.some(
      (i) => !i.key || !keys.delete(i.key) || i.issues.includes("unexpected-number"),
    ) ||
    keys.size
  )
    throw Error(
      "Agenda coverage or identity conflict. Preserve the original and request independent review",
    );
  const agendaPages = pageImages(agenda.bytes).length;
  const minutesPages = pageImages(minutes.bytes).length;
  for (const item of labels.items) {
    const match = item.note?.match(
      /^Agenda p\. ([1-9]\d*), minutes (?:p\. ([1-9]\d*)|missing)\. \S/u,
    );
    if (
      !match ||
      Number(match[1]) > agendaPages ||
      (match[2]
        ? Number(match[2]) > minutesPages
        : item.minutesTextMatches || item.outcome !== "unclear")
    )
      throw Error("Invalid evidence pages or unsupported missing-minutes claim");
  }
  const report = {
    exportHash,
    items: labels.items.length,
    minutesInference: "unresolved",
    pinned: false,
  };
  if (!saving) {
    console.log(JSON.stringify({ ...report, stored: false }));
    return;
  }
  const body = Buffer.from(JSON.stringify(labels));
  const hash = digest(body);
  const receipt = Buffer.from(
    JSON.stringify({
      schema: "legation-development-attestation-v1",
      meeting: entry.meeting,
      labels: hash,
      agendaVersion: agenda.version.id,
      minutesVersion: minutes.version.id,
      exportHash,
      items: labels.items.length,
      reviewer: labels.reviewer,
      completedAt: labels.completedAt,
      declaration:
        "I personally reviewed both PDFs blind and independently verified complete item coverage.",
    }),
  );
  async function immutable(path: string, data: Buffer) {
    await storage.create(path, data, "application/json");
    if (!(await storage.read(path))?.equals(data))
      throw Error("Private readback failed. Do not pin");
  }
  await immutable("benchmark/labels/20/" + hash + ".json", body);
  const attestation = digest(receipt);
  await immutable("benchmark/attestations/20/" + attestation + ".json", receipt);
  console.log(JSON.stringify({ ...report, stored: true, labels: hash, attestation }));
}
async function run() {
  if (process.argv[2] === "return-blind") return returnedBlind(process.argv.slice(3));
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
