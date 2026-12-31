"""Offline rehearsal only. No production imports, model or inference."""
import json
from pathlib import Path
import unittest

PACKET = Path(__file__).resolve().parents[1] / "docs/planning/review-cases.json"
data = json.loads(PACKET.read_text())
cases = {row["id"]: row for row in data["cases"]}


class ScriptedClient:
    def __init__(self, responses):
        self.responses = iter(responses)
        self.calls = []

    def generate(self, case_id):
        if case_id not in cases:
            raise ValueError("Synthetic fixture ID required")
        self.calls.append(case_id)
        response = next(self.responses)
        if isinstance(response, Exception):
            raise response
        return response


class Rehearsal(unittest.TestCase):
    def test_integrity(self):
        self.assertIs(data["synthetic"], True)
        self.assertEqual(len(cases), len(data["cases"]))
        for key, case in cases.items():
            with self.subTest(key=key):
                expected = case["expected"]
                self.assertEqual(expected["resultCount"], 1)
                records = {r["ref"]: r for r in case["records"]}
                self.assertEqual(len(records), len(case["records"]))
                cited = [records[k] for k in expected["refs"]]
                if expected["decision"] is None:
                    self.assertIsNone(expected["individualVotes"])
                    self.assertIsNone(expected["adoptedMotion"])
                else:
                    self.assertTrue(cited)
                    self.assertEqual({r["authority"] for r in cited}, {"approved_minutes"})
                text = " ".join(r["excerpt"] for r in cited)
                if expected["adoptedMotion"]:
                    self.assertIn(expected["adoptedMotion"], text)
                for vote in expected["individualVotes"] or []:
                    self.assertIn(f"{vote['name']} voted {vote['vote']}", text)

    def test_split_provenance(self):
        for suffix, part in [("first", "one"), ("second", "two")]:
            row = cases["split-" + suffix]
            self.assertEqual(row["expected"]["refs"],
                             [r["ref"] for r in row["records"] if r["part"] == part])
        self.assertEqual(len(cases["split-conflict"]["expected"]["refs"]), 2)
        self.assertEqual(cases["split-silent"]["expected"]["refs"], [])

    def test_distinctions(self):
        for key in ("agenda-only", "amendment-only", "motion-second", "vote-ambiguous",
                    "consent-unclear", "provisional", "split-conflict", "split-silent", "revised"):
            self.assertIsNone(cases[key]["expected"]["decision"])
        self.assertEqual(cases["explicit-no-action"]["expected"]["decision"], "no_action")
        self.assertIn("$400", cases["amended"]["proposal"])
        self.assertIn("$300", cases["amended"]["expected"]["adoptedMotion"])
        self.assertIsNone(cases["aggregate"]["expected"]["individualVotes"])
        self.assertEqual(len(cases["named-votes"]["expected"]["individualVotes"]), 2)

    def test_scripted_failures(self):
        client = ScriptedClient([TimeoutError(), None, "{", {"ref": "aggregate-0"},
                                 {"ref": "amended-1", "claim": "$400 adopted"}])
        with self.assertRaises(ValueError):
            client.generate("outside-fixture")
        with self.assertRaises(TimeoutError):
            client.generate("amended")
        self.assertIsNone(client.generate("amended"))
        with self.assertRaises(json.JSONDecodeError):
            json.loads(client.generate("amended"))
        target = cases["amended"]["expected"]
        self.assertNotIn(client.generate("amended")["ref"], target["refs"])
        wrong = client.generate("amended")
        self.assertIn(wrong["ref"], target["refs"])
        self.assertNotIn(wrong["claim"].split()[0], target["adoptedMotion"])
        self.assertEqual(client.calls, ["amended"] * 5)


if __name__ == "__main__":
    unittest.main()
