import { spawnSync } from "node:child_process";
import { load } from "cheerio";
import cheerio from "cheerio/package.json" with { type: "json" };

export interface Part {
  raw: string;
  pageNumber: number | null;
  sectionLabel: string | null;
  htmlStart: number | null;
  issues: string[];
}
export interface Parsed {
  engine: string;
  parts: Part[];
  issues: string[];
}

function native(tool: "pdftotext" | "pdfinfo", args: string[], input?: Buffer) {
  // stdin only. Do not pass worker secrets or credentials to the parser.
  const result = spawnSync(
    "/usr/bin/prlimit",
    ["--as=536870912", "--cpu=10", "--core=0", "--", tool, ...args],
    {
      input,
      encoding: "utf8",
      timeout: 15000,
      killSignal: "SIGKILL",
      maxBuffer: 8 * 1024 * 1024,
      env: { NODE_ENV: "production", PATH: "/usr/bin:/bin", LANG: "C", HOME: "/nonexistent" },
    },
  );
  if (result.error) throw Error("Native PDF tools unavailable or resource limit exceeded");
  return result;
}
export function parsePdf(bytes: Buffer): Parsed {
  const version = native("pdftotext", ["-v"]).stderr.match(/pdftotext version ([\d.]+)/)?.[1];
  if (!version) throw Error("Missing Poppler version");
  const engine = "poppler-layout@" + version;
  const info = native("pdfinfo", ["-"], bytes);
  const pages = Number(info.stdout.match(/^Pages:\s+(\d+)/m)?.[1]);
  if (info.status !== 0 || !pages || pages > 300)
    return { engine, parts: [], issues: ["invalid-or-unsupported-pdf"] };
  const text = native("pdftotext", ["-layout", "-enc", "UTF-8", "-", "-"], bytes);
  const issues: string[] = [];
  if (text.status !== 0 || text.stderr.trim() || info.stderr.trim())
    issues.push("pdf-parser-warning");
  const raw = text.stdout.split("\f");
  if (raw.at(-1) === "") raw.pop();
  if (raw.length !== pages) issues.push("page-count-mismatch");
  // Never collapse a blank page into its neighbour.
  const parts = raw.map((page, i): Part => ({
    raw: page,
    pageNumber: i + 1,
    sectionLabel: null,
    htmlStart: null,
    issues: [],
  }));
  return { engine, parts, issues };
}

export function parseHtml(bytes: Buffer): Parsed {
  const engine = "cheerio@" + cheerio.version;
  const issues: string[] = [];
  const $ = load(bytes.toString("utf8"), { sourceCodeLocationInfo: true });
  // Parse inertly and return only decoded text. Never serialize source markup.
  $(
    "script,style,template,noscript,iframe,object,embed,svg,math,form,canvas,video,audio,[hidden],[aria-hidden=true]",
  ).remove();
  $("[style]").each((_, el) => {
    if (/(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test($(el).attr("style") ?? ""))
      $(el).remove();
  });
  const parts: Part[] = [];
  let start = 0;
  let label = "Preamble";
  let current: string[] = [];
  let ordinal = 0;
  const finish = () => {
    const raw = current.join("");
    if (raw.trim())
      parts.push({ raw, pageNumber: null, sectionLabel: label, htmlStart: start, issues: [] });
    current = [];
  };
  const blocks = new Set(
    "br p div li tr td th blockquote section article header footer h1 h2 h3 h4 h5 h6 table".split(
      " ",
    ),
  );
  const children = $("body").contents().toArray();
  // A null stack entry closes a block, including when followed by bare text.
  const stack: Array<(typeof children)[number] | null> = children.reverse();
  while (stack.length) {
    const node = stack.pop();
    if (!node) {
      current.push("\n");
      continue;
    }
    if (node.type === "text") {
      current.push(node.data);
      continue;
    }
    if (node.type !== "tag") continue;
    const tag = node.name;
    if (
      tag === "table" ||
      /^h[1-6]$/.test(tag) ||
      (tag === "strong" &&
        /^(?:\d+:\d+ [AP]M )?[A-Z ]*AGENDA(?: CONTINUED)?:$/i.test($(node).text().trim()))
    ) {
      finish();
      start = node.sourceCodeLocation?.startOffset ?? 0;
      if (tag === "table") {
        const rows = $(node).find("tr").toArray();
        const widths = rows.map((r) => $(r).children("td,th").length);
        if (
          !rows.length ||
          !widths[0] ||
          new Set(widths).size > 1 ||
          $(node).find("table,[rowspan],[colspan]").length ||
          rows.some((r) =>
            $(r)
              .children("td,th")
              .toArray()
              .some((c) => !$(c).text().trim()),
          ) ||
          $(node)
            .find("td.numberspace")
            .toArray()
            .some((c) => !/^\d+[.)]$/.test($(c).text().trim()) || !$(c).next("td").length)
        )
          issues.push("irregular-table");
        label = "Table " + ++ordinal;
      } else label = $(node).text().replace(/\s+/g, " ").trim().slice(0, 160) || "Heading";
    }
    if (blocks.has(tag)) {
      current.push("\n");
      if (node.children.length) stack.push(null);
    }
    for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]!);
  }
  finish();
  if (!ordinal) issues.push("missing-minutes-tables");
  return { engine, issues: [...new Set(issues)], parts };
}
