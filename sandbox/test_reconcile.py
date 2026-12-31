"""Reconciliation contract checks. All objects are invented in memory."""
import json
from pathlib import Path
import sqlite3
import unittest

from reconcile import (A, B, FIRST, SECOND, NOTES, SOURCE, Hold, Mirror, digest,
                       fixture, manifest_path, uid, run)


class ArchiveMirror(unittest.TestCase):
    def setUp(self):
        self.mirror = Mirror()
        self.db = self.mirror.db
        self.addCleanup(self.db.close)
        self.objects = {}
        self.root = fixture(self.objects,A,"agenda",1,FIRST)
        self.wanted = [(A,"agenda")]

    def sync(self,apply=True):
        return self.mirror.reconcile(self.objects,self.wanted,apply=apply)

    def rows(self):
        return self.db.execute("select * from document_versions order by id").fetchall()

    def edit(self, **patch):
        path = manifest_path(A,"agenda")
        self.objects[path] = json.dumps(dict(json.loads(self.objects[path]),**patch)).encode()

    def test_demo_and_closed_dry_run(self):
        self.assertEqual(self.mirror.reconcile(self.objects,self.wanted)["additions"],1)
        self.assertEqual(self.rows(),[])
        report = run()
        self.assertEqual(report["initial"]["additions"],2)
        self.assertEqual(report["replay"]["additions"],0)
        self.assertEqual(report["revised"]["revisionHolds"],1)

    def test_changed_bytes_keep_predecessor_and_replay(self):
        self.sync()
        original = self.rows()[0]
        child = fixture(self.objects,A,"agenda",2,SECOND,self.root)
        self.assertEqual(self.sync()["additions"],1)
        self.assertEqual(self.sync()["unchanged"],2)
        self.assertEqual(self.rows()[0],original)
        self.assertEqual(self.db.execute(
            "select supersedes_id,object_path from document_versions where id=?",(child,)
        ).fetchone(),(self.root,"sha256/"+digest(SECOND)))

    def test_reversion_blocked_without_collapsing_history(self):
        child = fixture(self.objects,A,"agenda",2,SECOND,self.root)
        self.sync()
        previous = self.rows()
        fixture(self.objects,A,"agenda",3,FIRST,child)
        with self.assertRaisesRegex(Hold,"historical-hash-reuse"):
            self.sync()
        self.assertEqual(self.rows(),previous)

    def test_shared_blob_but_distinct_meetings_and_document_kinds(self):
        fixture(self.objects,B,"agenda",2,FIRST)
        fixture(self.objects,A,"minutes",3,FIRST)
        self.wanted += [(B,"agenda"),(A,"minutes")]
        self.assertEqual(self.sync()["additions"],3)
        self.assertEqual(self.db.execute("""select count(distinct meeting_id),count(distinct object_path),
            count(distinct external_id) from document_versions""").fetchone(),(2,1,3))
        fixture(self.objects,B,"agenda",4,SECOND,uid(2))
        self.wanted = [(A,"agenda")]
        self.assertEqual(self.sync()["additions"],0)
        self.assertEqual(len(self.rows()),3)

    def test_mismatched_identity_and_existing_version_conflict(self):
        self.sync()
        original = self.rows()
        self.edit(retrievedAt="2000-02-01T00:00:00Z")
        with self.assertRaisesRegex(Hold,"version-conflict"):
            self.sync()
        self.edit(id=uid(5))
        with self.assertRaisesRegex(Hold,"database-divergence"):
            self.sync()
        self.assertEqual(self.rows(),original)

    def test_same_id_in_two_streams_rolls_back_both(self):
        fixture(self.objects,B,"agenda",1,FIRST)
        self.wanted.append((B,"agenda"))
        with self.assertRaisesRegex(Hold,"version-conflict"):
            self.sync()
        self.assertFalse(self.rows())

    def test_unmapped_meeting_and_wrong_source(self):
        self.db.execute("update meetings set source_id='synthetic-other' where source_id=?",(SOURCE,))
        with self.assertRaisesRegex(Hold,"missing-meeting"):
            self.sync()
        self.assertFalse(self.rows())

    def test_missing_or_corrupt_old_blob_blocks_even_replay(self):
        self.sync()
        before = self.rows()
        fixture(self.objects,A,"agenda",2,SECOND,self.root)
        path = "sha256/"+digest(FIRST)
        del self.objects[path]
        with self.assertRaisesRegex(Hold,"missing-blob"):
            self.sync()
        self.objects[path] = b"!"*len(FIRST)
        with self.assertRaisesRegex(Hold,"corrupt-blob"):
            self.sync()
        self.assertEqual(self.rows(),before)

    def test_bad_chain_and_metadata(self):
        path = manifest_path(A,"agenda")
        original = self.objects[path]
        for patch in (dict(meeting=B),dict(kind="minutes"),dict(supersedesId=uid(4)),
                      dict(sha256="0"*64),dict(objectPath="unexpected"),dict(byteSize=True),
                      dict(retrievedAt="today"),dict(sourceUrl="https://other.invalid"),
                      dict(contentType="text/html"),dict(id="bad"),dict(redirectUrl="invalid")):
            with self.subTest(keys=list(patch)):
                self.objects[path] = original
                self.edit(**patch)
                with self.assertRaises(Hold):
                    self.sync()
        self.objects[path] = b'{"kind":"agenda",'+original[1:]
        with self.assertRaisesRegex(Hold,"duplicate-json-key"):
            self.sync()
        self.objects[path] = original
        fixture(self.objects,A,"agenda",2,SECOND,uid(30))
        with self.assertRaisesRegex(Hold,"broken-chain"):
            self.sync()
        self.assertFalse(self.rows())

    def test_partial_failure_rolls_back_and_retries(self):
        self.sync()
        before = self.rows()
        fixture(self.objects,A,"agenda",2,SECOND,self.root)
        fixture(self.objects,A,"minutes",3,NOTES)
        self.wanted.append((A,"minutes"))
        self.db.execute("""create trigger simulate_fault before insert on document_versions
            when NEW.kind='minutes' and (select count(*) from document_versions)=2
            begin select raise(abort,'synthetic interruption'); end""")
        with self.assertRaisesRegex(Hold,"constraint-failure"):
            self.sync()
        self.assertEqual(self.rows(),before)
        self.assertFalse(self.db.in_transaction)
        self.db.execute("drop trigger simulate_fault")
        self.assertEqual(self.sync()["additions"],2)
        self.assertEqual(self.sync()["additions"],0)

    def test_cross_meeting_and_cross_kind_foreign_keys(self):
        self.sync()
        for mid,kind in [(uid(101),"agenda"),(uid(100),"minutes")]:
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute("""insert into document_versions
                (id,meeting_id,external_id,kind,source_url,content_type,sha256,
                byte_size,retrieved_at,supersedes_id)
                values (?,?,?,?,?,'application/pdf',?,1,'2000-01-01T00:00:00Z',?)""",
                (uid(4),mid,A+"/agenda",kind,"https://fixture.invalid",digest(SECOND),self.root))

    def test_migration_contract_drift(self):
        # Guard the double's assumptions. No SQL from the repository is executed.
        source = Path(__file__).resolve().parents[1]/"supabase/migrations/20261230000100_records.sql"
        sql = " ".join(source.read_text().lower().split())
        for fragment in ("unique (source_id, external_id)", "unique (meeting_id, external_id, sha256)",
                         "supersedes_id uuid unique", "foreign key (meeting_id, external_id, kind, supersedes_id)",
                         "references legation.document_versions (meeting_id, external_id, kind, id)",
                         "object_path text generated always as ('sha256/' || sha256) stored"):
            self.assertIn(fragment,sql)
