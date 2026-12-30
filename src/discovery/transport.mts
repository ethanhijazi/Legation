import { lookup } from "node:dns";
import { Agent, get } from "node:https";
import type { IncomingHttpHeaders } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import ipaddr from "ipaddr.js";
import robotsParser from "robots-parser";

export const host = "co-comal-tx.granicus.com";
const base = "https://" + host;
export const endpoints = {
  robots: base + "/robots.txt",
  index: base + "/ViewPublisher.php?view_id=1",
  agendas: base + "/ViewPublisherRSS.php?view_id=1&mode=agendas",
  minutes: base + "/ViewPublisherRSS.php?view_id=1&mode=minutes",
};
const bucket = "granicus_production_attachments";
export const attachmentHost = bucket + ".s3.amazonaws.com";
export const attachmentBase = "https://s3.amazonaws.com/" + bucket;
export const countyPdf = /^\/co-comal-tx\/[a-f0-9]{32,64}\.pdf$/i;
export const maxBytes = 4 * 1024 * 1024;
export const headers = { "User-Agent": "Legation/0.1 (Comal County Commissioners Court)" };
export function publicAddress(value: string) {
  const ip = ipaddr.parse(value);
  return ip.kind() === "ipv4" && ip.range() === "unicast";
}
const opts = { keepAlive: false, proxyEnv: process.env };
const agent = new Agent(opts);
export async function sourceGet(url: URL, headers: Record<string, string>, limit: number) {
  const pdf =
    url.href.startsWith(attachmentBase + "/") &&
    countyPdf.test(url.href.slice(attachmentBase.length));
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.hash ||
    (!pdf && url.hostname !== host)
  )
    throw Error("Unapproved source");
  return new Promise<{ body: Buffer; status: number; headers: IncomingHttpHeaders }>(
    (resolve, reject) => {
      get(
        url,
        {
          agent,
          family: 4,
          headers,
          signal: AbortSignal.timeout(15000),
          lookup(name, _, cb) {
            if (name !== url.hostname) return cb(Error("Unexpected hostname"), "", 4);
            lookup(name, { family: 4 }, (err, address) => {
              if (err || !publicAddress(address))
                return cb(err ?? Error("Non-public address"), "", 4);
              cb(null, address, 4);
            });
          },
        },
        (res) => {
          const status = res.statusCode ?? 0;
          const h = res.headers;
          if (status !== 200) {
            res.destroy();
            resolve({ status, headers: h, body: Buffer.alloc(0) });
            return;
          }
          if (Number(h["content-length"]) > limit) {
            res.destroy();
            reject(Error("Response too large"));
            return;
          }
          let size = 0;
          const chunks: Buffer[] = [];
          res.on("error", reject);
          res.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > limit) res.destroy(Error("Response too large"));
            else chunks.push(chunk);
          });
          res.on("end", () => resolve({ status, headers: h, body: Buffer.concat(chunks) }));
        },
      ).on("error", reject);
    },
  );
}

export function sourceDelay(body: string, urls: string[], authorized: boolean) {
  if (!/^user-agent\s*:/im.test(body)) throw Error("Unrecognized robots.txt");
  const rules = robotsParser(endpoints.robots, body);
  const delay = Math.max(10000, (rules.getCrawlDelay("Legation") ?? 0) * 1000);
  if (!Number.isFinite(delay) || delay > 120000) throw Error("Crawl delay exceeds budget");
  for (const url of urls) {
    if (rules.isAllowed(url, "Legation") === true) continue;
    const lines = body.split(/\r?\n/);
    const line = rules.getMatchingLineNumber(url, "Legation");
    if (
      !authorized ||
      !/^user-agent:\s*\*\s*$/i.test(lines[line - 2] ?? "") ||
      !/^disallow:\s*\/\s*$/i.test(lines[line - 1] ?? "") ||
      /^user-agent:\s*legation/im.test(body)
    )
      throw Error("Discovery denied by robots.txt");
    console.warn("Using explicit permission for the default Comal exclusion.");
  }
  return delay;
}
export type Snapshot = { body: string; etag?: string; modified?: string; checkedAt?: number };
type Page = keyof typeof endpoints;
export type Pages = Partial<Record<Page, Snapshot>>;
export async function collect(
  mode: "archive" | "incremental",
  cache: Pages,
  authorized = false,
  request = sourceGet,
  wait: (ms: number) => Promise<void> = sleep,
) {
  let delay = 10000;
  async function read(page: Page): Promise<Snapshot> {
    const old = page === "robots" ? undefined : cache[page];
    let pause = page === "robots" ? 0 : delay;
    for (let i = 0; i < 3; i++) {
      if (pause) await wait(pause);
      const {
        status,
        body,
        headers: h,
      } = await request(
        new URL(endpoints[page]),
        {
          ...headers,
          ...(old?.etag ? { "If-None-Match": old.etag } : {}),
          ...(old?.modified ? { "If-Modified-Since": old.modified } : {}),
        },
        maxBytes,
      );
      if (status === 304 && old && (old.etag || old.modified))
        return { ...old, checkedAt: Date.now() };
      if (status === 200) {
        const mime = h["content-type"]?.split(";")[0]?.trim().toLowerCase() ?? "";
        const allowed =
          page === "robots"
            ? ["text/plain"]
            : page === "index"
              ? ["text/html"]
              : ["application/rss+xml", "text/xml", "application/xml"];
        if (!allowed.includes(mime)) throw Error("Invalid " + page + " type");
        return {
          body: body.toString("utf8"),
          etag: h.etag,
          modified: h["last-modified"],
          checkedAt: Date.now(),
        };
      }
      if (i === 2 || (status < 500 && status !== 429)) throw Error(page + " HTTP " + status);
      const after = h["retry-after"] ?? "0";
      pause = Math.max(
        delay * 2 ** i,
        /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now(),
      );
      if (!Number.isFinite(pause) || pause > 120000) throw Error("Defer until Retry-After");
    }
    throw Error("Retry limit");
  }
  const pages: Page[] = mode === "archive" ? ["index"] : ["agendas", "minutes", "index"];
  delay = sourceDelay(
    (await read("robots")).body,
    pages.map((p) => endpoints[p]),
    authorized && mode === "archive",
  );
  const result: Pages = {};
  for (const p of pages) {
    const age = Date.now() - (cache.index?.checkedAt ?? 0);
    if (
      p === "index" &&
      mode === "incremental" &&
      cache.index &&
      age >= 0 &&
      age < 86400000 &&
      result.agendas?.body === cache.agendas?.body &&
      result.minutes?.body === cache.minutes?.body
    )
      result.index = cache.index;
    else result[p] = await read(p);
  }
  return result;
}
