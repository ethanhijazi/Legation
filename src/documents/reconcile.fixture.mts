import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { archive, type DocumentVersion } from "./archive.mts";
import type { Objects } from "./storage.mts";
import type { DocumentVersionRow } from "./reconcile.mts";

export async function fixture(sequence = "AAB", clip = 900001) {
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
