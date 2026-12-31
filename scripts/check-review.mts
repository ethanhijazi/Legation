// Standalone, in-memory browser test. No route, listener, worker or hosted session.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { reviewFixture } from "../src/admin/review.fixture.mts";
import { reviewView } from "../src/admin/review-view.server.mts";
import { review, type ReviewCommand } from "../src/admin/review.server.mts";

const resolve = createRequire(import.meta.url).resolve;
const { build } = await import(createRequire(resolve("vitest")).resolve("vite"));
const bundle = await build({
  configFile: false,
  envFile: false,
  logLevel: "error",
  publicDir: false,
  plugins: [
    {
      name: "review-fixture",
      resolveId(id: string) {
        if (id.endsWith("review-entry")) return id;
      },
      load(id: string) {
        if (id.endsWith("review-entry"))
          return `
 import React from "react";
 import {createRoot} from "react-dom/client";
 import {ReviewQueue} from "/src/admin/ReviewQueue.tsx";
 const root=createRoot(document.getElementById("app"));
 window.show=entries=>root.render(React.createElement(ReviewQueue,{entries,onAction:async(lock,choice)=>window.show([await window.act(lock,choice)])}));
 `;
      },
    },
  ],
  build: {
    write: false,
    lib: { entry: "review-entry", formats: ["iife"], name: "ReviewTest" },
    minify: false,
  },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});
const output = (Array.isArray(bundle) ? bundle[0] : bundle).output;
const script = output.find((o: { type: string }) => o.type === "chunk").code;
const css = ["src/app/globals.css", "src/admin/review.css"]
  .map((path) => readFileSync(path, "utf8").replace('@import "tailwindcss";', ""))
  .join("\n");
const browser = await chromium.launch({
  executablePath: process.env.LEGATION_BENCHMARK_CHROMIUM,
  headless: true,
});
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 840 } });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => {
      errors.push("network");
      return route.abort();
    });
    const { initial, current, auth, flow } = await reviewFixture();
    let ledger = initial;
    const view = () => reviewView(ledger, auth, current);
    await page.exposeFunction("act", (lock: string, choice: ReviewCommand) => {
      ledger = review(
        ledger,
        auth,
        current,
        { ...choice, id: randomUUID(), lock },
        "2000-01-01T00:00:00Z",
      );
      return view();
    });
    await page.setContent(
      '<!doctype html><html lang="en"><title>Offline review</title><style>*{box-sizing:border-box}body{margin:0}button{font:inherit}' +
        css +
        '</style><body><div id="app"></div></body></html>',
    );
    await page.addScriptTag({ content: script });
    const show = async (entries: ReturnType<typeof view>[]) =>
      page.evaluate(
        (data) => (window as unknown as { show: (a: unknown) => void }).show(data),
        entries,
      );
    page.setDefaultTimeout(4000);
    await show([]);
    await page.getByText("No drafts to review.").waitFor();
    await show([view()]);
    await page.getByText("Original proposal").waitFor();
    await page.getByText("Adopted wording").waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.tagName), "SUMMARY");
    await page.keyboard.press("Enter");
    assert.equal(
      await page
        .locator("details")
        .first()
        .evaluate((el) => el.hasAttribute("open")),
      true,
    );
    const accept = page.getByRole("button", { name: /Simulate approval/ });
    await accept.focus();
    await page.keyboard.press("Enter");
    const withdraw = page.getByRole("button", { name: /Withdraw · privacy/ });
    await withdraw.click();
    await page.getByText("Draft and evidence withheld.").waitFor();
    assert.equal((await page.locator("body").innerText()).includes("$400"), false);
    await page.getByRole("button", { name: /Request new summary/ }).click();
    await page.getByText("Waiting for a replacement draft.").waitFor();
    assert.equal(ledger.audit.length, 3);
    assert.equal((await page.content()).includes(auth.reviewerId), false);
    await show([reviewView(initial, auth, current, "obsolete")]);
    await page.getByText(/This version changed/).waitFor();
    assert.equal(await page.locator("button:enabled").count(), 0);
    flow.pipeline.advance(100);
    await show([reviewView(initial, auth, current)]);
    await page.getByText("Approval blocked").waitFor();
    assert.equal(await accept.isDisabled(), true);
    assert.deepEqual(errors, []);
    console.log("Synthetic review passed at " + width + "px");
    await page.close();
  }
} finally {
  await browser.close();
}
