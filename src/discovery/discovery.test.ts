import { expect, test } from "vitest";
import { comal, viewer } from "./comal.mts";
import { cachedPages, ingest, openIndex } from "./store.mts";
import { collect, publicAddress, sourceDelay, endpoints } from "./transport.mts";
const w = { from: "2026-10-15", through: "2026-11-17", asOf: "2026-11-18" };
const index = {
  body:
    "<table>" +
    [1314, 1315]
      .map(
        (id) =>
          `<tr><td>Special Meeting</td><td>Oct 15, 2026</td><td><a href="/AgendaViewer.php?clip_id=${id}&amp;view_id=1">Agenda</a></td></tr>`,
      )
      .join("") +
    "</table>",
};
test("split recordings retain separate identities", () => {
  const rows = comal.discover(index.body, w);
  expect(rows.map((r) => r.externalId)).toEqual([
    "granicus:view=1:clip=1314",
    "granicus:view=1:clip=1315",
  ]);
  expect(rows[0]?.minutesStatus).toBe("missing");
  expect(comal.discover(index.body, { ...w, from: "2026-10-16" })).toHaveLength(0);
  expect(() => comal.discover(index.body, { ...w, from: "2026-01-01" })).toThrow(/92/);
});
test("recognizes cancellations and video-only meetings", () => {
  const html = `<table><tr><td>Meeting Cancelled</td><td>10/22/2026</td><td><a href="/AgendaViewer.php?view_id=1&amp;event_id=740">Agenda</a></td></tr>
 <tr><td><span class="visuallyHidden">Event, </span>Commissioners Court Executive Session</td><td>Nov&nbsp;17,&nbsp;2026</td>
 <td><a onclick="window.open('//co-comal-tx.granicus.com/MediaPlayer.php?view_id=1&amp;clip_id=710','player')">Video</a></td></tr></table>`;
  expect(comal.discover(html, w)).toMatchObject([
    { cancelled: true, minutesStatus: "not_expected" },
    {
      title: "Commissioners Court Executive Session",
      minutesStatus: "pending",
      video: expect.stringContaining("710"),
    },
  ]);
  expect(() => comal.discover(html.replace("co-comal-tx.granicus.com", "localhost"), w)).toThrow();
});
test("replays safely and preserves good snapshots on parse failures", () => {
  const db = openIndex(":memory:");
  try {
    expect(ingest(db, { index }, w).changed).toBe(2);
    expect(ingest(db, { index }, w).changed).toBe(0);
    const updated = { body: index.body.replace("Special Meeting", "Special Session") };
    expect(ingest(db, { index: updated }, w).changed).toBe(1);
    for (const body of ["error", index.body + updated.body, index.body + '<a rel="next">More</a>'])
      expect(() => ingest(db, { index: { body } }, w)).toThrow();
    expect(cachedPages(db).index).toEqual(updated);
  } finally {
    db.close();
  }
});
test("rejects ambiguous links and non-public addresses", () => {
  const path = "/AgendaViewer.php?view_id=1&clip_id=1";
  for (const url of [
    "//localhost" + path,
    "https://user@co-comal-tx.granicus.com" + path,
    path + "&clip_id=2",
    path + "&event_id=1",
  ])
    expect(() => viewer(url)).toThrow();
  for (const ip of [
    "127.0.0.1",
    "10.1.2.3",
    "169.254.169.254",
    "100.64.1.1",
    "::1",
    "::ffff:127.0.0.1",
  ])
    expect(publicAddress(ip)).toBe(false);
  expect(publicAddress("8.8.8.8")).toBe(true);
});
test("permission is scoped to the default exclusion", () => {
  const blanket = "User-agent: *\nDisallow: /";
  expect(() => sourceDelay(blanket, [endpoints.index], false)).toThrow();
  expect(sourceDelay(blanket, [endpoints.index], true)).toBe(10000);
  expect(() => sourceDelay(blanket + "ViewPublisher.php", [endpoints.index], true)).toThrow();
  expect(() => sourceDelay(blanket.replace("*", "Legation"), [endpoints.index], true)).toThrow();
});
const robots = {
  status: 200,
  body: Buffer.from("User-agent: *\nAllow: /\nCrawl-delay: 12"),
  headers: { "content-type": "text/plain" },
};
test("conditional requests honor retry and crawl delays", async () => {
  const pauses: number[] = [];
  let attempt = 0;
  const result = await collect(
    "archive",
    { index: { ...index, etag: "v1" } },
    false,
    async (url, headers) => {
      if (url.href === endpoints.robots) return robots;
      expect(headers["If-None-Match"]).toBe("v1");
      return {
        status: [429, 503, 304][attempt++]!,
        body: Buffer.alloc(0),
        headers: { "retry-after": "17" },
      };
    },
    async (ms) => {
      pauses.push(ms);
    },
  );
  expect(result.index?.body).toBe(index.body);
  expect(pauses).toEqual([12000, 17000, 24000]);
});
test("unchanged feeds reuse a recent index and ignore RSS publication dates", async () => {
  const feed = (kind: string) => ({
    body: `<rss><channel><item><pubDate>2027-02-01</pubDate><link>/${kind}Viewer.php?view_id=1&amp;clip_id=1314</link></item></channel></rss>`,
  });
  const cache = {
    index: { ...index, checkedAt: Date.now() },
    agendas: feed("Agenda"),
    minutes: feed("Minutes"),
  };
  const pages = await collect(
    "incremental",
    cache,
    false,
    async (url) => {
      if (url.href === endpoints.robots) return robots;
      expect(url.href).not.toBe(endpoints.index);
      return {
        status: 200,
        headers: { "content-type": "application/xml" },
        body: Buffer.from(url.href === endpoints.agendas ? cache.agendas.body : cache.minutes.body),
      };
    },
    async () => {},
  );
  const db = openIndex(":memory:");
  try {
    expect(ingest(db, pages, w).feedMatches).toBe(1);
  } finally {
    db.close();
  }
});
