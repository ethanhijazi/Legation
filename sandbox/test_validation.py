from dataclasses import replace
import unittest
from drafts import AGENDA, MINUTES, PACKET, Script, Worker, encode, example
from validation import Context, validate


def generate(draft, evidence=PACKET):
    return Worker(Script(encode(draft))).draft(evidence)


class Checks(unittest.TestCase):
    def test_baseline_and_unknown(self):
        self.assertFalse(validate(generate(example())).blockers)
        records = (AGENDA,)
        partial = validate(generate(example(records), records), Context(current=records))
        self.assertFalse(partial.blockers)
        self.assertEqual(partial.warnings, ("missing-disposition",))

    def test_new_well_formed_but_incorrect_replies(self):
        for field, text in [("approvedAmount", "$400"), ("decisionDate", "2000-01-03"),
                            ("approvedAmount", "$300"), ("explanation", "All residents benefit."),
                            ("proposal", "Lee proposed a contract."), ("proposedCost", "$300")]:
            draft = example()
            draft[field][0]["text"] = text
            report = validate(generate(draft))
            self.assertIn("unsupported:" + field, report.blockers)
            self.assertNotIn("revision", report.blockers)
        draft = example()
        draft["stage"] = "rejected"
        self.assertIn("stage", validate(generate(draft)).blockers)
        draft = example()
        draft["approvedAmount"][0]["evidence"] = [AGENDA.citation()]
        self.assertIn("coverage:approvedAmount", validate(generate(draft)).blockers)

    def test_tampering_and_missing_source(self):
        bundle = generate(example())
        bundle["draft"]["kind"]["evidence"][0]["spanId"] = "missing"
        self.assertIn("citation:kind", validate(bundle).blockers)
        self.assertIn("revision", validate(bundle).blockers)
        for changes in (dict(version="other"), dict(authority="draft"), dict(start=2),
                        dict(body="New wording")):
            stale = Context(current=(AGENDA, replace(MINUTES, **changes)))
            self.assertIn("span-integrity", validate(bundle, stale).blockers)

    def test_context_and_hard_failures(self):
        bundle = generate(example())
        for ctx, code in [(Context(age=6), "stale"), (Context(conflict=True), "source-conflict"),
                          (Context(extracted=False), "extraction"), (Context(current=()), "source-version")]:
            self.assertIn(code, validate(bundle, ctx).blockers)
        self.assertIn("invalid-draft", validate({"hold":"timeout"}).blockers)
        bundle["settings"]["schema"] = "old"
        self.assertIn("settings", validate(bundle).blockers)

    def test_caps_are_not_payments_or_motion_text(self):
        baseline = example()
        self.assertEqual(baseline["proposedCost"][0]["text"], "up to $400")
        self.assertEqual(baseline["approvedAmount"][0]["text"], "maximum $300")
        for key in ("motion", "appropriation", "spending"):
            self.assertIsNone(baseline[key])
            draft = example()
            draft[key] = draft["approvedAmount"]
            draft["unknowns"].remove(key)
            self.assertIn("unsupported:"+key, validate(generate(draft)).blockers)
