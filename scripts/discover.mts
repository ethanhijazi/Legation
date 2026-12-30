import { mkdirSync, readFileSync, statSync } from "node:fs";
import { validateWindow } from "../src/discovery/comal.mts";
import { collect, maxBytes } from "../src/discovery/transport.mts";
import { openIndex, ingest, cachedPages } from "../src/discovery/store.mts";
function local(path: string) {
  const info = statSync(path);
  if (!info.isFile() || info.size > maxBytes) throw Error("Expected local file up to 4 MiB");
  return { body: readFileSync(path, "utf8") };
}
async function run() {
  const [mode, from, through, index, agendas, minutes, ...extra] = process.argv.slice(2);
  const live = mode === "archive" || mode === "incremental";
  if (
    !from ||
    !through ||
    extra.length ||
    (live
      ? index !== undefined
      : mode !== "offline" || !index || Boolean(agendas) !== Boolean(minutes))
  )
    throw Error(
      "discover offline FROM THROUGH INDEX [AGENDAS MINUTES] or discover archive|incremental FROM THROUGH",
    );
  const asOf = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Chicago" }).format(new Date());
  const window = { from, through, asOf };
  validateWindow(window);
  if (live && process.env.LEGATION_DISCOVERY_APPROVED !== "true")
    throw Error("Live discovery disabled pending county access clearance");
  const authorized =
    mode === "archive" &&
    from === through &&
    process.env.LEGATION_COMAL_ARCHIVE_PERMISSION === "true";
  mkdirSync(".discovery", { recursive: true, mode: 0o700 });
  const db = openIndex(live ? ".discovery/live.sqlite" : ".discovery/offline.sqlite");
  try {
    const pages = live
      ? await collect(mode, cachedPages(db), authorized)
      : {
          index: local(index!),
          ...(agendas && minutes ? { agendas: local(agendas), minutes: local(minutes) } : {}),
        };
    console.log(JSON.stringify(ingest(db, pages, window), null, 2));
  } finally {
    db.close();
  }
}
run().catch((error) => {
  console.error("Discovery failed", error.message);
  process.exitCode = 1;
});
