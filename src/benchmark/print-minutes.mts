import { load } from "cheerio";
import { chromium } from "playwright";

// Rebuild only static print structure. No executable attributes, URLs or active
// elements are passed to the browser. No item extraction or classification.
const structure = new Set([
  "p",
  "br",
  "div",
  "section",
  "article",
  "header",
  "footer",
  "main",
  "b",
  "i",
  "strong",
  "em",
  "u",
  "s",
  "del",
  "ins",
  "sup",
  "sub",
  "hr",
  "blockquote",
  "pre",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
]);
const skip = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "noscript",
  "template",
  "svg",
  "math",
  "audio",
  "video",
  "canvas",
  "link",
  "meta",
  "base",
  "input",
  "select",
  "button",
  "textarea",
]);
export function printLayout(bytes: Buffer) {
  if (!bytes.length || bytes.length > 4 * 1024 * 1024) throw Error("Invalid HTML minutes size");
  const $ = load(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  let count = 0;
  let visible = false;
  function draw(
    node: ReturnType<typeof $.root>[number]["children"][number],
    depth: number,
  ): string {
    if (++count > 75000 || depth > 80) throw Error("HTML minutes exceed layout limits");
    if (node.type === "text") {
      if (node.data.trim()) visible = true;
      return node.data.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    }
    if (node.type !== "tag" || skip.has(node.name) || Object.hasOwn(node.attribs, "hidden"))
      return "";
    const name = node.name;
    if (name === "img") return " [image omitted] ";
    if (name === "br" || name === "hr") return "<" + name + ">";
    const body = node.children.map((child) => draw(child, depth + 1)).join("");
    if (!structure.has(name)) return body;
    let spans = "";
    // Printed agenda references can depend on list markers. Rebuild only
    // the validated numbering attributes, never raw markup or CSS.
    if (name === "ol" || name === "li") {
      const key = name === "ol" ? "start" : "value";
      const marker = node.attribs[key]?.trim();
      if (marker !== undefined) {
        if (!/^[+-]?[0-9]{1,9}$/.test(marker)) throw Error("Unsupported list numbering");
        spans += " " + key + '="' + Number(marker) + '"';
      }
      if (name === "ol" && Object.hasOwn(node.attribs, "reversed")) spans += " reversed";
      const type = node.attribs.type;
      if (type !== undefined) {
        if (!/^[1AaIi]$/.test(type)) throw Error("Unsupported list type");
        spans += ' type="' + type + '"';
      }
    }
    if (name === "th" || name === "td")
      for (const key of ["colspan", "rowspan"]) {
        const value = node.attribs[key];
        if (value && /^[1-9][0-9]?$/.test(value)) spans += " " + key + '="' + value + '"';
      }
    return "<" + name + spans + ">" + body + "</" + name + ">";
  }
  const content = $("body")
    .contents()
    .toArray()
    .map((node) => draw(node, 0))
    .join("");
  if (!visible) throw Error("No printable HTML minutes");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>
@page{size:letter;margin:0.55in}
body{font:12pt/1.45 "DejaVu Sans",sans-serif;color:black;overflow-wrap:anywhere}
table{border-collapse:collapse;width:100%;margin:.4em 0}
td,th{vertical-align:top;border:1px solid #999;padding:.25em}
pre{white-space:pre-wrap}h1,h2,h3,h4{break-after:avoid}p{orphans:2;widows:2}
</style></head><body>${content}</body></html>`;
}

/** Return a private in-memory print PDF for the same rasterizer as archived PDFs. */
export async function printMinutes(bytes: Buffer) {
  const layout = printLayout(bytes);
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LEGATION_BENCHMARK_CHROMIUM,
    timeout: 15000,
    env: { LANG: "C.UTF-8", PATH: "/usr/bin:/bin", HOME: "/nonexistent", TZ: "UTC" },
  });
  const timer = setTimeout(() => void browser.close().catch(() => {}), 30000);
  try {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      offline: true,
      serviceWorkers: "block",
      locale: "en-US",
      timezoneId: "UTC",
      viewport: { width: 816, height: 1056 },
      deviceScaleFactor: 1,
    });
    let attempted = false;
    await context.route("**/*", (route) => {
      attempted = true;
      return route.abort();
    });
    const page = await context.newPage();
    await page.setContent(layout, { waitUntil: "load", timeout: 10000 });
    const pdf = await page.pdf({
      format: "Letter",
      preferCSSPageSize: true,
      printBackground: false,
    });
    if (attempted || pdf.length > 16 * 1024 * 1024) throw Error("Unsafe or oversized minutes");
    return pdf;
  } catch {
    throw Error("Unable to render HTML minutes safely");
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
}
