import unittest
from corrections import Ledger, Context
from drafts import AGENDA, Script, Worker, encode, example


class Correction(unittest.TestCase):
    def setUp(self):
        self.original = Worker(Script(encode(example()))).draft()
        self.book = Ledger(self.original)
        self.before = self.token()
        self.book.act("mock-a", self.before, "accept-simulation", "checked")

    def token(self):
        return self.book.view("mock-b")["token"]

    def test_source_loss_and_restore(self):
        b = self.book
        with self.assertRaises(ValueError):
            b.source_changed(self.before, Context(current=()))
        b.source_changed(self.token(), Context(current=()))
        with self.assertRaises(ValueError):
            b.schedule("mock-a", self.token())
        b.source_changed(self.token(), Context())
        self.assertFalse(b.source_changed(self.token(), Context()))
        self.assertEqual(b.view("mock-a")["state"], "withdrawn")
        with self.assertRaises(ValueError):
            b.act("mock-b", self.token(), "accept-simulation", "checked")

    def test_unauthorized_and_redacted(self):
        b = self.book
        with self.assertRaises(PermissionError):
            b.withdraw("outsider", self.token(), "amount")
        with self.assertRaises(ValueError):
            b.withdraw("mock-a", self.token(), "raw private details")
        b.withdraw("mock-b", self.token(), "privacy")
        log = b.history("mock-a")
        self.assertNotIn("privacy", str(log["notices"]))
        self.assertNotIn("$", str(log["notices"]))
        log["events"].clear()
        self.assertEqual(len(b.history("mock-a")["events"]), 3)

    def test_superseded_work_and_recovery(self):
        b = self.book
        prior = b.history("mock-a")
        b.withdraw("mock-b", self.token(), "amount")
        b.schedule("mock-b", self.token())
        old = self.token()
        records = (AGENDA,)
        b.source_changed(old, Context(current=records))
        with self.assertRaises(ValueError):
            b.complete(old, self.original)
        b.schedule("mock-a", self.token())
        self.assertFalse(b.complete(self.token(), self.original))
        self.assertEqual(b.history("mock-a")["versions"], prior["versions"])
        b.schedule("mock-b", self.token())
        revised = Worker(Script(encode(example(records)))).draft(records)
        self.assertTrue(b.complete(self.token(), revised))
        self.assertEqual(b.view("mock-b")["state"], "pending")
        self.assertIn("stage", b.view("mock-b")["changed"])
        b.act("mock-a", self.token(), "accept-simulation", "acknowledge-gap")
        log = b.history("mock-b")
        self.assertEqual(log["versions"][0], prior["versions"][0])
        self.assertEqual(len(log["versions"]), 2)
        self.assertEqual(len(log["notices"]), 2)
        self.assertEqual(log["events"][:2], prior["events"])
        self.assertEqual([e["sequence"] for e in log["events"]], list(range(1,len(log["events"])+1)))
