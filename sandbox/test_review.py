from concurrent.futures import ThreadPoolExecutor
import unittest
from drafts import AGENDA, Worker, Script, encode, example
from review import Desk, Context


def bundle():
    return Worker(Script(encode(example()))).draft()


class Review(unittest.TestCase):
    def setUp(self):
        self.desk = Desk(bundle())
        self.token = self.desk.view("mock-a")["token"]

    def test_revoke_and_reject(self):
        self.desk.revoke("mock-a")
        for actor in ("mock-a", "reader", None):
            with self.assertRaises(PermissionError):
                self.desk.view(actor)
            with self.assertRaises(PermissionError):
                self.desk.act(actor, self.token, "accept-simulation", "checked")
        for action in ("publish", "override", "reject"):
            with self.assertRaises(ValueError):
                self.desk.act("mock-b", self.token, action, "checked")
        self.desk.act("mock-b", self.token, "reject", "unsupported")
        self.assertEqual(self.desk.view("mock-b")["state"], "reject")

    def test_race_has_one_winner(self):
        def attempt(actor):
            try:
                self.desk.act(actor, self.token, "accept-simulation", "checked")
                return 1
            except ValueError:
                return 0
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sum(pool.map(attempt, ("mock-a", "mock-b"))), 1)
        self.assertEqual(len(self.desk.view("mock-a")["history"]), 2)

    def test_rewrite_even_identical_text_requires_new_review(self):
        self.desk.act("mock-a", self.token, "request-rewrite", "clarity")
        token = self.desk.view("mock-b")["token"]
        self.desk.regenerate(token, bundle())
        view = self.desk.view("mock-a")
        self.assertEqual(view["state"], "pending")
        self.assertEqual(view["changed"], [])
        with self.assertRaises(ValueError):
            self.desk.act("mock-a", self.token, "accept-simulation", "checked")
        view["draft"].clear()
        self.assertTrue(self.desk.view("mock-a")["draft"])

    def test_no_override(self):
        bad = Desk(bundle(), Context(conflict=True))
        for reason in ("checked", "acknowledge-gap"):
            with self.assertRaisesRegex(ValueError, "Hard block"):
                bad.act("mock-a", bad.view("mock-a")["token"], "accept-simulation", reason)
        evidence = (AGENDA,)
        partial = Desk(Worker(Script(encode(example(evidence)))).draft(evidence), Context(evidence))
        token = partial.view("mock-a")["token"]
        with self.assertRaisesRegex(ValueError, "warning"):
            partial.act("mock-a", token, "accept-simulation", "checked")
        partial.act("mock-a", token, "accept-simulation", "acknowledge-gap")
