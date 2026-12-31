import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { download, Removed, validateSource, type Source } from "./download.mts";
import type { Objects } from "./storage.mts";
const digest = (body: Buffer | string) => createHash("sha256").update(body).digest("hex");
export const manifest = z.object({
  id: z.uuid(),
  meeting: z.string(),
  kind: z.enum(["agenda", "minutes"]),
  sourceUrl: z.url(),
  resolvedUrl: z.url(),
  redirectUrl: z.url().optional(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  byteSize: z.number().int().positive(),
  contentType: z.enum(["text/html", "application/pdf"]),
  retrievedAt: z.iso.datetime(),
  supersedesId: z.uuid().nullable(),
  objectPath: z.string(),
});
async function putVerified(storage: Objects, path: string, body: Buffer, type: string) {
  await storage.create(path, body, type);
  if (!(await storage.read(path))?.equals(body)) throw Error("Storage verification failed");
}
export async function archive(db: DatabaseSync, storage: Objects, source: Source, get = download) {
  validateSource(source);
  db.exec(`CREATE TABLE IF NOT EXISTS document_attempts (
 id INTEGER PRIMARY KEY, meeting TEXT NOT NULL,kind TEXT NOT NULL,source_url TEXT NOT NULL,
 started_at TEXT NOT NULL, status TEXT NOT NULL,version TEXT,detail TEXT)`);
  const attempt = db
    .prepare(
      "INSERT INTO document_attempts(meeting,kind,source_url,started_at,status) VALUES(?,?,?,?,'started')",
    )
    .run(source.meeting, source.kind, source.url, new Date().toISOString()).lastInsertRowid;
  const finish = db.prepare("UPDATE document_attempts SET status=?,version=?,detail=? WHERE id=?");
  let stage = "unreachable";
  try {
    const file = await get(source);
    stage = "storage_failed";
    const sha256 = digest(file.body);
    const objectPath = "sha256/" + sha256;
    // Successor paths make each predecessor immutable, even across workspaces.
    const { previous, path } = await history(storage, source.meeting, source.kind);
    const stored = await storage.read(objectPath);
    if (stored && !stored.equals(file.body)) throw Error("Stored bytes disagree with hash");
    if (!stored) await putVerified(storage, objectPath, file.body, file.mime);
    if (previous?.sha256 === sha256) {
      finish.run("unchanged", previous.id, null, attempt);
      return { status: "unchanged", version: previous };
    }
    const version = manifest.parse({
      id: randomUUID(),
      meeting: source.meeting,
      kind: source.kind,
      sourceUrl: source.url,
      resolvedUrl: file.resolvedUrl,
      redirectUrl: file.redirectUrl,
      sha256,
      byteSize: file.body.length,
      contentType: file.mime,
      retrievedAt: file.retrievedAt,
      supersedesId: previous?.id ?? null,
      objectPath,
    });
    await putVerified(storage, path, Buffer.from(JSON.stringify(version)), "application/json");
    finish.run("saved", version.id, null, attempt);
    return { status: "saved", version };
  } catch (error) {
    finish.run(
      error instanceof Removed ? "removed" : stage,
      null,
      error instanceof Error ? error.message : "Unknown failure",
      attempt,
    );
    throw error;
  }
}

export type DocumentVersion = z.infer<typeof manifest>;

async function history(
  storage: Pick<Objects, "read">,
  meeting: string,
  kind: Source["kind"],
  versionId?: string,
) {
  const prefix = "versions/" + digest(meeting + "/" + kind) + "/";
  let previous: z.infer<typeof manifest> | null = null;
  const seen = new Set<string>();
  let path = prefix + "first.json";
  for (;;) {
    const bytes = await storage.read(path);
    if (!bytes) break;
    const version = manifest.parse(JSON.parse(bytes.toString("utf8")));
    if (
      version.meeting !== meeting ||
      version.kind !== kind ||
      version.supersedesId !== (previous?.id ?? null) ||
      seen.has(version.id) ||
      version.objectPath !== "sha256/" + version.sha256
    )
      throw Error("Invalid document lineage");
    previous = version;
    if (version.id === versionId) break;
    seen.add(version.id);
    path = prefix + version.id + ".json";
  }

  return { previous, path };
}

export async function readOriginal(
  storage: Pick<Objects, "read">,
  meeting: string,
  kind: Source["kind"],
  versionId?: string,
) {
  if (!/^granicus:view=1:(clip|event)=[1-9]\d*$/.test(meeting)) throw Error("Invalid meeting ID");
  if (versionId !== undefined) z.uuid().parse(versionId);
  const { previous: version } = await history(storage, meeting, kind, versionId);
  if (!version || (versionId && version.id !== versionId))
    throw Error("Document version not archived");
  validateSource({ meeting, kind, url: version.sourceUrl });
  const bytes = await storage.read(version.objectPath);
  if (!bytes || bytes.length !== version.byteSize || digest(bytes) !== version.sha256)
    throw Error("Missing or mismatched original");
  return { version, bytes };
}
