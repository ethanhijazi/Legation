import { createHash } from "node:crypto";
import { z } from "zod";
import { attachmentBase, attachmentHost } from "../discovery/transport.mts";
import { manifest, type DocumentVersion } from "./archive.mts";
import { redirect, validateContent, validateSource } from "./download.mts";

// Internal projections from 20261230000100_records.sql.
export interface DocumentVersionRow {
  id: string;
  meeting_id: string;
  external_id: string;
  kind: DocumentVersion["kind"] | "attachment";
  source_url: string;
  resolved_url: string | null;
  content_type: DocumentVersion["contentType"];
  sha256: string;
  object_path: string;
  byte_size: number;
  retrieved_at: string;
  supersedes_id: string | null;
}
type Insert = Omit<DocumentVersionRow, "object_path">;
export interface ArchiveSnapshot {
  meetings: readonly { id: string; source_id: string; external_id: string }[];
  /** Full selected streams plus any UUID collisions elsewhere. */
  rows: readonly DocumentVersionRow[];
  streams: readonly {
    meeting: string;
    kind: DocumentVersion["kind"];
    expectedHead: string;
    manifests: readonly { path: string; version: DocumentVersion }[];
  }[];
  blobs: ReadonlyMap<string, Buffer>;
}

const hash = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error(reason);
}

function verify(v: DocumentVersion, blobs: ArchiveSnapshot["blobs"]) {
  const source = { meeting: v.meeting, kind: v.kind, url: v.sourceUrl };
  validateSource(source);
  let resolved = v.sourceUrl;
  if (v.redirectUrl !== undefined) {
    const target = redirect(source, v.redirectUrl);
    check(target.href === v.redirectUrl && v.contentType === "application/pdf", "Invalid redirect");
    resolved = target.hostname === attachmentHost ? attachmentBase + target.pathname : target.href;
  }
  check(resolved === v.resolvedUrl, "Unexpected resolution");
  check(v.objectPath === "sha256/" + v.sha256, "Invalid blob path");
  const bytes = blobs.get(v.objectPath);
  check(
    bytes && bytes.length === v.byteSize && hash(bytes) === v.sha256,
    "Missing or damaged blob",
  );
  validateContent(v.kind, bytes, v.contentType);
}

// Writer timestamps have millisecond precision. Reject differing SQL microseconds.
function instant(value: string) {
  check(
    z.iso.datetime({ offset: true }).safeParse(value).success && !/\.\d{3}\d*[1-9]/.test(value),
    "Invalid timestamp",
  );
  return Date.parse(value);
}

/** Entire batch fails on any conflict. No I/O, credentials or execution capability. */
export function planArchive(snapshot: ArchiveSnapshot) {
  return plan(snapshot, false);
}
function plan(snapshot: ArchiveSnapshot, syntheticOccurrences: boolean) {
  check(snapshot.streams.length, "Empty selection");
  const pending: Insert[] = [];
  const existing = new Map(snapshot.rows.map((row) => [row.id, row]));
  check(existing.size === snapshot.rows.length, "Duplicate database UUID");
  const ids = new Set<string>();
  const streams = new Set<string>();
  const meetings = new Map<string, string>();
  const review: string[] = [];
  let replayed = 0;
  for (const stream of snapshot.streams) {
    const matches = snapshot.meetings.filter(
      (m) => m.source_id === "granicus-view-1" && m.external_id === stream.meeting,
    );
    const meeting = matches[0];
    check(
      matches.length === 1 &&
        meeting &&
        z.guid().safeParse(meeting.id).success &&
        meeting.id === meeting.id.toLowerCase(),
      "Ambiguous or missing meeting",
    );
    check(
      !meetings.has(meeting.id) || meetings.get(meeting.id) === stream.meeting,
      "Meeting UUID conflict",
    );
    meetings.set(meeting.id, stream.meeting);
    const external = stream.meeting + "/" + stream.kind;
    check(!streams.has(external), "Duplicate stream");
    streams.add(external);
    const prefix = "versions/" + hash(external) + "/";
    const entries = new Map(stream.manifests.map((m) => [m.path, m.version]));
    check(
      entries.size && entries.size === stream.manifests.length,
      "Missing or duplicate manifest",
    );
    const hashes = new Set<string>();
    let previous: string | null = null;
    let priorHash: string | undefined;
    let adding = false;
    while (entries.size) {
      const path: string = prefix + (previous ?? "first") + ".json";
      const raw = entries.get(path);
      check(raw, "Broken manifest chain");
      entries.delete(path);
      const parsed = manifest.strict().safeParse(raw);
      check(parsed.success, "Malformed manifest");
      const v = parsed.data;
      check(
        v.meeting === stream.meeting && v.kind === stream.kind && v.supersedesId === previous,
        "Wrong stream or predecessor",
      );
      check(v.id === v.id.toLowerCase() && !ids.has(v.id), "Duplicate or noncanonical UUID");
      ids.add(v.id);
      verify(v, snapshot.blobs);
      if (syntheticOccurrences) check(priorHash !== v.sha256, "Adjacent duplicate occurrence");
      else check(!hashes.has(v.sha256), "Recurring content blocked by current schema");
      priorHash = v.sha256;
      hashes.add(v.sha256);
      const row: Insert = {
        id: v.id,
        meeting_id: meeting.id,
        external_id: external,
        kind: v.kind,
        source_url: v.sourceUrl,
        resolved_url: v.resolvedUrl,
        content_type: v.contentType,
        sha256: v.sha256,
        byte_size: v.byteSize,
        retrieved_at: v.retrievedAt,
        supersedes_id: previous,
      };
      const saved = existing.get(v.id);
      const time = instant(row.retrieved_at);
      if (saved) {
        check(!adding, "Database history has a gap");
        check(
          saved.object_path === v.objectPath &&
            instant(saved.retrieved_at) === time &&
            (Object.keys(row) as (keyof Insert)[]).every(
              (k) => k === "retrieved_at" || saved[k] === row[k],
            ),
          "Conflicting stored version",
        );
        replayed++;
      } else {
        adding = true;
        pending.push(row);
      }
      previous = v.id;
    }
    check(previous === stream.expectedHead, "Unexpected archive head");
    if (hashes.size > 1) review.push(external);
  }
  check(
    snapshot.rows.every((row) => ids.has(row.id)),
    "Unmatched database history",
  );
  return { pending, replayed, review };
}

/** Accept only the compact UTF-8 JSON written by archive(). Reject duplicate
 * keys, invalid encodings and unknown fields without exposing the source text. */
function decodeManifest(bytes: Buffer) {
  check(bytes.length <= 64 * 1024, "Manifest exceeds planning limit");
  let raw: unknown;
  try {
    raw = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw Error("Malformed archive JSON");
  }
  const result = manifest.strict().safeParse(raw);
  check(
    result.success && Buffer.from(JSON.stringify(raw)).equals(bytes),
    "Unexpected manifest encoding or schema",
  );
  return result.data;
}

export interface ArchiveInventory {
  meetings: ArchiveSnapshot["meetings"];
  rows: ArchiveSnapshot["rows"];
  heads: readonly Omit<ArchiveSnapshot["streams"][number], "manifests">[];
  /** Exactly the selected stream objects, scoped before crossing this boundary. */
  objects: ReadonlyMap<string, Buffer>;
}

export function planInventory(input: ArchiveInventory) {
  return inventoryPlan(input, false);
}

// Test-only entry for the disposable PostgreSQL occurrence proposal. No runtime
// flag, environment setting or input field changes the current schema behavior.
export function planSyntheticOccurrences(input: ArchiveInventory) {
  check(
    input.heads.length <= 2 &&
      input.objects.size <= 64 &&
      input.rows.length <= 32 &&
      input.heads.every(
        (h) =>
          h.kind === "minutes" &&
          ["granicus:view=1:clip=900001", "granicus:view=1:clip=900002"].includes(h.meeting),
      ),
    "Outside occurrence fixture",
  );
  return inventoryPlan(input, true);
}
function inventoryPlan(input: ArchiveInventory, syntheticOccurrences: boolean) {
  const streams = input.heads.map(({ meeting, kind, expectedHead }) => ({
    meeting,
    kind,
    expectedHead,
    manifests: [] as { path: string; version: DocumentVersion }[],
  }));
  const byPrefix = new Map(streams.map((s) => [hash(s.meeting + "/" + s.kind), s]));
  const blobs = new Map<string, Buffer>();
  const referenced = new Set<string>();
  for (const [path, bytes] of input.objects) {
    if (/^sha256\/[0-9a-f]{64}$/.test(path)) {
      blobs.set(path, bytes);
      continue;
    }
    const key = path.split("/")[1];
    const stream = key && byPrefix.get(key);
    check(stream && path.startsWith("versions/"), "Unselected object");
    const version = decodeManifest(bytes);
    referenced.add(version.objectPath);
    stream.manifests.push({ path, version });
  }
  check(
    [...blobs.keys()].every((path) => referenced.has(path)),
    "Unreferenced blob",
  );
  return plan({ meetings: input.meetings, rows: input.rows, streams, blobs }, syntheticOccurrences);
}

/** Compare a complete readback to the same independently pinned inventory.
 * Replanning alone permits a valid prefix. A receipt requires every row.
 * This checks content only and cannot attest a transaction committed. */
export function verifyInventoryReadback(input: ArchiveInventory) {
  const result = planInventory(input);
  check(result.pending.length === 0, "Incomplete database readback");
  return {
    verifiedVersions: result.replayed,
    review: result.review,
    heads: input.heads.map(({ meeting, kind, expectedHead }) => ({
      meeting,
      kind,
      id: expectedHead,
    })),
  };
}
