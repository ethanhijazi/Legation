"""Offline #14 contract tests. No production input, model call, or publication decision."""

import json
import unittest
from copy import deepcopy
from pathlib import Path

from jsonschema import Draft202012Validator

DOCS = Path(__file__).resolve().parents[1] / "docs"
SCHEMA = json.loads((DOCS / "summary-v1.schema.json").read_text())
CASES = json.loads((DOCS / "reviewer-practice.json").read_text())
VALIDATOR = Draft202012Validator(SCHEMA)
FIELDS = SCHEMA["properties"]["unknowns"]["items"]["enum"]
RECORDS = {r["id"]: r for r in CASES["records"]}


def span(key):
    return {"documentVersionId": "synthetic-" + key, "spanId": key}


def claim(text, keys):
    return {"text": text, "attributedTo": None, "evidence": [span(k) for k in keys]}


def draft():
    return {
        **dict.fromkeys(FIELDS),
        "itemKey": "synthetic/action/1",
        "schema": "legation-summary-v1",
        "kind": claim("Proposal", ["A"]),
        "stage": "unknown",
        "stageEvidence": None,
        "unknowns": list(FIELDS),
        "explanation": [claim("A repair contract is proposed.", ["A"])],
    }


class EditorialContract(unittest.TestCase):
    def test_schema_and_review_packet(self):
        Draft202012Validator.check_schema(SCHEMA)
        self.assertIs(CASES["synthetic"], True)
        self.assertEqual(len(RECORDS), len(CASES["records"]))
        exercises = CASES["exercises"]
        self.assertEqual(len({e["id"] for e in exercises}), len(exercises))
        self.assertEqual({k for e in exercises for k in e["evidence"]}, set(RECORDS))
        for row in exercises:
            with self.subTest(row=row["id"]):
                self.assertTrue(row["reason"] and row["explanation"] and row["evidence"])
                self.assertNotEqual(row["acceptable"], row["reject"])
                for key in row["evidence"]:
                    self.assertTrue(RECORDS[key]["authority"] and RECORDS[key]["excerpt"])
                # Isolate claim shape. Both texts can pass structure. Only human
                # comparison to the excerpt reveals why the rejected wording fails.
                for field in ("acceptable", "reject"):
                    value = claim(row[field], row["evidence"])
                    if row["id"] == "attribution" and field == "acceptable":
                        value["attributedTo"] = "The clerk"
                    VALIDATOR.validate({**draft(), "explanation": [value]})

    def test_every_nullable_field_tracks_its_own_unknown(self):
        VALIDATOR.validate(draft())
        for key in FIELDS:
            with self.subTest(key=key):
                value = draft()
                value["unknowns"].remove(key)
                self.assertFalse(VALIDATOR.is_valid(value))
                if key == "stage":
                    value.update(stage="scheduled", stageEvidence=[span("A")])
                else:
                    value[key] = [claim("Synthetic structural example", ["A"])]
                VALIDATOR.validate(value)
                value["unknowns"].append(key)
                self.assertFalse(VALIDATOR.is_valid(value))

    def test_every_known_stage_needs_distinct_evidence(self):
        for stage in SCHEMA["properties"]["stage"]["enum"]:
            if stage == "unknown":
                continue
            value = draft()
            value["unknowns"].remove("stage")
            value["stage"] = stage
            for evidence in (None, [], [span("A"), span("A")]):
                with self.subTest(stage=stage, evidence=evidence):
                    self.assertFalse(VALIDATOR.is_valid({**value, "stageEvidence": evidence}))
            VALIDATOR.validate({**value, "stageEvidence": [span("A")]})

    def test_reject_malformed_claims_and_publication_metadata(self):
        for patch in ({"itemKey": " "}, {"explanation": []}, {"published": True},
                      {"reviewer": "Test"}, {"stageEvidence": [span("A")]},
                      {"unknowns": FIELDS + ["scope"]}, {"stage": "passed"}):
            with self.subTest(patch=patch):
                self.assertFalse(VALIDATOR.is_valid({**draft(), **patch}))
        for patch in ({"text": " \n "}, {"attributedTo": " "}, {"evidence": []},
                      {"evidence": [span("A"), span("A")]},
                      {"evidence": [{"spanId": "A"}]},
                      {"evidence": [{**span("A"), "documentVersionId": " "}]},
                      {"evidence": [{**span("A"), "spanId": ""}]},
                      {"url": "https://example.invalid"}, {"confidence": 1}):
            value = draft()
            value["explanation"][0].update(patch)
            with self.subTest(patch=patch):
                self.assertFalse(VALIDATOR.is_valid(value))

    def test_structure_does_not_verify_an_evidence_pair(self):
        value = draft()
        mismatch = deepcopy(value)
        mismatch["explanation"][0]["evidence"][0]["documentVersionId"] = "synthetic-B"
        VALIDATOR.validate(mismatch)
        known = [span(key) for key in RECORDS]
        self.assertIn(value["explanation"][0]["evidence"][0], known)
        self.assertNotIn(mismatch["explanation"][0]["evidence"][0], known)


if __name__ == "__main__":
    unittest.main()
