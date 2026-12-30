import { load } from "cheerio";
import { z } from "zod";
import { host } from "./transport.mts";
import type { SourceAdapter, DiscoveryWindow, DiscoveredMeeting } from "../domain/records.ts";
const paths = new Map<string, string>([
  ["/AgendaViewer.php", "agenda"],
  ["/MinutesViewer.php", "minutes"],
  ["/MediaPlayer.php", "video"],
  ["/MetaViewer.php", "attachment"],
]);
export function viewer(href: string) {
  const origin = "https://" + host;
  const u = new URL(href, origin);
  const kind = paths.get(u.pathname);
  const p = u.searchParams;
  const id = /^[1-9]\d{0,15}$/;
  const event = p.get("event_id"),
    clip = p.get("clip_id"),
    doc = p.get("doc_id"),
    meta = p.get("meta_id");
  const number = event ?? clip ?? "";
  if (
    u.origin !== origin ||
    u.username ||
    u.password ||
    u.hash ||
    !kind ||
    !id.test(number) ||
    p.get("view_id") !== "1" ||
    p.size !== 2 + Number(doc !== null) + Number(meta !== null) ||
    (event !== null && (kind !== "agenda" || clip !== null)) ||
    (doc !== null && (kind !== "minutes" || !z.uuid().safeParse(doc).success)) ||
    (kind === "attachment" ? !id.test(meta ?? "") : meta !== null)
  )
    throw Error("Rejected Granicus viewer URL");
  const type = event ? "event" : "clip";
  const q = new URLSearchParams({ view_id: "1", [type + "_id"]: number });
  if (doc) q.set("doc_id", doc.toLowerCase());
  if (meta) q.set("meta_id", meta);
  return {
    kind,
    url: origin + u.pathname + "?" + q,
    externalId: "granicus:view=1:" + type + "=" + number,
  };
}
export function validateWindow(w: DiscoveryWindow) {
  for (const d of [w.from, w.through, w.asOf]) z.iso.date().parse(d);
  if (w.from > w.through || Date.parse(w.through) - Date.parse(w.from) >= 92 * 86400000)
    throw Error("Choose 1–92 calendar days");
}
function date(text: string) {
  const match = text.match(
    /\b(\d{1,2}|Jan[a-z]*|Feb[a-z]*|Mar[a-z]*|Apr[a-z]*|May|Jun[a-z]*|Jul[a-z]*|Aug[a-z]*|Sep[a-z]*|Oct[a-z]*|Nov[a-z]*|Dec[a-z]*)[. ]*[ /](\d{1,2})[,]?[ /](\d{4})\b/i,
  );
  if (!match) return z.iso.date().parse(text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]);
  const month =
    Number(match[1]) ||
    1 +
      "jan feb mar apr may jun jul aug sep oct nov dec"
        .split(" ")
        .indexOf(match[1]!.slice(0, 3).toLowerCase());
  return z.iso
    .date()
    .parse([match[3], String(month).padStart(2, "0"), match[2]!.padStart(2, "0")].join("-"));
}
export const comal: SourceAdapter = {
  sourceId: "comal-granicus-v1",
  jurisdiction: "comal-county-commissioners-court",
  allowedHosts: [host],
  discover(index, w) {
    validateWindow(w);
    const $ = load(index);
    $("script,style,span.visuallyHidden").remove();
    if ($('[rel~="next"]').length) throw Error("Unexpected pagination");
    const records = new Map<string, DiscoveredMeeting>();
    $("tr").each((_, row) => {
      const cells = $(row)
        .children("td")
        .toArray()
        .map((td) => $(td).text().replace(/\s+/g, " ").trim());
      if (!cells.length) return;
      const text = cells.join(" ");
      const hrefs: string[] = [];
      $(row)
        .find("a")
        .each((_, a) => {
          const href = $(a).attr("href") ?? "";
          if (/(?:AgendaViewer|MinutesViewer|MediaPlayer|MetaViewer)\.php/i.test(href))
            hrefs.push(href);
          const player = $(a)
            .attr("onclick")
            ?.match(/^\s*window\.open\(\s*['"]([^'"]*\/MediaPlayer\.php\?[^'"]+)['"]\s*[,)]/i);
          if (player?.[1]) hrefs.push(player[1]);
        });
      if (!hrefs.length) {
        if (/commissioners['’]? court/i.test(text)) throw Error("No stable meeting ID");
        return;
      }
      const links = hrefs.map(viewer);
      const externalId = links[0]!.externalId;
      if (links.some((l) => l.externalId !== externalId)) throw Error("Conflicting IDs");
      const urls = (kind: string) =>
        [...new Set(links.filter((l) => l.kind === kind).map((l) => l.url))].sort();
      const one = (kind: string) => {
        const list = urls(kind);
        if (list.length > 1) throw Error("Conflicting links");
        return list[0] ?? null;
      };
      const meetingDate = date(text);
      const title =
        cells.find((s) => /commissioners['’]? court|meeting|session|workshop/i.test(s)) ??
        cells.find(Boolean);
      if (!title) throw Error("Missing title");
      const age = (Date.parse(w.asOf) - Date.parse(meetingDate)) / 86400000;
      const minutes = one("minutes"),
        cancelled = /\bcancell?ed\b/i.test(text);
      const record: DiscoveredMeeting = {
        externalId,
        meetingDate,
        title,
        cancelled,
        agenda: one("agenda"),
        minutes,
        video: one("video"),
        attachments: urls("attachment"),
        minutesStatus: minutes
          ? "available"
          : cancelled || age < 0
            ? "not_expected"
            : age <= 28
              ? "pending"
              : "missing",
      };
      if (
        records.has(externalId) &&
        JSON.stringify(records.get(externalId)) !== JSON.stringify(record)
      )
        throw Error("Conflicting rows");
      records.set(externalId, record);
    });
    if (!records.size) throw Error("No recognizable meeting rows");
    return [...records.values()]
      .filter((r) => r.meetingDate >= w.from && r.meetingDate <= w.through)
      .sort(
        (a, b) =>
          a.meetingDate.localeCompare(b.meetingDate) || a.externalId.localeCompare(b.externalId),
      );
  },
};
export function hints(xml: string, kind: "agenda" | "minutes") {
  const $ = load(xml, { xml: true });
  const items = $("rss > channel > item");
  if (!items.length || $('[rel="next"]').length) throw Error("Missing or paginated feed");
  return items.toArray().map((item) => {
    const link = viewer($(item).children("link").text().trim());
    if (link.kind !== kind) throw Error("Unexpected feed");
    return link.externalId;
  });
}
