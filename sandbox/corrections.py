"""Mock retraction and reprocessing exercises. No reader-facing state."""
from dataclasses import asdict
import sys
from drafts import Script, Worker, encode, example
from review import Desk, Context, validate


class Ledger(Desk):
    def _match(self, token):
        if token != self._token():
            raise ValueError("Stale action")

    def withdraw(self, actor, token, reason):
        with self._lock:
            self._require(actor)
            self._match(token)
            if reason not in ("amount", "privacy", "misleading", "source-error"):
                raise ValueError("Use a restricted reason tag")
            if self._state != "accept-simulation":
                raise ValueError("Not an accepted simulation")
            self._state = "withdrawn"
            self._log(actor, "withdrawn", reason)

    def source_changed(self, token, context):
        with self._lock:
            self._match(token)
            if context == self._context:
                return False
            self._context = context
            self._state = "withdrawn"
            self._log("simulation", "withdrawn", "source-change" if context.current else "removed")
            return True

    def schedule(self, actor, token):
        with self._lock:
            self._require(actor)
            self._match(token)
            if self._state not in ("withdrawn", "reprocessing-failed") or not self._context.current:
                raise ValueError("Cannot reprocess")
            self._state = "reprocessing"
            self._log(actor, "reprocessing", "retry")

    def complete(self, token, replacement):
        with self._lock:
            self._match(token)
            if self._state != "reprocessing":
                raise ValueError("No outstanding task")
            if not isinstance(replacement, dict) or validate(replacement, self._context).blockers:
                self._state = "reprocessing-failed"
                self._log("simulation", "reprocessing-failed", "invalid-replacement")
                return False
            self._install(replacement)
            return True

    def history(self, actor):
        with self._lock:
            self._require(actor)
            return {"mockOnly": True, "events": [asdict(e) for e in self._history],
                    "versions": tuple(self._versions),
                    "notices": [{"sequence": e.sequence, "generation": e.generation,
                                 "message": "Withdrawn for review."} for e in self._history
                                if e.action == "withdrawn"]}


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Synthetic fixtures only")
    ledger = Ledger(Worker(Script(encode(example()))).draft())
    ledger.act("mock-a", ledger.view("mock-a")["token"], "accept-simulation", "checked")
    ledger.source_changed(ledger.view("mock-a")["token"], Context(current=()))
    print("Private mock notice", ledger.history("mock-a")["notices"])
