"""In-memory mock reviewer actions. No HTTP route or publish transition."""
from dataclasses import dataclass, asdict
import json
import sys
from threading import RLock
from drafts import Script, Worker, encode, example
from validation import Context, validate, TEXT, RANGES


@dataclass(frozen=True)
class Event:
    sequence: int
    generation: int
    revision: str
    context: str
    actor: str
    action: str
    reason: str


REASONS = {"accept-simulation": ("checked", "acknowledge-gap"),
           "reject": ("unsupported", "wording"),
           "request-rewrite": ("clarity", "missing-source")}


class Desk:
    def __init__(self, bundle, context=Context()):
        self._lock = RLock()
        self._members = {"mock-a", "mock-b"}
        self._versions = []
        self._history = []
        self._context = context
        self._install(bundle)

    def _install(self, bundle):
        # Reject malformed replacements before touching the displayed revision.
        # A first failed response gets a redacted, blocked placeholder.
        try:
            if type(bundle) is not dict:
                raise ValueError("Invalid response")
            saved = encode(bundle)
            if len(saved) > 16384 or "invalid-draft" in validate(json.loads(saved), self._context).blockers:
                raise ValueError("Invalid response")
        except (TypeError, ValueError, RecursionError):
            if self._versions:
                self._log("simulation", "rewrite-failed", "invalid-response")
                return False
            saved = encode({"hold": "invalid-response"})
        self._versions.append(saved)
        self._state = "pending"
        self._log("simulation", "queued", "new-generation")
        return True

    def _require(self, actor):
        if actor not in self._members:
            raise PermissionError("Not a simulated reviewer")

    def _report(self):
        return validate(json.loads(self._versions[-1]), self._context)

    def _log(self, actor, action, reason):
        report = self._report()
        self._history.append(Event(len(self._history)+1, len(self._versions),
                                   report.revision, report.context, actor, action, reason))

    def _token(self):
        return (len(self._versions), len(self._history), self._history[-1].revision,
                self._history[-1].context)

    def view(self, actor):
        with self._lock:
            self._require(actor)
            draft = json.loads(self._versions[-1]).get("draft", {})
            old = json.loads(self._versions[-2]).get("draft", {}) if len(self._versions)>1 else {}
            sources = {}
            for record in self._context.current:
                if record.span in RANGES:
                    version, start, end, _ = RANGES[record.span]
                    if record.version == version:
                        sources[record.span] = TEXT[version][start:end]
            return dict(token=self._token(), state=self._state, draft=draft, evidence=sources,
                        changed=sorted(k for k in draft.keys() | old.keys() if draft.get(k)!=old.get(k)),
                        report=asdict(self._report()), history=tuple(self._history))

    def act(self, actor, token, action, reason):
        with self._lock:
            self._require(actor)
            if self._token()!=token or self._state!="pending":
                raise ValueError("Stale request")
            if reason not in REASONS.get(action, ()):
                raise ValueError("Invalid review action")
            report = self._report()
            if action == "accept-simulation":
                if report.blockers or report.context!=token[3] or report.revision!=token[2]:
                    raise ValueError("Hard block")
                if bool(report.warnings) != (reason == "acknowledge-gap"):
                    raise ValueError("Review the warning")
            self._state = action
            self._log(actor, action, reason)

    def regenerate(self, token, bundle):
        with self._lock:
            if token != self._token() or self._state != "request-rewrite":
                raise ValueError("No matching rewrite")
            return self._install(bundle)

    def revoke(self, actor):
        with self._lock:
            self._members.discard(actor)


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Synthetic fixtures only")
    desk = Desk(Worker(Script(encode(example()))).draft())
    desk.act("mock-a", desk.view("mock-a")["token"], "accept-simulation", "checked")
    print("Private mock history", [event.action for event in desk.view("mock-a")["history"]])
