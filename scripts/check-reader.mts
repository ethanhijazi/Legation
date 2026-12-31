// Private in-memory React checks. No listener, storage, source fetch or application route.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { fixtureBundle } from "./fixture-browser.mts";
import { readerFixture } from "../src/reader/reader.fixture.mts";
import { project } from "../src/reader/projection.server.mts";

const script = await fixtureBundle(`
 import React from "react";
 import {createRoot} from "react-dom/client";
 import {Directory} from "/src/reader/Directory.tsx";
 import {ProposalDetail} from "/src/reader/ProposalDetail.tsx";
 import {MeetingArchive} from "/src/reader/MeetingArchive.tsx";
 import {ReaderHome} from "/src/reader/ReaderHome.tsx";
 import {Methodology} from "/src/reader/Methodology.tsx";
 const root=createRoot(document.getElementById("app"));
 let catalog;
 function draw(){
 const [path,query]=location.hash.slice(1).split("?");
 const Component=path==="method"?Methodology:path==="home"?ReaderHome:path.startsWith("item/")?ProposalDetail:path.startsWith("meeting")?MeetingArchive:Directory;
 root.render(React.createElement(Component,{catalog,query,path}));
 }
 window.show=data=>{catalog=data;draw()};
 window.addEventListener("hashchange",draw);
`);
const css = ["src/app/globals.css", "src/reader/reader.css"]
  .map((path) => readFileSync(path, "utf8").replace('@import "tailwindcss";', ""))
  .join("\n");
const { row, f } = await readerFixture();
const visible = project([row]);
const browser = await chromium.launch({
  executablePath: process.env.LEGATION_BENCHMARK_CHROMIUM,
  headless: true,
});
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 860 } });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => {
      errors.push("network");
      return route.abort();
    });
    await page.setContent(
      '<!doctype html><html lang="en"><title>Synthetic reader</title><style>*{box-sizing:border-box}body{margin:0}button{font:inherit}' +
        css +
        '</style><body><main id="app" class="wrap content reader"></main></body></html>',
    );
    await page.addScriptTag({ content: script });
    async function show(data: typeof visible) {
      await page.evaluate(
        (value) => (window as unknown as { show: (x: unknown) => void }).show(value),
        data,
      );
    }
    async function fits() {
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
    }
    page.setDefaultTimeout(4000);
    await show(visible);
    await page.getByText("1 matching record", { exact: false }).waitFor();
    await fits();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("name")), "q");
    await page.keyboard.type("unmatched");
    await page.keyboard.press("Enter");
    await page.getByText(/No records on this page/).waitFor();
    assert.equal(await page.evaluate(() => location.hash), "#directory?q=unmatched");
    await page.getByRole("link", { name: "Clear filters" }).click();
    await page.getByLabel("Item type").selectOption("actionable_proposal");
    await page.getByLabel("Meeting date").fill("2000-01-01");
    await page.getByLabel("Stage").selectOption("approved");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await page.waitForFunction(() => location.hash.includes("stage=approved"));
    await page.getByText(/1 matching record/).waitFor();
    // Layout-only copies never enter the release projection.
    await show({
      ...visible,
      items: Array.from({ length: 11 }, (_, i) => ({
        ...visible.items[0]!,
        id: "layout" + i,
        ordinal: i + 1,
      })),
    });
    await page.getByRole("link", { name: "Next page" }).click();
    await page.getByText(/Page 2 of 2/).waitFor();
    assert.match(await page.evaluate(() => location.hash), /stage=approved.*page=2/);
    await page.getByRole("link", { name: "Clear filters" }).click();
    await show(visible);
    const item = visible.items[0]!;
    await page.getByRole("link", { name: item.title }).click();
    await page.getByText("Original wording", { exact: true }).waitFor();
    await page.getByText("Adopted motion", { exact: true }).waitFor();
    const disclosure = page.getByText("Evidence for explanation", { exact: true });
    await disclosure.focus();
    await page.keyboard.press("Enter");
    await page
      .getByText(/Minutes · part 2/)
      .first()
      .waitFor();
    await fits();
    await show({
      ...visible,
      items: [
        {
          ...item,
          title: "Long".repeat(100),
          stage: "unknown",
          adopted: null,
          claims: item.claims.filter((c) => c.label === "proposal"),
          timeline: item.timeline.slice(0, 1),
          correctedOn: "2000-01-02",
        },
      ],
    });
    await page.getByText(/No confirmed outcome/).waitFor();
    await page.getByText(/Corrected on/).waitFor();
    await fits();
    await page.getByRole("link", { name: "View meeting" }).click();
    await page.getByText(/2 recorded parts/).waitFor();
    await fits();
    await page.getByRole("link", { name: "Meeting archive" }).click();
    await page.getByText("1 visible item").waitFor();
    await show({
      ...visible,
      items: [
        { ...item, ordinal: 2, id: "second", title: "Later routine matter", section: "Routine" },
        item,
      ],
    });
    await page.getByText("2 visible items").waitFor();
    await page.getByRole("link", { name: item.date }).click();
    await page.getByText("Later routine matter").waitFor();
    assert.deepEqual(await page.locator("article h3").allTextContents(), [
      item.title,
      "Later routine matter",
    ]);
    await show({ ...visible, items: [{ ...item, minutes: "pending", session: "special" }] });
    await page.getByText(/Special meeting.*Minutes pending/).waitFor();
    await show(visible);
    await page.getByRole("link", { name: item.title }).click();
    await page.getByText("Original wording", { exact: true }).waitFor();
    const gone = project(
      [{ ...row, release: { ...row.release!, status: "fixture-withdrawn" } }],
      "ready",
      item.id,
    );
    await show(gone);
    await page.getByText(/record was withdrawn/).waitFor();
    assert.equal((await page.locator("body").innerText()).includes("$400"), false);
    await page.getByRole("link", { name: "All proposals" }).click();
    await show(visible);
    await page.getByRole("link", { name: "Home" }).click();
    await page.getByText("Why this is highlighted").waitFor();
    const method = page.getByRole("link", { name: "Methodology and coverage" });
    await method.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "Corrections" }).waitFor();
    await fits();
    assert.equal(await page.locator("form").count(), 0);
    await page.getByRole("link", { name: "Home" }).click();
    await fits();
    await page.getByRole("link", { name: "Check the timeline and evidence" }).click();
    await page.getByText("Original wording", { exact: true }).waitFor();
    await page.getByRole("link", { name: "All proposals" }).click();
    await show(project([]));
    await page.getByText("No records available yet.").waitFor();
    await show(project([], "error"));
    await page.getByText(/Records are unavailable/).waitFor();
    await show(project([], "stale"));
    await page.getByText(/overdue/).waitFor();
    assert.equal((await page.content()).includes(f.auth.reviewerId), false);
    assert.deepEqual(errors, []);
    console.log("Synthetic reader passed at " + width + "px");
    await page.close();
  }
} finally {
  await browser.close();
}
