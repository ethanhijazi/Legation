import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { archive } from "./archive.mts";
import { download, limit, redirect, Removed, validateContent, type Source } from "./download.mts";
import { sourceGet } from "../discovery/transport.mts";
import type { Objects } from "./storage.mts";

const source: Source = {
  meeting: "granicus:view=1:clip=1319",
  kind: "minutes",
  url: "https://co-comal-tx.granicus.com/MinutesViewer.php?view_id=1&clip_id=1319",
};
const agenda: Source = { ...source, kind: "agenda", url: source.url.replace("Minutes", "Agenda") };
const target =
  "https://granicus_production_attachments.s3.amazonaws.com/co-comal-tx/748ffcbaeddbb5edd41ed60d08f4724c0.pdf";
const pathStyle =
  "https://s3.amazonaws.com/granicus_production_attachments/co-comal-tx/748ffcbaeddbb5edd41ed60d08f4724c0.pdf";
const skip = async () => {};
const robots = {
  status: 200,
  headers: { "content-type": "text/plain" },
  body: Buffer.from("User-agent: *\nAllow: /"),
};
const pdf = Buffer.from("%PDF-1.7\nsynthetic\n%%EOF");
function setup() {
  const db = new DatabaseSync(":memory:");
  const entries = new Map<string, Buffer>();
  const storage: Objects = {
    async read(key) {
      return entries.get(key) ?? null;
    },
    async create(key, data) {
      if (entries.has(key)) throw Error("Unexpected overwrite");
      entries.set(key, data);
    },
  };
  const save = (text: string) =>
    archive(db, storage, source, async () => ({
      body: Buffer.from("<p>Comal Commissioners Court minutes " + text + "</p>"),
      mime: "text/html",
      retrievedAt: new Date().toISOString(),
      resolvedUrl: source.url,
    }));
  return { db, entries, storage, save };
}
test("replays, revises and reverts without duplicating original bytes", async () => {
  const { db, entries, save } = setup();
  try {
    const first = await save("A");
    expect(await save("A")).toEqual({ ...first, status: "unchanged" });
    expect(entries.size).toBe(2);
    const next = await save("B");
    expect(next.version.supersedesId).toBe(first.version.id);
    expect(next.version.sha256).not.toBe(first.version.sha256);
    const reverted = await save("A");
    expect(reverted.version.supersedesId).toBe(next.version.id);
    expect(reverted.version.objectPath).toBe(first.version.objectPath);
    expect(entries.size).toBe(5);
  } finally {
    db.close();
  }
});
test("removed and transient failures preserve earlier history", async () => {
  const { db, entries, storage, save } = setup();
  try {
    await save("original");
    for (const status of [410, 503]) {
      const task = archive(db, storage, source, (s) =>
        download(
          s,
          async (url) => (url.pathname === "/robots.txt" ? robots : { ...robots, status }),
          skip,
        ),
      );
      await expect(task).rejects.toThrow(status === 410 ? Removed : /503/);
    }
    expect(entries.size).toBe(2);
    expect(
      db.prepare("SELECT status,version FROM document_attempts WHERE id>1 ORDER BY id").all(),
    ).toEqual([
      { status: "removed", version: null },
      { status: "unreachable", version: null },
    ]);
  } finally {
    db.close();
  }
});
test("missing, failed or corrupted uploads never complete", async () => {
  const { db, entries, storage, save } = setup();
  try {
    const original = storage.create;
    storage.create = async () => {
      throw Error("offline");
    };
    await expect(save("A")).rejects.toThrow(/offline/);
    storage.create = async () => {};
    await expect(save("A")).rejects.toThrow(/verification/);
    expect(entries.size).toBe(0);
    storage.create = original;
    const valid = await save("A");
    entries.set(valid.version.objectPath, Buffer.from("corrupt"));
    await expect(save("A")).rejects.toThrow(/disagree/);
    expect(
      db
        .prepare(
          "SELECT count(*) AS n FROM document_attempts WHERE status='storage_failed' AND version IS NULL",
        )
        .get()?.n,
    ).toBe(3);
  } finally {
    db.close();
  }
});
test("accepts only the vendor redirect and preserves bucket and key", async () => {
  const calls: string[] = [];
  const result = await download(
    agenda,
    async (url) => {
      calls.push(url.href);
      if (url.pathname === "/robots.txt") return robots;
      if (url.href === agenda.url)
        return { status: 302, headers: { location: target }, body: Buffer.alloc(0) };
      return { status: 200, headers: { "content-type": "application/pdf" }, body: pdf };
    },
    skip,
  );
  expect(calls.slice(1)).toEqual([agenda.url, pathStyle]);
  expect(result).toMatchObject({ redirectUrl: target, resolvedUrl: pathStyle });
  expect(result.body).toEqual(pdf);
  await expect(
    download(
      agenda,
      async (url) =>
        url.pathname === "/robots.txt"
          ? robots
          : { status: 302, headers: { location: target }, body: Buffer.alloc(0) },
      skip,
    ),
  ).rejects.toThrow(/302/);
  for (const url of [
    pathStyle,
    "https://127.0.0.1",
    target.replace("https", "http"),
    target.replace("co-comal-tx", "other"),
    target + "?url=evil",
    target.replace("s3.amazonaws.com", "s3.amazonaws.com.invalid"),
  ])
    expect(() => redirect(agenda, url)).toThrow();
  expect(() => redirect(source, target)).toThrow();
});
test.each([
  pathStyle.replace("granicus_production_attachments", "other"),
  pathStyle.replace("co-comal-tx", "other"),
  pathStyle + "?versionId=1",
  pathStyle.replace(".pdf", ".html"),
  target,
])("rejects unapproved transport URL %s", async (url) => {
  await expect(sourceGet(new URL(url), {}, limit)).rejects.toThrow("Unapproved source");
});
test("rejects malformed files, HTML errors, false MIME types and size violations", () => {
  for (const body of [
    Buffer.alloc(0),
    Buffer.alloc(limit + 1),
    Buffer.from("%PDF-1.7\ntruncated"),
    Buffer.from("<html>Forbidden</html>"),
  ])
    expect(() => validateContent("agenda", body, "application/pdf")).toThrow();
  expect(() =>
    validateContent("minutes", Buffer.from("<html>Login</html>"), "text/html"),
  ).toThrow();
  expect(() => validateContent("agenda", pdf, "text/plain")).toThrow();
});
