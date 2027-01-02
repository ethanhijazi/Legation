// Run after pnpm build. Local synthetic checks only. Never load hosted credentials.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { setTimeout as pause } from "node:timers/promises";
import { chromium, type Page } from "playwright";

async function localSite(fixture: boolean, check: (page: Page, url: string) => Promise<void>) {
  const port = await new Promise<number>((resolve, reject) => {
    const listener = createServer();
    listener.on("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const address = listener.address();
      if (!address || typeof address === "string") return reject(Error("No test port"));
      listener.close(() => resolve(address.port));
    });
  });
  const url = "http://127.0.0.1:" + port;
  const appEnv = fixture ? "test" : "production";
  const server = spawn(
    process.execPath,
    [
      createRequire(import.meta.url).resolve("next/dist/bin/next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      env: {
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        PATH: process.env.PATH,
        NEXT_PUBLIC_SITE_URL: url,
        LEGATION_APP_ENV: appEnv,
        NEXT_PUBLIC_APP_ENV: appEnv,
        LEGATION_FIXTURE_MODE: String(fixture),
        LEGATION_PUBLIC_POLLING_ENABLED: "false",
        LEGATION_AUTO_PUBLISH_ENABLED: "false",
      },
      stdio: "ignore",
    },
  );
  try {
    for (let i = 0; i < 60; i++) {
      if (server.exitCode !== null) throw Error("Local build failed to start");
      try {
        if ((await fetch(url, { signal: AbortSignal.timeout(1500) })).ok) break;
      } catch {}
      await pause(250);
    }
    assert.equal(server.exitCode, null);
    const browser = await chromium.launch({
      executablePath: process.env.LEGATION_BENCHMARK_CHROMIUM,
    });
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(8000);
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === url ? route.continue() : route.abort(),
      );
      await check(page, url);
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}
if (readdirSync(".").some((name) => /^\.env(?:$|\.local$|\.production(?:\.local)?$)/.test(name)))
  throw Error("Use a clean scratch checkout without local environment files");
async function admin(page: Page, url: string) {
  const response = await page.goto(url + "/admin");
  assert.ok(response?.ok());
  await page.waitForURL(url + "/admin/login");
  const api = url + "/api/admin/session";
  const anonymous = await page.request.get(api);
  assert.equal(anonymous.status(), 403);
  assert.match(anonymous.headers()["cache-control"] ?? "", /no-store/);
  for (const [body, expected] of [
    ["action=login&action=logout", 400],
    ["code=" + "1".repeat(17000), 413],
  ] as const) {
    const denied = await page.request.post(api, {
      headers: { Origin: url, "Content-Type": "application/x-www-form-urlencoded" },
      data: body,
      maxRedirects: 0,
    });
    assert.equal(denied.status(), expected);
  }
  await page.getByLabel("Email").fill("reviewer@example.invalid");
  await page.getByLabel("Password").fill("test-only");
  await page.getByLabel("Authenticator code").fill("123456");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(url + "/admin/login?failed=login");
  assert.match(await page.getByRole("alert").first().innerText(), /Unable to sign in/);
  assert.equal(
    (await page.context().cookies()).some((c) => c.name === "__Host-legation-reviewer"),
    false,
  );
}
async function publicPages(page: Page, url: string) {
  const routes = [
    "/",
    "/proposals",
    "/proposals/example",
    "/meetings",
    "/saved",
    "/methodology",
    "/admin/login",
  ];
  const titles = new Set<string>();
  for (const route of routes) {
    const response = await page.goto(url + route);
    assert.equal(response?.status(), 200, route);
    titles.add(await page.title());
    assert.equal(await page.locator("main h1").count(), 1, route);
    assert.equal(await page.locator("main").count(), 1);
    await page
      .getByText(/FIXTURE MODE ENABLED/)
      .first()
      .waitFor();
    if (!route.startsWith("/admin"))
      assert.equal(await page.locator("nav [aria-current]").count(), 1, route);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      for (const size of [100, 200]) {
        const overflow = await page.evaluate((font) => {
          document.documentElement.style.fontSize = font + "%";
          return document.documentElement.scrollWidth - window.innerWidth;
        }, size);
        assert.ok(
          overflow <= 1,
          route + " overflow " + overflow + " at " + width + "px and " + size + "% text",
        );
      }
    }
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
  }
  assert.equal(titles.size, routes.length, "Every page needs a distinct title");
  await page.goto(url);
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").getAttribute("href"), "#content");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(":focus").getAttribute("id"), "content");
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").getAttribute("href"), "/proposals");
  await page.keyboard.press("Enter");
  await page.waitForURL(url + "/proposals");
  await page.getByRole("link", { name: "Read item" }).click();
  await page.waitForURL(url + "/proposals/example");
  await page.getByText("Outcome unknown").waitFor();
  await page.getByRole("link", { name: "Meetings", exact: true }).click();
  await page.waitForURL(url + "/meetings");
  await page.getByRole("link", { name: /View sample item/ }).click();
  await page.waitForURL(url + "/proposals/example");
  await page.getByText("Outcome unknown").waitFor();
  assert.equal(await page.locator("main button, main form").count(), 0);
  for (const [state, text] of [
    ["loading", "Loading records"],
    ["empty", "No reviewed records"],
    ["error", "could not be loaded"],
    ["stale", "Updates are delayed"],
  ]) {
    await page.goto(url + "/proposals?state=" + state);
    assert.ok((await page.locator("main").innerText()).includes(text!));
    assert.equal(await page.locator("main article").count(), state === "stale" ? 1 : 0);
  }
}
async function noFixtures(page: Page, url: string) {
  for (const path of ["/", "/meetings", "/proposals?state=stale", "/proposals/example"]) {
    const response = await page.goto(url + path);
    assert.equal(response?.status(), path.endsWith("example") ? 404 : 200);
    assert.doesNotMatch(
      await page.content(),
      /\[SYNTHETIC FIXTURE\]|synthetic-fixture-item|SYNTHETIC-1|Updates are delayed|NON-PRODUCTION ENVIRONMENT/,
    );
    assert.equal(await page.locator('a[href="/proposals/example"]').count(), 0);
  }
}
await localSite(true, async (page, url) => {
  await publicPages(page, url);
  await admin(page, url);
});
await localSite(false, noFixtures);
console.log(
  "Public layouts, keyboard focus, reviewer denial and production fixture isolation passed",
);
