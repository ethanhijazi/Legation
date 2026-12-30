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
