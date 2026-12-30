import { openIndex } from "../src/discovery/store.mts";
import { archive } from "../src/documents/archive.mts";
import { privateStorage } from "../src/documents/storage.mts";
async function run() {
  const [id, kind, ...extra] = process.argv.slice(2);
  if (
    !id ||
    !/^granicus:view=1:(clip|event)=[1-9]\d*$/.test(id) ||
    !(kind === "agenda" || kind === "minutes") ||
    extra.length
  )
    throw Error("Expected discovered meeting ID and agenda or minutes");
  if (process.env.LEGATION_COMAL_DOCUMENT_PERMISSION !== "true")
    throw Error("Explicit document access permission required");
  const db = openIndex(".discovery/live.sqlite");
  try {
    const row = db.prepare("SELECT metadata FROM meetings WHERE id=?").get(id);
    if (!row) throw Error("Run live discovery first");
    const url = JSON.parse(String(row.metadata))[kind];
    if (!url) throw Error("No discovered link for this document");
    const storage = await privateStorage();
    console.log(JSON.stringify(await archive(db, storage, { meeting: id, kind, url }), null, 2));
  } finally {
    db.close();
  }
}
run().catch((error) => {
  console.error("Document import failed", error.message);
  process.exitCode = 1;
});
