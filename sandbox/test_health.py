from concurrent.futures import ThreadPoolExecutor
import unittest
from drafts import Script, encode, example
from health import Monitor, Meter
from jobs import Queue


class Health(unittest.TestCase):
    def test_concurrent_ceiling(self):
        meter = Meter(Script(b"ok", b"ok"), 2)
        def attempt(_):
            try:
                meter.generate(b"private fixture", 100)
                return True
            except OSError:
                return False
        with ThreadPoolExecutor(max_workers=4) as pool:
            self.assertEqual(sum(pool.map(attempt, range(8))), 2)
        self.assertEqual(len(meter.events), 2)
        self.assertNotIn("private fixture", str(meter.events))

    def test_pause_recovery_redaction(self):
        q = Queue(retries=0)
        meter = Meter(Script(TimeoutError("private provider text"), encode(example())), 2)
        m = Monitor(q, meter)
        q.trigger(["toy-a"], 1)
        q.finish(m.claim("toy-a"))
        q.finish(m.claim("toy-a"), "timeout")
        self.assertIn("source-outage", m.report()["alerts"])
        m.paused = True
        q.retry("toy-a")
        self.assertIsNone(m.claim("toy-a"))
        self.assertIn("hold",m.draft("toy-a"))
        self.assertEqual(len(q.results), 1)
        q.tick(3)
        self.assertIn("backlog", m.report()["alerts"])
        m.paused = False
        while ticket := m.claim("toy-a"):
            q.finish(ticket)
        self.assertEqual(len(q.results), 5)
        self.assertIn("hold", m.draft("toy-a"))
        revision = m.draft("toy-a")["revision"]
        q.tick(3)
        self.assertEqual(m.draft("toy-a")["revision"], revision)
        report = m.report()
        self.assertEqual(report["alerts"], ["budget", "review-delay"])
        self.assertEqual(report["attempts"], 2)
        self.assertEqual(report["pending"], 1)
        self.assertNotIn("private", str(report))
        self.assertNotIn(revision, str(report))
        self.assertFalse(m.reviewed("toy-a", 2, revision))
        self.assertTrue(m.reviewed("toy-a", 1, revision))
        q.tick(3)
        self.assertIn("stale", m.report()["alerts"])
        self.assertIn("hold", m.draft("toy-a"))

    def test_stuck_attempts(self):
        q = Queue()
        m = Monitor(q, Meter(Script(), 1))
        q.trigger(["toy-a"], 1)
        m.claim("toy-a")
        q.tick(3)
        self.assertIn("slow-worker", m.report()["alerts"])
        q.tick(3)
        q.finish(m.claim("toy-a"), "sensitive failure")
        self.assertIn("repeated-errors", m.report()["alerts"])
        self.assertNotIn("sensitive", str(m.report()))
        self.assertNotIn("sensitive", q.snapshot())

    def test_tick_partition(self):
        q = Queue()
        q.trigger(["toy-a"], 1)
        q.claim("toy-a")
        other = Queue.restart(q.snapshot())
        for _ in range(6):
            q.tick()
        other.tick(6)
        self.assertEqual(other.snapshot(), q.snapshot())

    def test_revision_does_not_reuse_cached_work(self):
        q = Queue()
        m = Monitor(q, Meter(Script(encode(example())), 1))
        for revision in (1, 2):
            q.trigger(["toy-a"], revision)
            while ticket := m.claim("toy-a"):
                q.finish(ticket)
            self.assertEqual("hold" in m.draft("toy-a"), revision == 2)
