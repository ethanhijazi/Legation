import unittest
from motions import cases
from projection import project, sweep


class Projection(unittest.TestCase):
    def setUp(self):
        self.rows = {c["id"]: c for c in cases()}

    def test_stage_gap(self):
        self.assertEqual(sweep()["unsupported"], ["no_action"])
        self.assertEqual(sweep()["unknownStage"], 9)
        self.assertNotIn("example", project(self.rows["explicit-no-action"]))

    def test_amendment_and_disposition_stay_separate(self):
        result = project(self.rows["amended"])
        draft = result["example"]
        self.assertEqual(draft["stage"], "approved")
        self.assertIn("$400", draft["proposal"][0]["text"])
        self.assertIn("$300", draft["motion"][0]["text"])
        self.assertNotEqual(draft["change"][0]["evidence"], draft["stageEvidence"])
        self.assertIsNone(draft["spending"])

    def test_nonfinal_records_cannot_supply_claims(self):
        for case in self.rows.values():
            if case["expected"]["decision"] is None:
                result = project(case)
                draft = result["example"]
                self.assertEqual(draft["stage"], "unknown")
                self.assertIsNone(draft["stageEvidence"])
                self.assertIsNone(draft["motion"])
                self.assertIsNone(draft["votes"])
                self.assertEqual({v["authority"] for v in result["index"].values()}, {"proposal"})

    def test_exact_vote_ranges(self):
        for name, expected in (("named-votes", ["Lee voted no.", "Kim voted yes."]),
                               ("aggregate", ["3–1"])):
            result = project(self.rows[name])
            claims = result["example"]["votes"]
            self.assertEqual([c["text"] for c in claims], expected)
            for claim in claims:
                record = result["index"][claim["evidence"][0]["spanId"]]
                self.assertEqual(record["quote"], claim["text"])

    def test_silent_part_never_cited(self):
        for name, expected in (("split-first","one"), ("split-second","two")):
            stage = project(self.rows[name])["example"]["stageEvidence"]
            self.assertEqual(len(stage), 1)
            self.assertTrue(stage[0]["documentVersionId"].endswith("/"+expected+"/v1"))
