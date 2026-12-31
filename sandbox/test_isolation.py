"""Audit the closed entry points, not a security boundary against arbitrary code."""
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parent
MODULES = sorted(p for p in ROOT.glob("*.py") if not p.name.startswith("test_"))

PROBE = """
import os
from pathlib import Path
import runpy
import sys

target = Path(sys.argv[1]).resolve()
sys.path.insert(0,str(target.parent))
sys.argv = sys.argv[1:]
repo = target.parents[1]
allowed = {repo/"docs/planning/review-cases.json",repo/"docs/summary-v1.schema.json"}
forbidden = []


def audit(event, args):
    blocked = event.startswith(("socket.connect", "socket.getaddrinfo", "subprocess.",
                                "os.exec", "os.spawn", "os.system", "os.remove",
                                "os.rename", "os.mkdir", "os.rmdir"))
    if event == "open":
        path, _, flags = args
        blocked = bool(flags & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC))
        if isinstance(path, str):
            resolved = Path(path).resolve()
            if resolved.is_relative_to(repo) and not resolved.is_relative_to(target.parent):
                blocked |= resolved not in allowed
    if blocked:
        forbidden.append(event)
        raise PermissionError("Disallowed sandbox operation")


sys.addaudithook(audit)
try:
    runpy.run_path(str(target), run_name="__main__")
finally:
    if forbidden:
        raise RuntimeError("Unexpected side effect")
"""


class Isolation(unittest.TestCase):
    def test_offline_entrypoints(self):
        self.assertGreaterEqual(len(MODULES), 8)
        for module in MODULES:
            with self.subTest(module=module.name):
                result = subprocess.run([sys.executable, "-B", "-c", PROBE, str(module)],
                                        env={}, input=b"sentinel-private-input", timeout=10,
                                        capture_output=True)
                self.assertEqual(result.returncode, 0, result.stderr[-400:])
                self.assertNotIn(b"sentinel-private-input", result.stdout)
                self.assertLess(len(result.stdout), 4096)
                self.assertTrue(result.stdout)

    def test_no_external_files_or_live_switch(self):
        for module in MODULES:
            with self.subTest(module=module.name):
                result = subprocess.run([sys.executable, "-B", "-c", PROBE, str(module),
                                         "--live", "outside-test.json"], env={},
                                        input=b"", capture_output=True, timeout=10)
                self.assertEqual(result.returncode, 1)
                self.assertIn(b"Synthetic fixtures only" if module.stem!="exercise"
                              else b"No inputs accepted", result.stderr)
                self.assertFalse(result.stdout)
