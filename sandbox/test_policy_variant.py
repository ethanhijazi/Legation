"""Compatibility experiment only. No application schema mutation or label migration."""
from copy import deepcopy
import unittest
from jsonschema import Draft202012Validator
from drafts import SCHEMA, CHECK, FIELDS
from motions import cases, inputs, resolve
from projection import project

TAG = "synthetic-no-action-experiment"
NO_EFFECT = ("approvedAmount", "motion", "votes", "spending", "appropriation", "effectiveDate")


def variant():
    copy = deepcopy(SCHEMA)
    copy["properties"]["schema"]["const"] = TAG
    copy["properties"]["stage"]["enum"].append("no_action")
    copy["allOf"].append({
        "if": {"properties": {"stage": {"const": "no_action"}}},
        "then": {"properties": {field: {"type": "null"} for field in NO_EFFECT}},
    })
    Draft202012Validator.check_schema(copy)
    return Draft202012Validator(copy)


EXPERIMENT = variant()
ROWS = {c["id"]: c for c in cases()}


def explicit(case):
    key, proposal, rows = inputs(case)
    result = resolve(key, proposal, rows)
    if result["decision"] != "no_action" or result["issues"]:
        return None
    evidence, = [span for state, span in result["events"] if state == "no_action"]
    ref, part, version, authority, start, end = evidence
    source, = [r for r in rows if r.ref == ref and r.version == version and r.part == part]
    if authority != "approved_minutes" or source.excerpt[start:end] != "No action was taken.":
        return None
    citation = {"documentVersionId": f"{key}/{part}/v{version}", "spanId": f"{ref}/{start}-{end}"}
    agenda = {"documentVersionId": key+"/agenda/v1", "spanId": "scheduled"}
    def sentence(text, link):
        return {"text": text, "evidence": [link], "attributedTo": None}
    draft = dict.fromkeys(FIELDS)
    draft.update(itemKey=key, kind=sentence("Agenda item", agenda), schema=TAG,
                 stage="no_action", stageEvidence=[citation],
                 proposal=[sentence(proposal, agenda)],
                 explanation=[sentence(proposal, agenda), sentence(source.excerpt, citation)])
    draft["unknowns"] = [key for key in FIELDS if draft[key] is None]
    return draft


def backed_by_disposition(draft, case):
    if not EXPERIMENT.is_valid(draft):
        return False
    reference = explicit(case)
    return reference is not None and all(
        reference[field] == draft[field] for field in
        ("itemKey", "stage", "stageEvidence", "explanation", "proposal", "kind")
    )


class NoActionExperiment(unittest.TestCase):
    def test_version_separation_and_backwards_compatibility(self):
        self.assertNotIn("no_action", SCHEMA["properties"]["stage"]["enum"])
        for row in ROWS.values():
            output = project(row)
            if "example" in output:
                old = output["example"]
                self.assertTrue(CHECK.is_valid(old))
                self.assertTrue(EXPERIMENT.is_valid(dict(old, schema=TAG)))
        proposed = explicit(ROWS["explicit-no-action"])
        self.assertTrue(EXPERIMENT.is_valid(proposed))
        self.assertFalse(CHECK.is_valid(proposed))
        self.assertFalse(CHECK.is_valid(dict(proposed, schema="legation-summary-v1")))

    def test_only_direct_evidence(self):
        self.assertEqual([k for k, c in ROWS.items() if explicit(c)], ["explicit-no-action"])
        for patch in ({"authority":"silent","excerpt":None}, {"authority":"draft_minutes"},
                      {"excerpt":"No vote was recorded."}, {"version":2}):
            case = deepcopy(ROWS["explicit-no-action"])
            case["records"][0].update(patch)
            self.assertIsNone(explicit(case))

    def test_shape_alone_cannot_authorize_a_stage(self):
        draft = explicit(ROWS["explicit-no-action"])
        self.assertFalse(EXPERIMENT.is_valid(dict(draft, stageEvidence=None)))
        wrong = dict(draft, stageEvidence=draft["proposal"][0]["evidence"])
        self.assertTrue(EXPERIMENT.is_valid(wrong))
        self.assertFalse(backed_by_disposition(wrong, ROWS["explicit-no-action"]))
        self.assertFalse(backed_by_disposition(draft, ROWS["split-silent"]))
        self.assertTrue(backed_by_disposition(draft, ROWS["explicit-no-action"]))

    def test_incompatible_effects(self):
        for field in NO_EFFECT:
            draft = explicit(ROWS["explicit-no-action"])
            draft[field] = draft["proposal"]
            draft["unknowns"].remove(field)
            self.assertFalse(EXPERIMENT.is_valid(draft))
