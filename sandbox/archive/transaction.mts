// Only for the isolated occurrence-index experiment. Never imported by application code.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  planSyntheticOccurrences as plan,
  type ArchiveInventory,
  type DocumentVersionRow,
} from "../../src/documents/reconcile.mts";

type Read = () => Omit<ArchiveInventory, "rows">;
type Row = Omit<DocumentVersionRow, "object_path">;
export interface Session {
  command(sql: string): Promise<string>;
}

// Fixed test fixtures only. No psql interpolation of raw values, paths or commands.
export function json(value: unknown) {
  const bytes = Buffer.from(JSON.stringify(value));
  assert(bytes.length <= 65536);
  return "convert_from(decode('" + bytes.toString("hex") + "','hex'),'UTF8')::jsonb";
}

function inspect(source: Read) {
  const input = source();
  assert.equal(input.heads.length, 2);
  assert.equal(input.meetings.length, 2);
  assert(input.objects.size <= 64);
  const digest = createHash("sha256");
  for (const path of [...input.objects.keys()].sort()) {
    const bytes = input.objects.get(path)!;
    assert(bytes.length <= 65536);
    digest.update(JSON.stringify([path, bytes.length])).update(bytes);
  }
  // Ignore listing order, preserve all raw bytes and approved head pins.
  const complete = plan({ ...input, rows: [] }).pending;
  assert(complete.length <= 32);
  const streams = input.heads.map((h) => h.meeting + "/" + h.kind).sort();
  const inventory = digest.digest("hex");
  return { input, complete, streams, inventory };
}

async function read(db: Session, expected: ReturnType<typeof inspect>) {
  const { input, complete } = expected;
  const meetings = JSON.parse(
    await db.command(`select json_agg(m order by external_id) from (
 select id,source_id,external_id from legation.meetings where source_id='granicus-view-1'
 and external_id in (select jsonb_array_elements_text(${json(input.meetings.map((m) => m.external_id))}))) m;`),
  );
  assert.deepEqual(
    meetings,
    [...input.meetings].sort((a, b) => a.external_id.localeCompare(b.external_id)),
    "Meeting identity changed",
  );
  // Read the entire selected meeting/kind, including unexpected aliases, and all UUID collisions.
  const rows: DocumentVersionRow[] = JSON.parse(
    await db.command(`select coalesce(json_agg(d order by id),'[]') from (
 select * from legation.document_versions where
 (kind='minutes' and meeting_id in (select jsonb_array_elements_text(${json(input.meetings.map((m) => m.id))})::uuid))
 or id in (select jsonb_array_elements_text(${json(complete.map((r) => r.id))})::uuid)
 limit 33) d;`),
  );
  return plan({ ...input, meetings, rows });
}

export async function prepare(db: Session, source: Read) {
  const snapshot = inspect(source);
  const prefix = await read(db, snapshot);
  return {
    inventory: snapshot.inventory,
    streams: snapshot.streams,
    complete: snapshot.complete,
    prefix,
  };
}

async function append(db: Session, row: Row) {
  const fields =
    "id,meeting_id,external_id,kind,source_url,resolved_url,content_type,sha256,byte_size,retrieved_at,supersedes_id";
  const id = await db.command(`insert into legation.document_versions (${fields})
 select ${fields} from jsonb_populate_record(null::legation.document_versions,${json(row)}) returning id;`);
  assert.equal(id, row.id, "Insert identity mismatch");
}

export async function apply(
  db: Session,
  source: Read,
  reviewed: Awaited<ReturnType<typeof prepare>>,
) {
  await db.command(
    "begin isolation level read committed; set local lock_timeout='8s'; set local idle_in_transaction_session_timeout='15s';",
  );
  try {
    // Acquire the numeric keys in total order even if input stream order differs.
    await db.command(`do $$ declare k bigint; begin
 for k in select distinct hashtextextended(value,9020) from jsonb_array_elements_text(${json(reviewed.streams)}) order by 1
 loop perform pg_advisory_xact_lock(k); end loop; end $$;`);
    // READ COMMITTED gives this new statement a snapshot after any lock wait.
    const current = await prepare(db, source);
    assert.deepEqual(current, reviewed, "Stale plan or inventory");
    for (const row of current.prefix.pending) await append(db, row);
    const checked = await prepare(db, source);
    assert.equal(checked.inventory, current.inventory, "Inventory changed while staging");
    assert.deepEqual(checked.complete, current.complete, "Unexpected head or version");
    assert.equal(checked.prefix.pending.length, 0, "Incomplete readback");
    assert.equal(checked.prefix.replayed, current.complete.length, "Readback count mismatch");
    await db.command("commit;");
    return {
      added: current.prefix.pending.length,
      verified: checked.prefix.replayed,
      review: checked.prefix.review,
    };
  } catch (error) {
    // A psql error closes the test connection with ON_ERROR_STOP, rolling back on disconnect.
    await db.command("rollback;").catch(() => {});
    throw error;
  }
}
