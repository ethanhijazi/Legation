import unittest
from dataclasses import replace
from motions import cases, inputs, resolve, supplemental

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

    def test_truncated_and_substituted_parts(self):
        for name in ("split-first", "split-second", "split-conflict"):
            item, proposal, rows = inputs(FIXTURES[name])
            for partial in (rows[:1], rows[1:], []):
                result = resolve(item, proposal, partial)
                self.assertIn("incomplete source inventory", result["issues"])
                self.assertIsNone(result["decision"])
        # Even the same printed proposal and a plausible new decision cannot
        # authorize a missing part or the transfer of a fragment to another case.
        item, proposal, rows = inputs(FIXTURES["split-conflict"])
        for change in (dict(excerpt=None, authority="silent"), dict(part="one"),
                       dict(version=2), dict(version=True), dict(ref="unknown")):
            result = resolve(item, proposal, [rows[0], replace(rows[1], **change)])
            self.assertIsNone(result["decision"])
        with self.assertRaises(ValueError):
            resolve(item, "Another proposal", rows)

    def test_exhaustive_record_omissions(self):
        for case in FIXTURES.values():
            item, proposal, rows = inputs(case)
            for i in range(len(rows)):
                with self.subTest(case=case["id"], removed=i):
                    output = resolve(item, proposal, rows[:i]+rows[i+1:])
                    for field in ("decision", "individualVotes", "tally", "adoptedMotion"):
                        self.assertIsNone(output[field])


class Supplemental(unittest.TestCase):
    def setUp(self):
        self.results = {c["id"].removeprefix("supplement-"): resolve(*inputs(c)) for c in supplemental()}

    def test_no_inference_from_procedure(self):
        self.assertEqual(self.results["rejected"]["decision"],"rejected")
        for key in ("motion-only", "attendance-only", "failed-amendment", "repeated-voter"):
            self.assertIsNone(self.results[key]["decision"])
            self.assertIsNone(self.results[key]["individualVotes"])

    def test_explicit_group_membership(self):
        self.assertEqual(self.results["consent-included"]["consentGroup"], ("1","2"))
        self.assertEqual(self.results["consent-included"]["decision"], "approved")
        self.assertIsNone(self.results["consent-included"]["individualVotes"])
        self.assertIsNone(self.results["consent-included"]["adoptedMotion"])
        for key in ("consent-excluded","consent-pulled"):
            self.assertIsNone(self.results[key]["decision"])
            self.assertIsNone(self.results[key]["consentGroup"])

    def test_abstention_is_not_dissent(self):
        self.assertEqual(self.results["abstention"]["individualVotes"],
                         [{"name":"Lee","vote":"abstain"}, {"name":"Kim","vote":"yes"}])
        self.assertIn("repeated voter", self.results["repeated-voter"]["issues"])
