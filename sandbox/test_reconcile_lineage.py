"""Experimental indexes in an empty SQLite mirror only. No migration."""
import json
import sqlite3
import unittest

from reconcile import A, FIRST, SECOND, Hold, Mirror, digest, fixture, manifest_path, uid


class Occurrences(unittest.TestCase):
    def setUp(self):
        self.mirror = Mirror(occurrences=True)
        self.db = self.mirror.db
        self.addCleanup(self.db.close)
        self.objects = {}
        self.db.executescript("""
            create table citations (label text primary key,
                version text not null references document_versions(id));
            create table observations (attempt integer primary key,
                version text not null references document_versions(id));
        """)

    def head(self):
        leaves = self.db.execute("""select v.id, v.sha256 from document_versions v
            where not exists (select 1 from document_versions n where n.supersedes_id=v.id)""").fetchall()
        self.assertLessEqual(len(leaves),1)
        return leaves[0] if leaves else (None,None)

    def sync(self):
        return self.mirror.reconcile(self.objects, [(A,"agenda")], apply=True)

    def observe(self, attempt, body):
        # Model archive.mts: only a change from the immediate head creates a manifest.
        parent, previous = self.head()
        if digest(body) != previous:
            fixture(self.objects,A,"agenda",attempt,body,parent)
        count = self.sync()["additions"]
        version = self.head()[0]
        self.db.execute("insert into observations values (?,?)",(attempt,version))
        return count

    def test_return_to_a_preserves_citations_and_attempts(self):
        self.assertEqual(self.observe(1,FIRST),1)
        self.db.execute("insert into citations values ('initial',?)",(uid(1),))
        for attempt, body, added in [(2,FIRST,0),(3,SECOND,1),(4,FIRST,1),(5,FIRST,0)]:
            self.assertEqual(self.observe(attempt,body),added)
        self.db.execute("insert into citations values ('returned',?)",(uid(4),))
        self.assertEqual(self.sync()["unchanged"],3)
        self.assertEqual(self.head(), (uid(4),digest(FIRST)))
        self.assertEqual(self.db.execute("select version from observations order by attempt").fetchall(),
                         [(uid(i),) for i in (1,1,3,4,4)])
        self.assertEqual(self.db.execute("""select c.label, v.id, v.supersedes_id, v.object_path
            from citations c join document_versions v on v.id=c.version order by c.label""").fetchall(),
            [("initial",uid(1),None,"sha256/"+digest(FIRST)),
             ("returned",uid(4),uid(3),"sha256/"+digest(FIRST))])
        self.assertEqual(self.db.execute("select count(distinct object_path) from document_versions").fetchone(),(2,))

    def test_failed_return_and_competing_child_keep_head(self):
        self.observe(1,FIRST)
        self.observe(2,SECOND)
        fixture(self.objects,A,"agenda",3,FIRST,uid(2))
        self.db.execute("""create trigger fail_after_insert after insert on document_versions
                         begin select raise(abort,'planned fault'); end""")
        with self.assertRaisesRegex(Hold,"constraint-failure"):
            self.sync()
        self.assertEqual(self.head(), (uid(2),digest(SECOND)))
        self.db.execute("drop trigger fail_after_insert")
        self.assertEqual(self.sync()["additions"],1)
        fixture(self.objects,A,"agenda",4,FIRST,uid(2))
        with self.assertRaisesRegex(Hold,"database-divergence"):
            self.sync()
        self.assertEqual(self.head(), (uid(3),digest(FIRST)))

    def test_reject_duplicate_root_fork_and_unchanged_manifest(self):
        self.observe(1,FIRST)
        fixture(self.objects,A,"agenda",2,FIRST,uid(1))
        with self.assertRaisesRegex(Hold,"redundant-successor"):
            self.sync()
        fixture(self.objects,A,"agenda",2,SECOND,uid(1))
        self.sync()
        for parent in (None,uid(1)):
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute("""insert into document_versions
                    (id, meeting_id, external_id, kind, source_url, resolved_url, content_type,
                     sha256, byte_size, retrieved_at, supersedes_id)
                    select ?, meeting_id, external_id, kind, source_url, resolved_url, content_type,
                     sha256, byte_size, retrieved_at, ? from document_versions where id=?""",
                    (uid(7),parent,uid(1)))
        self.assertEqual(self.head(),(uid(2),digest(SECOND)))

    def test_conflicting_same_id_metadata_never_overwrites(self):
        for i, body in enumerate((FIRST,SECOND,FIRST),1):
            self.observe(i,body)
        path = manifest_path(A,"agenda",uid(2))
        self.objects[path] = json.dumps(dict(json.loads(self.objects[path]),
                                             retrievedAt="2001-01-01T00:00:00Z")).encode()
        with self.assertRaisesRegex(Hold,"version-conflict"):
            self.sync()
        self.assertEqual(self.db.execute("select retrieved_at from document_versions where id=?",
                                         (uid(3),)).fetchone(),("2000-01-01T00:00:03Z",))
        self.assertEqual(self.head(),(uid(3),digest(FIRST)))
