from pathlib import Path
import json
import subprocess
import sys
import unittest
from unittest.mock import patch
from exercise import run


class EndToEnd(unittest.TestCase):
    def test_contract(self):
        report = run()
        self.assertEqual(report["humanReviews"], 0)
        self.assertIs(report["publication"], False)
        self.assertEqual(report["motions"]["held"], 9)
        self.assertEqual(report["draftLifecycle"]["finalState"], "withdrawn")
        self.assertEqual(len(report["negativeControls"]["blocked"]), 10)
        self.assertNotIn("mock-a", str(report))

    def test_false_positive_control_aborts(self):
        with patch("exercise.resolve", return_value={"events": [("incorrect",)]}):
            with self.assertRaises(RuntimeError):
                run()

    def test_cli_no_external_inputs(self):
        command = [sys.executable, "-B", "-O", str(Path(__file__).with_name("exercise.py"))]
        for args in ([], ["--approved"], ["other.json"]):
            output = subprocess.run(command+args, env={}, input=b"", capture_output=True, timeout=10)
            if args:
                self.assertNotEqual(output.returncode, 0)
                self.assertFalse(output.stdout)
            else:
                self.assertEqual(json.loads(output.stdout), run())
