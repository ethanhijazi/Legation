import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { chromium } from "playwright";

const args = ["scripts/build-prototype.mts", "--serve"];
const env: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  PATH: process.env.PATH,
  LEGATION_APP_ENV: "test",
  LEGATION_FIXTURE_MODE: "true",
};
for (const overrides of [
  { LEGATION_APP_ENV: "production" },
  { NODE_ENV: "production" as const },
  { NEXT_PUBLIC_APP_ENV: "production" },
  { LEGATION_FIXTURE_MODE: "false" },
  { LEGATION_APP_ENV: "" },
  { LEGATION_AUTO_PUBLISH_ENABLED: "true" },
  { LEGATION_PUBLIC_POLLING_ENABLED: "true" },
]) {
  const result = spawnSync(process.execPath, args, {
    env: { ...env, ...overrides },
    timeout: 5000,
    encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Local development or test fixtures only/);
}
const extracted = process.argv.includes("--extracted");
const child = spawn(
  extracted ? "python3" : process.execPath,
  extracted ? ["-I", ".prototype/extracted/launch.py"] : args,
  { env, stdio: ["ignore", "pipe", "inherit"] },
);
try {
  let url = "";
  for await (const line of createInterface({ input: child.stdout })) {
    if (line.startsWith("http://127.0.0.1:")) {
      url = line;
      break;
    }
  }
  assert(url);
  const response = await fetch(url);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const html = readFileSync(
    extracted ? ".prototype/extracted/Legation.html" : ".prototype/Legation.html",
    "utf8",
  );
  assert.equal(await response.text(), html);
  assert.doesNotMatch(
    html,
    /<(?:script|iframe|img|link|source)\b[^>]*(?:src|href)\s*=|@import\s|url\(\s*["']?https?:/i,
  );
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(
    html,
    /reviewerId|jsxDEV|approvalId|revisionHash|SUPABASE_SERVICE_ROLE_KEY|GEMINI_API_KEY|TRIGGER_SECRET_KEY/,
  );
  assert.equal((await fetch(new URL("/", url))).status, 404);
  assert.equal((await fetch(url, { method: "POST" })).status, 404);
  const browser = await chromium.launch({
    executablePath: process.env.LEGATION_BENCHMARK_CHROMIUM,
  });
  try {
    for (const width of [375, 1280]) {
      const p = await browser.newPage({ viewport: { width, height: 860 } });
      p.setDefaultTimeout(10000);
      const errors: string[] = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.route("**/*", (r) => {
        if (r.request().url() === url) return r.continue();
        errors.push(r.request().url());
        return r.abort();
      });
      const fit = async () =>
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          p.url(),
        );
      const click = (selector: string) => p.locator(selector).first().click();
      const button = (name: string) => p.getByRole("button", { name: new RegExp(name) });
      const mock = () => click("nav a[href='#review']");
      await p.goto(url);
      await p.locator(".hero").waitFor();
      await fit();
      await p.screenshot({ path: ".prototype/home-" + width + ".png" });
      await click(".tourLink");
      for (const phrase of [
        "Motion adopted",
        "explicitly record no action",
        "Minutes are missing",
        "Monthly library circulation report",
      ]) {
        await p.getByText(phrase, { exact: false }).first().waitFor();
        await fit();
        assert(await p.locator(".tour").evaluate((el) => document.activeElement === el));
        await click(".tour a");
      }
      await button("Approval blocked").waitFor();
      await button("Reset prototype").click();
      await click(".hero a");
      await p.getByLabel("Search records").fill("unmatched-term");
      await button("Apply filters").click();
      await p.getByText(/No records on this page/).waitFor();
      await p.getByLabel("Search records").fill("cap");
      await p.locator("select[name=stage]").selectOption("approved");
      await button("Apply filters").click();
      await p.getByText(/1 matching record/).waitFor();
      await fit();
      await click("main a[href='#meetings']");
      await click("a[href^='#meeting/']");
      await click("a[href^='#item/']");
      await p.getByText("Decision timeline").waitFor();
      await fit();
      const direct = p.url();
      const evidence = p.locator("aside details").last();
      await evidence.locator("summary").focus();
      await p.keyboard.press("Enter");
      assert.match(await evidence.locator("blockquote").first().innerText(), /300/);
      await p.goBack();
      await p.getByText(/2 recorded parts/).waitFor();
      await p.goForward();
      await p.getByText("Decision timeline").waitFor();
      await mock();
      await button("Approval blocked").waitFor();
      assert(await button("Approval blocked").isDisabled());
      await fit();
      await p.screenshot({ path: ".prototype/review-" + width + ".png" });
      const hidden = async () => {
        await click("nav a[href='#directory']");
        await p.getByText("3 matching records", { exact: false }).waitFor();
        assert.equal(await p.locator("article").count(), 3);
        await p.getByLabel("Search records").fill("cap");
        await button("Apply filters").click();
        await p.getByText(/No records on this page/).waitFor();
        assert.equal(await p.locator("article").count(), 0);
        assert.doesNotMatch(await p.locator("body").innerText(), /\$900|\$300/);
        await mock();
      };
      await hidden();
      await button("Load corrected").click();
      async function approve() {
        const b = button("Simulate");
        await b.waitFor();
        assert(await b.isDisabled());
        await fit();
        await p.getByRole("checkbox").check();
        await b.click();
        await click(".guide a");
        await p.getByText("Decision timeline").waitFor();
        assert.equal(p.url(), direct);
        assert.doesNotMatch(await p.locator("main").innerText(), /\$900/);
      }
      await approve();
      await mock();
      await button("Withdraw for review").click();
      await click(".guide a");
      await p.getByText("This record was withdrawn.").waitFor();
      assert.equal(p.url(), direct);
      await hidden();
      await button("Prepare replacement").click();
      await hidden();
      await approve();
      await p.getByText(/Corrected on/).waitFor();
      await p.goto(url + "#directory?stage=invalid");
      await p.getByText(/Invalid filters/).waitFor();
      await click("main [role=alert] a");
      await p.locator("select[name=stage]").selectOption("no_action");
      await button("Apply filters").click();
      await p.getByText(/2 matching records/).waitFor();
      await click("nav a[href='#method']");
      await p.getByRole("heading", { name: "Methodology and coverage" }).waitFor();
      await button("Reset prototype").click();
      await p.locator(".hero").waitFor();
      assert.deepEqual(errors, []);
      await p.close();
    }
    const hosted = await browser.newPage();
    await hosted.route("**/*", (r) => r.fulfill({ body: html, contentType: "text/html" }));
    await hosted.goto("https://example.invalid" + new URL(url).pathname);
    assert.equal(await hosted.locator("main").count(), 0);
    assert.match(await hosted.locator("#app").innerText(), /Hosted previews are disabled/);
  } finally {
    await browser.close();
  }
  console.log(
    "Prototype navigation, evidence, review, withdrawal, reapproval and isolation passed",
  );
} finally {
  child.kill();
}
