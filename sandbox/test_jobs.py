import unittest
from jobs import Queue, STAGES


class Recovery(unittest.TestCase):
    def setUp(self):
        self.q = Queue()
        self.q.trigger(["toy-a"], 1)

    def test_crashes_at_each_commit_boundary(self):
        q = self.q
        for index, stage in enumerate(STAGES):
            stale = q.claim("toy-a")
            self.assertEqual(stale.stage, stage)
            q = Queue.restart(q.snapshot())
            q.tick(5)
            self.assertIsNone(q.claim("toy-a"))
            q.tick()
            current = q.claim("toy-a")
            self.assertFalse(q.finish(stale))
            self.assertTrue(q.finish(current))
            q = Queue.restart(q.snapshot())
            q.trigger(["toy-a", "toy-a"], 1)
            self.assertFalse(q.finish(current))
            self.assertEqual(len(q.results), index+1)
        self.assertIsNone(q.claim("toy-a"))
        self.assertFalse(q.health("toy-a")["fresh"])  # fetch too old even though complete

    def test_overlapping_and_superseded(self):
        q = self.q
        q.trigger(["toy-b", "toy-c"], 1)
        old = q.claim("toy-a")
        self.assertIsNone(q.claim("toy-a"))
        self.assertTrue(q.claim("toy-b"))
        self.assertIsNone(q.claim("toy-c"))
        q.trigger(["toy-a"], 2)
        q.trigger(["toy-a"], 1)
        new = q.claim("toy-a")
        self.assertEqual(new.revision, 2)
        self.assertFalse(q.finish(old))
        self.assertTrue(q.finish(new))

    def test_bounded_recovery_and_freshness(self):
        q = self.q
        q.finish(q.claim("toy-a"))
        for delay in (1, 2, 4):
            q.finish(q.claim("toy-a"), "rate limit")
            self.assertIsNone(q.claim("toy-a"))
            q.tick(delay)
        self.assertTrue(q.health("toy-a")["alert"])
        self.assertIsNone(q.health("toy-a")["lastFetch"])
        self.assertTrue(q.retry("toy-a"))
        self.assertFalse(q.retry("toy-a"))
        while t := q.claim("toy-a"):
            q.finish(t)
        self.assertTrue(q.health("toy-a")["fresh"])
        q.tick(6)
        self.assertFalse(q.health("toy-a")["fresh"])
        self.assertEqual(len(q.results), 5)

    def test_hard_stops(self):
        q = self.q
        for items in (["toy-b"]*5, ["toy-b", "outside"]):
            with self.assertRaises(ValueError):
                q.trigger(items, 1)
        self.assertEqual(list(q.jobs), ["toy-a"])
        q.finish(q.claim("toy-a"), "source policy blocked")
        self.assertFalse(q.retry("toy-a"))
        self.assertIsNone(q.claim("toy-a"))
        self.assertFalse(q.results)

    def test_rollbacks_cannot_reuse_tickets(self):
        backup = self.q.snapshot()
        stale = self.q.claim("toy-a")
        restored = Queue.restart(backup)
        parallel = Queue.restart(backup)
        current = restored.claim("toy-a")
        self.assertEqual(current.fence, stale.fence)
        self.assertFalse(restored.finish(stale))
        self.assertFalse(restored.finish(parallel.claim("toy-a")))
        self.assertFalse(restored.results)
        self.assertTrue(restored.finish(current))

    def test_corrupt_and_incompatible_snapshot(self):
        backup = self.q.snapshot()
        for bad in (backup[:-2], backup.replace("toy-queue-v1", "old"),
                    backup.replace("toy-a","toy-b")):
            with self.assertRaises(ValueError):
                Queue.restart(bad)
        self.assertEqual(self.q.snapshot(), backup)

    def test_restored_worker_needs_a_new_claim(self):
        old = self.q.claim("toy-a")
        restored = Queue.restart(self.q.snapshot())
        self.assertFalse(restored.finish(old))
        self.assertIsNone(restored.claim("toy-a"))
        restored.tick(6)
        self.assertTrue(restored.finish(restored.claim("toy-a")))
