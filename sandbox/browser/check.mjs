import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const phrase = randomUUID();
const server = spawn("python3", ["-B", fileURLToPath(new URL("./serve.py", import.meta.url))], {
  env: { PATH: process.env.PATH },
  stdio: ["pipe", "pipe", "inherit"],
});
server.stdin.end(phrase + "\n");
let browser;
try {
  const [line] = await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Unexpected shutdown");
    }),
  ]);
  const url = String(line).trim().split(" ")[1];
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  browser = await chromium.launch({ executablePath: process.env.LEGATION_BENCHMARK_CHROMIUM });
  const errors = [];
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  context.setDefaultTimeout(4000);
  await context.route("**/*", (r) => {
    if (new URL(r.request().url()).origin !== url) {
      errors.push("Non-local request");
      return r.abort();
    }
    return r.continue();
  });
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  const page = await context.newPage();
  const go = async (path, status = 200, p = page) => {
    const response = await p.goto(url + path);
    assert.equal(response.status(), status);
    assert.match(response.headers()["cache-control"], /no-store/);
    assert.match(await p.title(), /Synthetic/);
    assert.match(await p.locator(".banner").innerText(), /SYNTHETIC/);
  };
  const click = async (name, p = page) => p.getByRole("button", { name }).click();
  const fit = async (p = page) => {
    for (const width of [320, 390, 1280]) {
      await p.setViewportSize({ width, height: 840 });
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        "Overflow " + width,
      );
    }
  };
  const request = context.request;
  const read = async (params = "", status = 200) => {
    const reply = await request.get(url + "/records" + params);
    assert.equal(reply.status(), status);
    assert.match(reply.headers()["cache-control"], /no-store/);
    const html = await reply.text();
    assert.doesNotMatch(
      html,
      /\$999|Private note|mock-a|source-error|unsupported:|clarity|ticket|reviewerId/,
    );
    return html;
  };
  const inspectRecords = async (expected) => {
    const ids = [];
    for (let n = 1; n <= Math.ceil(expected / 2); n++) {
      const data = JSON.parse(await read("?page=" + n));
      assert.equal(data.synthetic, true);
      assert.equal(data.total, expected);
      for (const item of data.items) {
        assert.deepEqual(
          Object.keys(item).sort(),
          [
            "synthetic",
            "id",
            "date",
            "order",
            "kind",
            "title",
            "stage",
            "original",
            "explanation",
            "motion",
            "votes",
            "evidence",
            "revision",
            "corrected",
          ].sort(),
        );
        assert.equal(item.synthetic, true);
        assert.deepEqual(JSON.parse(await read("?id=" + item.id)), item);
        ids.push(item.id);
      }
    }
    assert.equal(new Set(ids).size, expected);
    assert.equal(ids.includes("repair"), expected === 5);
  };
  await inspectRecords(4);
  await read("?id=repair", 404);
  await read("?id=outside", 404);
  await read("?q=x&q=y", 400);
  await read("?page=0", 400);
  await read("?status=bad", 400);
  assert.doesNotMatch(await read("?q=contract"), /Repair contract/);
  await go("/");
  await fit();
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await fit();
  await page.evaluate(() => (document.documentElement.style.fontSize = ""));
  assert.deepEqual(await page.locator(".highlight h3").allTextContents(), [
    "Access request",
    "Access schedule",
  ]);
  assert.equal(await page.getByText("Why this is highlighted").count(), 2);
  assert.doesNotMatch(await page.content(), /\$999|Private note|Repair contract/);
  await page.getByText(/Explore all proposals/).click();
  await page.getByText(/4 covered items/).waitFor();
  await go("/proposals");
  await fit();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(":focus").getAttribute("id"), "content");
  await page.getByRole("link", { name: "Next" }).click();
  assert.match(page.url(), /page=2/);
  await page.getByLabel("Search titles").fill("routine");
  await page.getByLabel("Item type").selectOption("Consent");
  await page.getByRole("combobox", { name: "Stage" }).selectOption("approved");
  await page.getByLabel("From", { exact: true }).fill("2000-01-04");
  await click("Apply filters");
  await page.getByText("Routine repair A").waitFor();
  assert.match(page.url(), /kind=Consent/);
  assert.equal(await page.locator("article").count(), 1);
  await go("/proposals?state=empty");
  await page.getByText(/No matching/).waitFor();
  await go("/proposals?state=error", 503);
  await go("/proposals?state=stale");
  await page.getByText(/Updates delayed/).waitFor();
  await go("/proposals?from=wrong", 400);
  await go("/review", 403);
  assert.doesNotMatch(await page.content(), /\$999|Private note/);
  const post = (form, origin = url) =>
    request.post(url + "/review/action", { form, headers: { Origin: origin }, maxRedirects: 0 });
  assert.equal((await post({ action: "accept" })).status(), 403);
  await page.getByLabel("Temporary rehearsal phrase").fill(phrase);
  await click("Sign in");
  await page.getByText(/approved ceiling differs/).waitFor();
  await fit();
  const ticket = async () => page.locator("[name=ticket]").inputValue();
  const reader = await context.newPage();
  await go("/proposals/repair", 404, reader);
  assert.doesNotMatch(await reader.content(), /\$999|Private note|Repair contract/);
  await go("/proposals/sample", 200, reader);
  await reader.getByText(/No confirmed decision/).waitFor();
  await fit(reader);
  await reader.getByRole("link", { name: "Source 1" }).first().click();
  assert.equal(await reader.locator(":focus").getAttribute("id"), "source-1");
  await go("/meetings/2000-01-02", 404, reader);
  await go("/meetings", 200, reader);
  await fit(reader);
  await reader.getByRole("link", { name: "2000-01-04" }).click();
  assert.deepEqual(await reader.locator("article h2").allTextContents(), [
    "Routine repair A",
    "Access schedule",
  ]);
  await reader.getByText("Routine repair A").click();
  await reader.getByText("Meeting 2000-01-04").click();
  await reader.getByRole("heading", { name: "In agenda order" }).waitFor();
  await go("/meetings/2000-01-05", 200, reader);
  await reader.getByText(/Two parts/).waitFor();
  await go("/methodology", 200, reader);
  await fit(reader);
  assert.doesNotMatch(await reader.content(), /Repair contract|mock-a|Private note/);
  await reader.getByLabel("Issue category").selectOption("citation");
  await click("Send private practice flag", reader);
  await reader.getByRole("heading", { name: "Practice flag received" }).waitFor();
  const flag = (form) => request.post(url + "/flag", { form, headers: { Origin: url } });
  assert.equal((await flag({ record: "repair@1", issue: "amount" })).status(), 400);
  assert.equal((await flag({ record: "access@1", issue: "private text" })).status(), 400);
  await page.reload();
  await page.getByText("access@1 · citation").waitFor();
  await go("/proposals", 200, reader);
  assert.doesNotMatch(await reader.content(), /access@1/);
  const initial = await ticket();
  assert.equal((await post({ ticket: initial, action: "accept" })).status(), 409);
  assert.equal(
    (await post({ ticket: initial, action: "rewrite" }, "http://other.invalid")).status(),
    403,
  );
  await click(/Request rewrite/);
  await page.getByText(/Checks complete/).waitFor();
  assert.equal((await post({ ticket: initial, action: "accept" })).status(), 409);
  await click(/Accept simulation/);
  await page
    .getByText(/accept-simulation/)
    .first()
    .waitFor();
  await inspectRecords(5);
  assert.match(await read("?id=repair"), /maximum \$300/);
  assert.match(await read("?q=contract"), /Repair contract/);
  await go("/proposals/repair", 200, reader);
  await reader
    .getByText(/maximum \$300/)
    .first()
    .waitFor();
  const cache = await browser.newContext({ serviceWorkers: "block" });
  const history = await cache.newPage();
  history.setDefaultTimeout(4000);
  await go("/proposals/repair", 200, history);
  await go("/proposals", 200, history);
  await go("/meetings/2000-01-02", 200, history);
  await history.goBack();
  const accepted = await ticket();
  await click("Simulate missing minutes");
  await page.getByRole("button", { name: "Prepare correction" }).waitFor();
  assert.equal((await post({ ticket: accepted, action: "withdraw" })).status(), 409);
  await reader.getByRole("heading", { name: "Withdrawn for review." }).waitFor();
  await history.goBack();
  await history.getByRole("heading", { name: "Withdrawn for review." }).waitFor();
  for (const target of [reader, history]) {
    assert.doesNotMatch(await target.content(), /Repair contract|\$300|\$999|Private note/);
    await go("/proposals/repair", 410, target);
  }
  await go("/meetings/2000-01-02", 404, history);
  await go("/meetings", 200, history);
  assert.doesNotMatch(await history.content(), /2000-01-02/);
  await cache.close();
  await inspectRecords(4);
  const notice = await read("?id=repair");
  assert.match(notice, /Withdrawn for review/);
  assert.doesNotMatch(notice, /maximum|contract|approved/);
  assert.doesNotMatch(await read("?q=contract"), /Repair contract/);
  await click("Prepare correction");
  await page.getByText(/missing-disposition/).waitFor();
  assert.doesNotMatch(await page.content(), /maximum \$300/);
  await click(/Acknowledge gap/);
  assert.doesNotMatch(await read("?id=repair"), /maximum \$300/);
  await inspectRecords(5);
  await reader.getByText(/Corrected after withdrawal/).waitFor();
  assert.doesNotMatch(await reader.content(), /\$300|\$999|Private note/);
  await reader.close();
  await click(/Withdraw/);
  await click("Prepare correction");
  await click(/Reject · unsupported/);
  await page.getByText(/reject · unsupported/).waitFor();
  await inspectRecords(4);
  const other = await context.newPage();
  await go("/review", 200, other);
  await click("End session");
  await other.getByRole("heading", { name: "Reviewer sign-in" }).waitFor();
  assert.doesNotMatch(await other.content(), /Private note|access@1/);
  await other.close();
  await go("/review", 403);
  assert.deepEqual(errors, []);
  console.log("Synthetic browser checks passed");
} finally {
  await browser?.close();
  server.kill();
}
