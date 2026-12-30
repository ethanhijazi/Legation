import { DatabaseSync } from "node:sqlite";
import type { DiscoveryWindow } from "../domain/records.ts";
import type { Pages } from "./transport.mts";
import { comal, hints } from "./comal.mts";
export function openIndex(path: string) {
  const db = new DatabaseSync(path);
  db.exec(
    "CREATE TABLE IF NOT EXISTS meetings(id TEXT PRIMARY KEY,metadata TEXT NOT NULL,updated_at TEXT NOT NULL);CREATE TABLE IF NOT EXISTS pages(page TEXT PRIMARY KEY,snapshot TEXT NOT NULL)",
  );
  return db;
}
export function cachedPages(db: DatabaseSync): Pages {
  return Object.fromEntries(
    db
      .prepare("SELECT * FROM pages")
      .all()
      .map((r) => [r.page, JSON.parse(String(r.snapshot))]),
  );
}
export function ingest(db: DatabaseSync, pages: Pages, w: DiscoveryWindow) {
  if (!pages.index || Boolean(pages.agendas) !== Boolean(pages.minutes))
    throw Error("Incomplete input");
  const meetings = comal.discover(pages.index.body, w);
  const ids = new Set(
    pages.agendas && pages.minutes
      ? [...hints(pages.agendas.body, "agenda"), ...hints(pages.minutes.body, "minutes")]
      : [],
  );
  const save = db.prepare(
    "INSERT INTO meetings VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET metadata=excluded.metadata,updated_at=excluded.updated_at WHERE meetings.metadata<>excluded.metadata",
  );
  const snapshot = db.prepare("INSERT OR REPLACE INTO pages VALUES(?,?)");
  let changed = 0;
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const r of meetings)
      changed += Number(
        save.run(r.externalId, JSON.stringify(r), new Date().toISOString()).changes,
      );
    for (const [key, v] of Object.entries(pages)) snapshot.run(key, JSON.stringify(v));
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return {
    source: comal.sourceId,
    window: w,
    changed,
    feedMatches: meetings.filter((m) => ids.has(m.externalId)).length,
    meetings,
  };
}
