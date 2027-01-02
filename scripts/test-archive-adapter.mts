// Invoked only from sandbox/check-postgres.sh --adapter. No host, DSN, file or record inputs.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { setTimeout as pause } from "node:timers/promises";
import { fixture } from "../src/documents/reconcile.fixture.mts";
import { apply, prepare, json, type Session } from "../sandbox/archive/transaction.mts";

const [container, label] = process.argv.slice(2);
assert(
  container && /^[a-f0-9]{64}$/.test(container) && label && /^[a-f0-9-]{36}$/.test(label),
  "Run the disposable test wrapper",
);
const docker = ["--host", "unix:///run/docker.sock"];
const format =
  '{{index .Config.Labels "legation.fixture"}} {{.HostConfig.NetworkMode}} {{.HostConfig.AutoRemove}} {{index .HostConfig.Tmpfs "/var/lib/postgresql/data"}}';
assert.equal(
  execFileSync("docker", [...docker, "inspect", "--format", format, container], {
    encoding: "utf8",
  }).trim(),
  label + " none true rw,size=256m",
);

function connect() {
  const child = spawn(
    "docker",
    [
      ...docker,
      "exec",
      "-i",
      container!,
      "psql",
      "-X",
      "-qAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      "postgres",
    ],
    { stdio: ["pipe", "pipe", "inherit"] },
  );
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let closed = false;
  child.stdin.on("error", () => {
    closed = true;
  });
  return {
    async command(statement: string) {
      assert(!closed, "Connection closed");
      child.stdin.write(statement + "\n\\echo END_RESULT\n");
      const output = [];
      for (;;) {
        const line = await lines.next();
        if (line.done) {
          closed = true;
          throw Error("SQL transaction disconnected");
        }
        if (line.value === "END_RESULT") return output.join("\n");
        output.push(line.value);
      }
    },
    close() {
      child.stdin.end();
    },
  };
}

const one = await fixture("AABAA"),
  two = await fixture("AAC", 900002);
const meetings = [...one.meetings, ...two.meetings];
const streams = [one.streams[0]!, two.streams[0]!];
const full = () => ({
  meetings,
  heads: streams.map(({ meeting, kind, expectedHead }) => ({ meeting, kind, expectedHead })),
  objects: new Map([...one.blobs, ...two.blobs]),
});
function roots() {
  const objects = new Map<string, Buffer>();
  const heads = streams.map(({ meeting, kind, manifests }) => {
    const { path, version } = manifests.at(-1)!;
    objects.set(path, full().objects.get(path)!);
    objects.set(version.objectPath, full().objects.get(version.objectPath)!);
    return { meeting, kind, expectedHead: version.id };
  });
  return { meetings, objects, heads };
}
const a = connect(),
  b = connect();
try {
  for (const db of [a, b]) {
    assert.equal(
      await db.command(`set session authorization service_role;
 select current_user='service_role' and current_setting('listen_addresses')=''
 and to_regclass('legation.proof_one_root') is not null
 and not has_table_privilege(current_user,'legation.document_versions','UPDATE,DELETE,TRUNCATE');`),
      "t",
    );
  }
  await a.command(`insert into legation.meetings (id,source_id,external_id,meeting_date)
 select id,source_id,external_id,'2000-01-01' from jsonb_populate_recordset(null::legation.meetings,${json(meetings)});`);
  const base = await prepare(a, roots);
  assert.equal(base.complete[0]!.sha256, base.complete[1]!.sha256);
  assert.notEqual(base.complete[0]!.id, base.complete[1]!.id);
  assert.equal((await apply(a, roots, base)).added, 2);
  const first = base.complete[0]!.id;
  await a.command(`insert into legation.evidence_spans(document_version_id,parser_version,page_number,excerpt)
 select id,'adapter-fixture',1,'Synthetic A' from legation.document_versions
 where id=(${json(first)} #>> '{}')::uuid;`);
  const batch = await prepare(a, full);
  assert.equal(batch.prefix.replayed, 2);
  assert.equal(batch.prefix.pending.length, 3);
  assert.equal(batch.complete[2]!.sha256, batch.complete[0]!.sha256);
  // Both archived heads and the exact set of immutable objects must still match.
  await assert.rejects(apply(a, roots, batch), /Stale/);
  const changed = full();
  changed.objects.delete(streams[0]!.manifests[0]!.path);
  await assert.rejects(
    apply(a, () => changed, batch),
    /head/i,
  );
  const conflict = full();
  const root = streams[0]!.manifests.at(-1)!;
  conflict.objects.set(
    root.path,
    Buffer.from(JSON.stringify({ ...root.version, retrievedAt: "2000-02-01T00:00:00.000Z" })),
  );
  await assert.rejects(
    apply(a, () => conflict, batch),
    /Conflicting stored version/,
  );
  assert.deepEqual(await prepare(b, full), batch);
  console.log(
    "Equal content across meetings, changed inventory, missing suffix and conflicting UUID passed",
  );

  // Fail after successful inserts and immediately before commit. Read from a different connection.
  for (const failAt of [1, 3]) {
    let inserted = 0;
    const failing: Session = {
      async command(q) {
        const result = await a.command(q);
        if (q.startsWith("insert into legation.document_versions") && ++inserted === failAt)
          throw Error("injected failure");
        return result;
      },
    };
    await assert.rejects(apply(failing, full, batch), /injected/);
    assert.equal(inserted, failAt);
    assert.deepEqual(await prepare(b, full), batch);
  }
  // A complete-looking readback with a different generated path must also fail.
  let staged = false;
  const corrupt: Session = {
    async command(q) {
      const result = await a.command(q);
      if (q.startsWith("insert into legation.document_versions")) staged = true;
      if (staged && q.startsWith("select coalesce(json_agg(d")) {
        const rows = JSON.parse(result);
        rows[0].object_path = "sha256/" + "f".repeat(64);
        return JSON.stringify(rows);
      }
      return result;
    },
  };
  await assert.rejects(apply(corrupt, full, batch), /Conflicting stored version/);
  assert.deepEqual(await prepare(b, full), batch);
  let reads = 0;
  await assert.rejects(
    apply(a, () => (++reads === 1 ? full() : roots()), batch),
    /Unmatched|Inventory/,
  );
  assert.equal(reads, 2);
  assert.deepEqual(await prepare(b, full), batch);
  console.log("Partial insert, full staging and failed readback rolled back");

  // Writer B reviews the same batch in reverse meeting order, then actually waits
  // on A's transaction. Do not release A until PostgreSQL reports a blocked lock.
  const reversed = () => ({ ...full(), heads: full().heads.reverse() });
  const rival = await prepare(b, reversed);
  const pid = Number(await b.command("select pg_backend_pid();"));
  assert(Number.isSafeInteger(pid));
  let loser: Promise<void> | undefined;
  const racing: Session = {
    async command(q) {
      const result = await a.command(q);
      if (!loser && q.startsWith("insert into legation.document_versions")) {
        loser = assert.rejects(apply(b, reversed, rival), /Stale/);
        for (let i = 0; i < 100; i++) {
          const waiting = await a.command(
            `select exists(select from pg_locks where pid=${pid} and locktype='advisory' and not granted);`,
          );
          if (waiting === "t") return result;
          await pause(15);
        }
        throw Error("No competing lock observed");
      }
      return result;
    },
  };
  const receipt = await apply(racing, full, batch);
  assert(loser);
  await loser;
  assert.deepEqual([receipt.added, receipt.verified, receipt.review.length], [3, 5, 2]);
  const replay = await prepare(b, full);
  assert.deepEqual([replay.prefix.replayed, replay.prefix.pending.length], [5, 0]);
  assert.equal((await apply(b, full, replay)).added, 0);
  assert.equal(
    await b.command(
      "select document_version_id from legation.evidence_spans where parser_version='adapter-fixture';",
    ),
    first,
  );
  console.log(
    "Ordered lock contention, stale loser, 5 exact revisions, replay and stable citation passed",
  );
} finally {
  a.close();
  b.close();
}
