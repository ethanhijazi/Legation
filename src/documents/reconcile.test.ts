import { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { archive, type DocumentVersion } from "./archive.mts";
import {
  verifyInventoryReadback,
  planArchive,
  planInventory,
  type DocumentVersionRow,
} from "./reconcile.mts";
import type { Objects } from "./storage.mts";

async function fixture(sequence = "AAB", clip = 900001) {
  const db = new DatabaseSync(":memory:");
  const blobs = new Map<string, Buffer>();
  const manifests: { path: string; version: DocumentVersion }[] = [];
  const storage: Objects = {
    async read(key) {
      return blobs.get(key) ?? null;
    },
    async create(path, body) {
      if (blobs.has(path)) throw Error("overwrite");
      blobs.set(path, body);
      if (path.startsWith("versions/"))
        manifests.unshift({ path, version: JSON.parse(body.toString()) });
    },
  };
  const meeting = "granicus:view=1:clip=" + clip;
  const kind = "minutes" as DocumentVersion["kind"];
  const url = "https://co-comal-tx.granicus.com/MinutesViewer.php?view_id=1&clip_id=" + clip;
  let expectedHead = "";
  try {
    for (const label of sequence) {
      const result = await archive(db, storage, { meeting, kind, url }, async () => ({
        body: Buffer.from("<p>Synthetic Comal Commissioners Court minutes " + label + "</p>"),
        mime: "text/html",
        resolvedUrl: url,
        retrievedAt: "2000-01-01T00:00:00.000Z",
      }));
      expectedHead = result.version.id;
    }
  } finally {
    db.close();
  }
  return {
    meetings: [{ id: randomUUID(), source_id: "granicus-view-1", external_id: meeting }],
    rows: [] as DocumentVersionRow[],
    streams: [{ meeting, kind, expectedHead, manifests }],
    blobs,
  };
}

function projected(input: Parameters<typeof planArchive>[0]) {
  return planArchive(input).pending.map((row) => ({ ...row, object_path: "sha256/" + row.sha256 }));
}

test("real archive output, link order, UUID citations, prefix replay and SQL generated paths", async () => {
  const input = await fixture();
  const [a, b] = projected(input);
  expect(a && b).toBeTruthy();
  expect(b!.supersedes_id).toBe(a!.id);
  expect(b!.id).toBe(input.streams[0]!.expectedHead);
  input.rows.push({ ...a!, retrieved_at: "1999-12-31T18:00:00.000000-06:00" });
  const result = planArchive(input);
  expect(result.pending.map((r) => r.id)).toEqual([b!.id]);
  expect(result.pending[0]).not.toHaveProperty("object_path");
  input.rows.push(b!);
  expect(planArchive(input)).toEqual({
    pending: [],
    replayed: 2,
    review: [input.meetings[0]!.external_id + "/minutes"],
  });
});

test("reversion preserves all three UUIDs and blocks the current SQL unique constraint", async () => {
  const input = await fixture("AABAA");
  const versions = input.streams[0]!.manifests.map((m) => m.version);
  expect(new Set(versions.map((v) => v.id)).size).toBe(3);
  expect(new Set(versions.map((v) => v.sha256)).size).toBe(2);
  expect(() => planArchive(input)).toThrow(/Recurring/);
});

test("revalidates prior bytes even on replay", async () => {
  const input = await fixture();
  input.rows = projected(input);
  const key = input.rows[0]!.object_path;
  const bytes = input.blobs.get(key)!;
  input.blobs.delete(key);
  expect(() => planArchive(input)).toThrow(/blob/);
  input.blobs.set(key, Buffer.alloc(bytes.length));
  expect(() => planArchive(input)).toThrow(/blob/);
});

test("rejects missing tail, broken chain, forks and duplicate UUIDs", async () => {
  const input = await fixture();
  const entries = input.streams[0]!.manifests;
  const tail = entries.shift()!;
  expect(() => planArchive(input)).toThrow(/head/);
  entries.push(tail, tail);
  expect(() => planArchive(input)).toThrow(/duplicate manifest/);
  entries.pop();
  tail.version.id = entries[0]!.version.id;
  expect(() => planArchive(input)).toThrow(/UUID/);
  entries.shift();
  expect(() => planArchive(input)).toThrow(/chain/);
});

test("stored gaps, unlisted versions and conflicting metadata block the batch", async () => {
  const input = await fixture();
  const rows = projected(input);
  input.rows = rows.slice(1);
  expect(() => planArchive(input)).toThrow(/gap/);
  input.rows = [...rows, { ...rows[0]!, id: randomUUID() }];
  expect(() => planArchive(input)).toThrow(/Unmatched/);
  for (const change of [
    { meeting_id: randomUUID() },
    { supersedes_id: randomUUID() },
    { external_id: "other" },
    { object_path: "other" },
    { retrieved_at: "2000-01-01T00:00:00.000001Z" },
  ]) {
    input.rows = [{ ...rows[0]!, ...change }];
    expect(() => planArchive(input)).toThrow(/Conflicting|timestamp/);
  }
});

test("shared content remains meeting scoped and later failure leaves no partial change", async () => {
  const one = await fixture("A"),
    two = await fixture("A", 900002);
  const input = {
    ...one,
    meetings: one.meetings.concat(two.meetings),
    streams: one.streams.concat(two.streams),
  };
  const rows = projected(input);
  expect(rows[0]!.sha256).toBe(rows[1]!.sha256);
  expect(rows[0]!.meeting_id).not.toBe(rows[1]!.meeting_id);
  const version = two.streams[0]!.manifests[0]!.version;
  version.resolvedUrl = "http://127.0.0.1/";
  expect(() => planArchive(input)).toThrow(/resolution/);
  expect(input.rows).toEqual([]);
  version.resolvedUrl = version.sourceUrl;
  expect(projected(input)).toEqual(rows);
  input.meetings.push(one.meetings[0]!);
  expect(() => planArchive(input)).toThrow(/Ambiguous/);
});

test("raw archive inventory accepts writer output and fails closed on truncation or extra objects", async () => {
  const input = await fixture();
  const inventory = { ...input, heads: input.streams, objects: input.blobs };
  expect(planInventory(inventory)).toEqual(planArchive(input));
  const path = input.streams[0]!.manifests[0]!.path;
  const saved = input.blobs.get(path)!;
  input.blobs.delete(path);
  expect(() => planInventory(inventory)).toThrow(/Unreferenced|head/);
  input.blobs.set(path, saved);
  input.blobs.set("versions/other/first.json", saved);
  expect(() => planInventory(inventory)).toThrow(/Unselected/);
});

test("ambiguous or invalid manifest bytes never surface raw data", async () => {
  const input = await fixture("A");
  const path = input.streams[0]!.manifests[0]!.path;
  const saved = input.blobs.get(path)!;
  for (const bad of [
    Buffer.from('{"id":"private-test",' + saved.toString().slice(1)),
    Buffer.from("private-test"),
    Buffer.alloc(65537),
    Buffer.from([0xff]),
  ]) {
    input.blobs.set(path, bad);
    expect(() => planInventory({ ...input, heads: input.streams, objects: input.blobs })).toThrow(
      /^(Unexpected manifest encoding or schema|Malformed archive JSON|Manifest exceeds planning limit)$/,
    );
  }
});

test("approved S3 translation only, including identical content on replay", async () => {
  const input = await fixture("A");
  const entry = input.streams[0]!.manifests[0]!;
  const v = entry.version;
  const stream = input.streams[0]!;
  const pdf = Buffer.from("%PDF-1.7\nsynthetic\n%%EOF");
  input.blobs.delete(v.objectPath);
  const hash = createHash("sha256").update(pdf).digest("hex");
  const key = "/co-comal-tx/" + "a".repeat(32) + ".pdf";
  stream.kind = "agenda";
  v.kind = "agenda";
  v.sourceUrl = v.sourceUrl.replace("Minutes", "Agenda");
  v.redirectUrl = "https://granicus_production_attachments.s3.amazonaws.com" + key;
  v.resolvedUrl = "https://s3.amazonaws.com/granicus_production_attachments" + key;
  v.contentType = "application/pdf";
  v.sha256 = hash;
  v.byteSize = pdf.length;
  v.objectPath = "sha256/" + hash;
  input.blobs.set(v.objectPath, pdf);
  entry.path =
    "versions/" +
    createHash("sha256")
      .update(v.meeting + "/agenda")
      .digest("hex") +
    "/first.json";
  input.rows = projected(input);
  expect(planArchive(input).replayed).toBe(1);
  v.redirectUrl = "https://example.invalid" + key;
  expect(() => planArchive(input)).toThrow(/redirect/);
});

test("readback needs every pinned row and rejects stale or conflicting results", async () => {
  const input = await fixture();
  const inventory = { ...input, heads: input.streams, objects: input.blobs };
  const rows = projected(input);
  for (const subset of [[], rows.slice(0, 1)]) {
    expect(() => verifyInventoryReadback({ ...inventory, rows: subset })).toThrow(/Incomplete/);
  }
  const reordered = [...rows].reverse();
  const receipt = verifyInventoryReadback({ ...inventory, rows: reordered });
  expect(receipt.verifiedVersions).toBe(2);
  expect(receipt.heads).toEqual([
    { meeting: input.meetings[0]!.external_id, kind: "minutes", id: rows[1]!.id },
  ]);
  expect(receipt.review).toEqual([input.meetings[0]!.external_id + "/minutes"]);
  expect(() =>
    verifyInventoryReadback({ ...inventory, rows: [...rows, { ...rows[1]!, id: randomUUID() }] }),
  ).toThrow(/Unmatched/);
  expect(() =>
    verifyInventoryReadback({
      ...inventory,
      rows: rows.map((r) => ({ ...r, byte_size: r.byte_size + 1 })),
    }),
  ).toThrow(/Conflicting/);
});

test("readback rejects failed attempts masquerading as versions", async () => {
  const input = await fixture("A");
  const inventory = {
    ...input,
    heads: input.streams,
    objects: input.blobs,
    rows: projected(input),
  };
  const entry = input.streams[0]!.manifests[0]!;
  input.blobs.set(
    entry.path,
    Buffer.from(JSON.stringify({ ...entry.version, status: "storage_failed" })),
  );
  expect(() => verifyInventoryReadback(inventory)).toThrow(/schema/);
});
