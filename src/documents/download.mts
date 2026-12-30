import { setTimeout as sleep } from "node:timers/promises";
import { load } from "cheerio";
import { viewer } from "../discovery/comal.mts";
import {
  host,
  endpoints,
  headers,
  attachmentHost,
  attachmentBase,
  countyPdf,
  sourceGet,
  sourceDelay,
  maxBytes,
} from "../discovery/transport.mts";
export const limit = 25 * 1024 * 1024;
export type Kind = "agenda" | "minutes";
export type Source = { meeting: string; kind: Kind; url: string };
export function validateSource(s: Source) {
  const link = viewer(s.url);
  if (link.externalId !== s.meeting || link.kind !== s.kind || link.url !== s.url)
    throw Error("Mismatched discovery record");
}
export function redirect(source: Source, location: string) {
  const url = new URL(location, source.url);
  const pdf =
    url.origin === "https://" + attachmentHost && countyPdf.test(url.pathname) && !url.search;
  const legacy =
    url.origin === "https://" + host &&
    url.pathname === "/DocumentViewer.php" &&
    url.searchParams.size === 2 &&
    url.searchParams.get("view") === "1" &&
    /^co-comal-tx_[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.pdf$/i.test(
      url.searchParams.get("file") ?? "",
    );
  if (url.username || url.password || url.hash || !(source.kind === "agenda" ? pdf : legacy))
    throw Error("Unapproved document redirect");
  return url;
}
export function validateContent(kind: Kind, body: Buffer, mime: string) {
  if (!body.length || body.length > limit) throw Error("Invalid document size");
  if (
    mime === "application/pdf" &&
    /^%PDF-\d\.\d/.test(body.subarray(0, 8).toString("latin1")) &&
    /%%EOF\s*$/.test(body.subarray(-1024).toString("latin1"))
  )
    return;
  if (kind === "minutes" && mime === "text/html") {
    const $ = load(body);
    $("script,style").remove();
    const text = $("body").text().replace(/\s+/g, " ");
    if (
      /commissioners['’]? court/i.test(text) &&
      /\b(comal|county clerk)\b/i.test(text) &&
      /\b(minutes|motion|attest)\b/i.test(text)
    )
      return;
  }
  throw Error("Invalid document content");
}
export class Removed extends Error {}
export async function download(
  source: Source,
  get = sourceGet,
  wait: (ms: number) => Promise<void> = sleep,
) {
  validateSource(source);
  const robots = await get(new URL(endpoints.robots), headers, maxBytes);
  if (robots.status !== 200 || robots.headers["content-type"]?.split(";")[0] !== "text/plain")
    throw Error("Cannot verify source rules");
  const policy = robots.body.toString("utf8");
  let url = new URL(source.url);
  let redirectUrl: string | undefined;
  let delay = sourceDelay(policy, [source.url], true);
  for (let hop = 0; hop <= 1; hop++) {
    await wait(delay);
    const response = await get(url, headers, limit);
    const { status, body } = response;
    if (status === 404 || status === 410) throw new Removed("Document HTTP " + status);
    if (hop === 0 && [301, 302, 303, 307, 308].includes(status) && response.headers.location) {
      url = redirect(source, response.headers.location);
      redirectUrl = url.href;
      // Translate the validated vendor bucket and key to S3 path-style addressing.
      if (url.hostname === attachmentHost) url = new URL(attachmentBase + url.pathname);
      else delay = sourceDelay(policy, [url.href], true);
      continue;
    }
    if (status !== 200) throw Error("Document HTTP " + status);
    const mime = response.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() ?? "";
    if (hop && mime !== "application/pdf") throw Error("Expected redirected PDF");
    validateContent(source.kind, body, mime);
    return {
      body,
      mime,
      ...(redirectUrl ? { redirectUrl } : {}),
      resolvedUrl: url.href,
      retrievedAt: new Date().toISOString(),
    };
  }
  throw Error("Redirect limit exceeded");
}
