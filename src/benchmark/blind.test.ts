import { runInNewContext } from "node:vm";
import { labelsSchema } from "./labels.mts";
import { expect, test } from "vitest";
import { blindWorksheet } from "./blind.mts";

const meeting = "granicus:view=1:clip=999";
const pages = ["data:image/png;base64,AAAA"];
const render = (minutes: string[]) =>
  blindWorksheet(meeting, "a".repeat(64), "b".repeat(64), pages, minutes);

test("blind review starts empty and contains only local images", () => {
  const html = render(pages);
  expect(html).toContain("Minutes p. 1");
  expect(html).toContain("Agenda p. 1");
  expect(html).toContain('method:"blind"');
  expect(html).toContain('<div id="items"></div>');
  expect(html).not.toMatch(/<option[^>]+selected|https?:\/\//i);
  expect(html).toContain("form-action 'none'");
});

test("rejects missing pages, markup and non-image inputs", () => {
  expect(() => render([])).toThrow("No pages");
  expect(() => render(["<script>"])).toThrow("Invalid image");
  expect(() => render(["data:text/html;base64,AAAA"])).toThrow("Invalid image");
});

// Run only our own generated form script with synthetic data. No archived content or network.
test("offline export preserves section identity and blocks unsupported outcomes", () => {
  const html = render(pages);
  const start = html.indexOf("<script>") + "<script>".length;
  const end = html.indexOf("const form =", start);
  expect(end).toBeGreaterThan(start);
  const collect = runInNewContext(html.slice(start, end) + "\ncollect", {}, { timeout: 1000 });
  const row = {
    section: "Action",
    number: "1",
    title: "Synthetic item",
    kind: "unknown",
    presenter: "",
    amounts: "",
    dates: "",
    attachments: "",
    match: "no",
    outcome: "unclear",
    agenda: "1",
    minutes: "",
    note: "No decision evidence.",
  };
  const labels = labelsSchema.parse(collect("Test", [row, { ...row, section: "Workshop" }]));
  expect(labels.method).toBe("blind");
  expect(labels.items.map((i) => i.key)).toEqual([meeting + "/action/1", meeting + "/workshop/1"]);
  expect(labels.items[0]?.presenter).toBeNull();
  expect(() => collect("Test", [row, row])).toThrow(/duplicate/);
  expect(() => collect("Test", [{ ...row, number: "1/2" }])).toThrow(/key/);
  expect(() => collect("Test", [{ ...row, outcome: "approved" }])).toThrow(/minutes/);
  expect(() => collect("Test", [{ ...row, match: "yes" }])).toThrow(/minutes/);
});

test("rejects unbounded page collections and keeps page data out of source URLs until selected", () => {
  expect(() => render(Array(151).fill(pages[0]))).toThrow("Too many pages");
  const html = render(Array(150).fill(pages[0]));
  expect(html.match(/<img hidden /g)).toHaveLength(151);
  expect(html).not.toMatch(/<img[^>]+ src=/);
});
