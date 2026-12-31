import unittest
from dataclasses import replace
from motions import cases, inputs, resolve

FIXTURES = {c["id"]: c for c in cases()}


class Motions(unittest.TestCase):
    def test_independent_vectors(self):
        self.assertEqual(len(FIXTURES), 16)
        for name, case in FIXTURES.items():
            with self.subTest(name=name):
                result = resolve(*inputs(case))
                for field in ("decision", "refs", "adoptedMotion", "individualVotes", "resultCount"):
                    self.assertEqual(result[field], case["expected"][field])
                self.assertEqual(result["proposal"], case["proposal"])
                self.assertEqual(result["events"][0][0], "scheduled")
                self.assertEqual(bool(result["issues"]), result["decision"] is None)

    def test_no_attendance_inference(self):
        result = resolve(*inputs(FIXTURES["aggregate"]))
        self.assertEqual(result["tally"], (3, 1))
        self.assertIsNone(result["individualVotes"])

    def test_vote_evidence(self):
        item, proposal, rows = inputs(FIXTURES["named-votes"])
        traced = resolve(item, proposal, rows)
        self.assertEqual([rows[0].excerpt[s:e] for kind, (_, _, _, _, s, e) in traced["events"]
                          if kind == "vote"], ["Lee voted no.", "Kim voted yes."])
        for bad in (replace(rows[0], item=item+"x"), replace(rows[0], authority="draft_minutes"),
                    replace(rows[0], excerpt=rows[0].excerpt+" Lee voted yes.")):
            held = resolve(item, proposal, [bad])
            self.assertIsNone(held["individualVotes"])
            self.assertIsNone(held["decision"])
        with self.assertRaises(ValueError):
            resolve(item, proposal, rows * 2)

    def test_amendment_provenance(self):
        item, proposal, rows = inputs(FIXTURES["amended"])
        for edit in (dict(version=2), dict(part="two"), dict(authority="draft_minutes")):
            held = resolve(item, proposal, [replace(rows[0], **edit), rows[1]])
            self.assertIsNone(held["adoptedMotion"])
        self.assertIsNone(resolve(item, proposal, rows[::-1])["decision"])

    def test_split_order_is_irrelevant(self):
        for name in ("split-first", "split-second", "split-conflict", "split-silent"):
            item, proposal, rows = inputs(FIXTURES[name])
            self.assertEqual(resolve(item, proposal, rows[::-1])["decision"],
                             FIXTURES[name]["expected"]["decision"])
