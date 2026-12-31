// Synthetic end-to-end check only. Never load the real archive, selection or credentials.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  symlinkSync,
  readdirSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { blindWorksheet } from "../src/benchmark/blind.mts";
import { labelsSchema } from "../src/benchmark/labels.mts";
import { printMinutes } from "../src/benchmark/print-minutes.mts";

const dir = mkdtempSync(join(tmpdir(), "legation-synthetic-"));
const meeting = "granicus:view=1:clip=999";
const hash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const source = Buffer.from(`<script>document.write("script-marker")</script>
<style>@import "https://example.invalid/style"</style>
<img src="https://example.invalid/image"><iframe src="file:///synthetic-never-read"></iframe><ol start="12"><li>Sample numbered entry</li></ol>
<table><tr><td>Test entry</td><td>Only synthetic evidence</td></tr></table>
${"<p>Synthetic minutes line</p>".repeat(44)}`);
async function generate() {
  const agenda = await printMinutes(Buffer.from("<p>Test agenda</p>"));
  // This PDF contains only the fixed synthetic input above.
  const print = spawnSync("pdftotext", ["-", "-"], {
    input: await printMinutes(source),
    encoding: "utf8",
  });
  assert.equal(print.status, 0);
  assert.match(print.stdout, /Only synthetic evidence/);
  assert.match(print.stdout, /12\.\s*Sample numbered entry/);
  assert.doesNotMatch(print.stdout, /script-marker|example\.invalid/);
  writeFileSync(join(dir, "agenda.pdf"), agenda);
  writeFileSync(join(dir, "minutes.html"), source);
  writeFileSync(
    join(dir, "synthetic.pdf"),
    await printMinutes(
      Buffer.from("<p>ACTION AGENDA:</p><p>1. Consider a synthetic request for repairs.</p>"),
    ),
  );
  mkdirSync(join(dir, "benchmark"));
  writeFileSync(
    join(dir, "benchmark/meetings.json"),
    JSON.stringify({
      status: "approved",
      meetings: [
        {
          meeting: "granicus:view=1:clip=20",
          split: "development",
          date: "2026-01-04",
          reason: "Synthetic only",
          labels: null,
        },
        { meeting, split: "holdout", date: "2026-01-01", reason: "Synthetic", labels: null },
        {
          meeting: meeting + "1",
          split: "development",
          date: "2026-01-02",
          reason: "Synthetic PDFs",
          labels: null,
        },
        {
          meeting: meeting + "2",
          split: "development",
          date: "2026-01-03",
          reason: "Already pinned",
          labels: "b".repeat(64),
        },
      ],
    }),
  );
  const stub = join(dir, "stub.mjs");
  const documents = new URL("../src/documents/", import.meta.url).href;
  writeFileSync(
    stub,
    `
 import {mock} from "node:test";
 import {readFileSync,writeFileSync,existsSync} from "node:fs";
 import {createHash} from "node:crypto";
 mock.module(${JSON.stringify(documents + "storage.mts")},{namedExports:{privateStorage:async()=>({
   async create(path,body,type){
    if(type!=="application/json"|| !["benchmark/labels/20/","benchmark/attestations/20/"].some(prefix=>path===prefix+createHash("sha256").update(body).digest("hex")+".json"))throw Error("Unexpected write");
    const target=path.split("/").pop();
    if(!existsSync(target))writeFileSync(target,body,{flag:"wx"});
   },
   async read(path){
    if(path.includes(process.env.FAIL_READ||"never"))return null;
    return readFileSync(path.split("/").pop());
   }
 })}});
 mock.module(${JSON.stringify(documents + "archive.mts")},{namedExports:{readOriginal:async(_,m,kind)=>{
   if(!["granicus:view=1:clip=20","granicus:view=1:clip=999","granicus:view=1:clip=9991"].includes(m))throw Error("Non-test input");
   const pdf=m.endsWith("=20")||kind==="agenda"||m.endsWith("9991");
   const bytes=readFileSync(m.endsWith("=20")&&kind==="agenda"?"synthetic.pdf":pdf?"agenda.pdf":"minutes.html");
   return {bytes,version:{meeting:m,kind,id:kind,byteSize:bytes.length,supersedesId:null,contentType:pdf?"application/pdf":"text/html",sha256:createHash("sha256").update(bytes).digest("hex")}};
 }}});
 `,
  );
  const path = join(dir, ".benchmark/worksheet-999-blind.html");
  const run = (args: string[], failure = "", environment = "development") =>
    spawnSync(
      process.execPath,
      [
        "--experimental-test-module-mocks",
        "--import",
        pathToFileURL(stub).href,
        fileURLToPath(new URL("./benchmark.mts", import.meta.url)),
        ...args,
      ],
      {
        cwd: dir,
        timeout: 60000,
        encoding: "utf8",
        env: {
          NODE_ENV: "test",
          LEGATION_APP_ENV: environment,
          FAIL_READ: failure,
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
          LEGATION_BENCHMARK_CHROMIUM: process.env.LEGATION_BENCHMARK_CHROMIUM,
        },
      },
    );
  assert.match(run(["blind", "999"]).stderr, /exactly one/);
  assert.match(run(["blind", "999", "--development"]).stderr, /Holdouts require/);
  assert.match(run(["blind", "999", "--development", "--evaluation"]).stderr, /exactly one/);
  assert.match(run(["blind", "9991", "--evaluation"]).stderr, /development meetings/);
  assert.match(run(["blind", "9992", "--development"]).stderr, /unlabelled/);
  const dev = run(["blind", "9991", "--development"]);
  assert.equal(dev.status, 0, dev.stderr);
  const devFile = join(dir, ".benchmark/worksheet-9991-blind.html");
  const devHtml = readFileSync(devFile, "utf8");
  assert.equal((devHtml.match(/<img /g) ?? []).length, 2);
  assert.doesNotMatch(devHtml, /HTML print view|Test agenda|<option[^>]+selected/);
  assert.notEqual(run(["blind", "9991", "--development"]).status, 0);
  assert.ok(readFileSync(devFile, "utf8") === devHtml);
  assert.match(run(["worksheet", "999"]).stderr, /Holdout/);
  const args = ["blind", "999", "--evaluation"];
  const first = run(args);
  assert.equal(first.status, 0, first.stderr);
  const html = readFileSync(path, "utf8");
  assert.doesNotMatch(html, /Only synthetic evidence|script-marker|example\.invalid|Test agenda/);
  assert.ok((html.match(/<img /g) ?? []).length >= 3);
  rmSync(path);
  const second = run(args);
  assert.equal(second.status, 0, second.stderr);
  assert.ok(readFileSync(path, "utf8") === html, "Repeated rendering changed worksheet bytes");
  const returned = run(["blind", "20", "--development"]);
  assert.equal(returned.status, 0, returned.stderr);
  return { path, html, agenda, run };
}
async function check() {
  const { path, html, agenda, run } = await generate();
  const browser = await chromium.launch({
    executablePath: process.env.LEGATION_BENCHMARK_CHROMIUM,
  });
  try {
    const ctx = await browser.newContext({ offline: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(5000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push("Network request");
    });
    const open = async (body: string) => {
      writeFileSync(path, body);
      await page.goto(pathToFileURL(path).href);
      await page.waitForSelector("fieldset");
    };
    await open(html);
    await page.waitForFunction(
      () => document.querySelector<HTMLImageElement>("img[src]")?.naturalWidth,
    );
    assert.equal(await page.locator("img[src]").count(), 1);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(
        await page.evaluate(() =>
          Array.from(document.querySelectorAll("body,main,form")).every(
            (el) => el.scrollWidth <= el.clientWidth + 1,
          ),
        ),
        "overflow " + width,
      );
    }
    await page.keyboard.press("Alt+m");
    assert.equal(await page.locator("#document").inputValue(), "Minutes");
    await page.keyboard.press("PageDown");
    assert.equal(await page.locator("#page").inputValue(), "1");
    await page.locator("#zoom").selectOption("200%");
    assert.equal(
      await page.locator("img[src]").evaluate((i) => (i as HTMLImageElement).style.width),
      "200%",
    );
    await page.keyboard.press("Alt+a");
    assert.equal(await page.locator("#page").inputValue(), "0");
    await page.keyboard.press("Alt+m");
    assert.equal(await page.locator("#page").inputValue(), "1");
    await page.locator("#missing").click();
    assert.equal(await page.locator(":focus").getAttribute("name"), "reviewer");
    const input = (key: string) => page.locator('[name="' + key + '"]').first();
    assert.equal(await input("kind").inputValue(), "");
    assert.equal(await input("outcome").inputValue(), "");
    for (const [key, value] of Object.entries({
      reviewer: "Synthetic",
      section: "Action",
      number: "1",
      title: "Test entry",
      agenda: "1",
      minutes: "1",
      note: "Synthetic evidence",
    }))
      await input(key).fill(value);
    for (const [key, value] of Object.entries({ kind: "unknown", outcome: "unclear", match: "no" }))
      await input(key).selectOption(value);
    assert.match(await page.locator("#tally").innerText(), /1 of 1/);
    await input("agenda").fill("999");
    await page.locator("#missing").click();
    assert.match(await page.locator("#feedback").innerText(), /page number/);
    await input("agenda").fill("1");
    await page.locator("#add").click();
    await page.locator('[name="title"]').last().fill("Unfinished row");
    await page.reload();
    assert.equal(await page.locator("fieldset").count(), 2);
    assert.equal(await page.locator('[name="title"]').last().inputValue(), "Unfinished row");
    assert.equal(await input("outcome").inputValue(), "unclear");
    const images = ["data:image/png;base64,AAAA"];
    const a = hash(agenda),
      m = hash(source);
    for (const variant of [
      blindWorksheet(meeting + "1", a, m, images, images, true),
      blindWorksheet(meeting, "c".repeat(64), m, images, images, true),
      blindWorksheet(meeting, a, "d".repeat(64), images, images, true),
    ]) {
      await open(variant);
      assert.equal(await input("reviewer").inputValue(), "");
      assert.equal(await input("title").inputValue(), "");
      await input("reviewer").fill("Other");
    }
    await open(html);
    assert.equal(await input("reviewer").inputValue(), "Synthetic");
    page.on("dialog", (dialog) => void dialog.accept());
    await page.getByText("Remove item").last().click();
    await page.reload();
    assert.equal(await page.locator("fieldset").count(), 1);
    const download = page.waitForEvent("download");
    await page.getByText("Download reviewed labels").click();
    const labels = labelsSchema.parse(
      JSON.parse(readFileSync(await (await download).path(), "utf8")),
    );
    assert.equal(labels.method, "blind");
    assert.equal(labels.minutesSha256, m);
    assert.equal(labels.agendaSha256, a);
    assert.equal(labels.items[0]?.key, meeting + "/action/1");
    await page.locator("summary").click();
    const pending = page.waitForEvent("download");
    await page.locator("#backup").click();
    const backup = readFileSync(await (await pending).path());
    assert.doesNotMatch(backup.toString(), /data:image|legation-labels-v1|<script>/);
    await page.locator("#clear").click();
    await page
      .locator("#restore")
      .setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: backup });
    await page.waitForFunction(
      () => document.querySelector<HTMLInputElement>('[name="reviewer"]')?.value === "Synthetic",
    );
    assert.equal(await input("title").inputValue(), "Test entry");
    const older = await ctx.newPage();
    older.setDefaultTimeout(5000);
    older.on("dialog", (dialog) => void dialog.accept());
    await older.goto(page.url());
    await older.locator("summary").click();
    await input("reviewer").fill("Current");
    await older.getByText(/Another tab changed/).waitFor();
    await older.locator('[name="reviewer"]').fill("Stale");
    await older.locator("#clear").click();
    assert.equal(await older.locator('[name="reviewer"]').inputValue(), "Stale");
    const currentKey = JSON.parse(backup.toString()).identity;
    assert.equal(
      await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).reviewer, currentKey),
      "Current",
    );
    await older.close();
    const extra = Buffer.from(
      JSON.stringify({ ...JSON.parse(backup.toString()), grade: "unexpected" }),
    );
    await page
      .locator("#restore")
      .setInputFiles({ name: "extra.json", mimeType: "application/json", buffer: extra });
    await page.getByText(/Cannot restore this file/).waitFor();
    assert.equal(await input("reviewer").inputValue(), "Current");
    await page.locator("#clear").click();
    await page.reload();
    assert.equal(await input("title").inputValue(), "");
    await open(blindWorksheet(meeting + "1", a, m, images, images, true));
    assert.equal(await input("reviewer").inputValue(), "Other");
    await page.locator("summary").click();
    await page
      .locator("#restore")
      .setInputFiles({ name: "other.json", mimeType: "application/json", buffer: backup });
    await page.getByText(/Cannot restore this file/).waitFor();
    assert.equal(await input("reviewer").inputValue(), "Other");
    const key = await page.evaluate(() =>
      Object.keys(localStorage).find((k) => k.includes("clip=9991:")),
    );
    assert.ok(key);
    await page.evaluate((k) => localStorage.setItem(k, "broken"), key);
    await page.reload();
    assert.match(await page.locator("#progress").innerText(), /paused/);
    await input("reviewer").fill("Should not overwrite prior draft");
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), "broken");
    await page.locator("summary").click();
    await page.locator("#clear").click();
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new Error("Full");
      };
    });
    await input("reviewer").fill("Cannot save");
    assert.match(await page.locator("#progress").innerText(), /not saved/);
    assert.deepEqual(errors, []);
    // Entirely synthetic clip 20. Use the actual download as the CLI input.
    const review = await ctx.newPage();
    review.setDefaultTimeout(5000);
    await review.goto(pathToFileURL(join(dir, ".benchmark/worksheet-20-blind.html")).href);
    for (const [name, value] of Object.entries({
      reviewer: "Test reviewer",
      section: "Action",
      number: "1",
      title: "Synthetic request",
      agenda: "01",
      note: "Synthetic gap",
    }))
      await review.locator('[name="' + name + '"]').fill(value);
    for (const [name, value] of Object.entries({
      kind: "unknown",
      match: "no",
      outcome: "unclear",
    }))
      await review.locator('[name="' + name + '"]').selectOption(value);
    const exported = review.waitForEvent("download");
    await review.getByText("Download reviewed labels").click();
    const body = readFileSync(await (await exported).path());
    const data = JSON.parse(body.toString());
    const file = join(dir, "returned.json");
    const selection = join(dir, "benchmark/meetings.json");
    const before = readFileSync(selection);
    const args = ["return-blind", "20", file];
    const save = [...args, "--attest-human-review", hash(body), "1"];
    writeFileSync(file, body);
    const privatePath = join(dir, "private-fixture-name");
    const privateArgs = ["return-blind", "20", privatePath];
    const missing = run(privateArgs);
    assert.match(missing.stderr, /regular worksheet/);
    assert.doesNotMatch(missing.stderr, /private-fixture-name/);
    symlinkSync(file, privatePath);
    assert.match(run(privateArgs).stderr, /regular worksheet/);
    for (const invalid of ['{"reviewer":', '{"reviewer":"duplicate",' + body.toString().slice(1)]) {
      writeFileSync(file, invalid);
      assert.equal(run(args).status, 1);
    }
    writeFileSync(file, body);
    const dry = run(args);
    assert.equal(dry.status, 0, dry.stderr);
    assert.deepEqual(JSON.parse(dry.stdout), {
      items: 1,
      exportHash: hash(body),
      minutesInference: "unresolved",
      pinned: false,
      stored: false,
    });
    assert.notEqual(run(args, "", "production").status, 0);
    assert.notEqual(run(["return-blind", "999", file]).status, 0);
    assert.notEqual(run([...args, "--save"]).status, 0);
    assert.notEqual(run([...save.slice(0, -1), "2"]).status, 0);
    const row = data.items[0];
    for (const change of [
      { items: [] },
      { items: [row, row] },
      { items: [{ ...row, key: row.key + "2" }] },
      { items: [{ ...row, outcome: "approved" }] },
      { items: [{ ...row, minutesTextMatches: true }] },
      { items: [{ ...row, note: "Agenda p. 1, minutes p. 9. Synthetic" }] },
      { items: [{ ...row, note: null }] },
      { items: [{ ...row, verdict: "corrected" }] },
      { method: "assisted" },
      { meeting },
      { extraItems: ["x"] },
      { missingItems: ["x"] },
      { agendaSha256: hash(agenda) },
      { minutesSha256: hash(source) },
      { reviewer: " " },
      { extra: true },
    ]) {
      writeFileSync(file, JSON.stringify({ ...data, ...change }));
      const invalid = run(args);
      assert.equal(invalid.status, 1, JSON.stringify(change));
      assert.doesNotMatch(invalid.stderr, /Test reviewer|Synthetic gap/);
    }
    assert.match(run(save).stderr, /Attestation/);
    writeFileSync(file, body);
    assert.equal(readdirSync(dir).filter((f) => f.endsWith(".json")).length, 1);
    for (const failure of ["labels", "attestations"])
      assert.match(run(save, failure).stderr, /readback failed/);
    const stored = run(save);
    assert.equal(stored.status, 0, stored.stderr);
    assert.equal(run(save).stdout, stored.stdout);
    const report = JSON.parse(stored.stdout);
    assert.equal(report.stored, true);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, report.labels + ".json"), "utf8")), data);
    const receipt = JSON.parse(readFileSync(join(dir, report.attestation + ".json"), "utf8"));
    assert.equal(receipt.labels, report.labels);
    assert.equal(receipt.exportHash, hash(body));
    assert.deepEqual(readFileSync(selection), before);
  } finally {
    await browser.close();
  }
}
try {
  await check();
  console.log("Synthetic blind worksheet checks passed");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
