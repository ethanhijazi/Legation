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
await localSite(true, admin);
console.log("Local reviewer boundary checks passed");
