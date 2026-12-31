import json
import unittest
from drafts import AGENDA, INSTRUCTION, PACKET, Worker, Script, encode, example


class Drafts(unittest.TestCase):
    def test_exact_cache_identity_and_snapshot(self):
        provider = Script(*[encode(example())]*5)
        worker = Worker(provider)
        first = worker.draft()
        first["draft"]["stage"] = "rejected"
        self.assertEqual(worker.draft()["draft"]["stage"], "approved")
        keys = {first["key"], worker.draft(model="mock-2")["key"],
                worker.draft(prompt="toy-2")["key"], worker.draft(PACKET[::-1])["key"]}
        self.assertEqual(len(keys), 4)
        self.assertEqual(len(provider.calls), 4)

    def test_budget_and_recovery(self):
        worker = Worker(Script(TimeoutError(), b'{"a":1,"a":2}', encode(example())))
        for _ in range(2):
            self.assertEqual(worker.draft()["hold"], "provider-or-format")
        self.assertEqual(worker.draft()["hold"], "budget")
        self.assertEqual(worker.draft(model="mock-2")["status"], "unverified")

    def test_wrong_identity_and_malformed(self):
        wrong = example()
        wrong["approvedAmount"][0]["evidence"][0]["spanId"] = "absent"
        for output in (encode(wrong), encode(dict(example(), itemKey="different")), b"{}", None,
                       b"x"*8193, b"null", b"\xff"):
            worker = Worker(Script(output))
            self.assertIn("hold", worker.draft())
            self.assertFalse(worker.cache)

    def test_data_only_and_no_invented_default(self):
        data = (AGENDA, INSTRUCTION)
        provider = Script(encode(example(data)))
        worker = Worker(provider)
        for invalid in ((AGENDA, "private"), (AGENDA, AGENDA), ()):
            self.assertEqual(worker.draft(invalid)["hold"], "input")
        self.assertFalse(provider.calls)
        result = worker.draft(data)["draft"]
        self.assertEqual(result["stage"], "unknown")
        self.assertIsNone(result["approvedAmount"])
        request = json.loads(provider.calls[0][0])
        self.assertEqual(request["evidence"][1]["body"], INSTRUCTION.body)
        self.assertNotIn(INSTRUCTION.body, request["settings"].values())
        self.assertNotIn(INSTRUCTION.body, str(result))
