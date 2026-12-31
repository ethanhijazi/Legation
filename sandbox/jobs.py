"""Single-threaded logical clock and replayable synthetic work queue. No workers or I/O."""
from dataclasses import dataclass, field
from hashlib import sha256
import json
import sys

STAGES = ("discover", "fetch", "extract", "normalize", "reconcile")


@dataclass(frozen=True)
class Ticket:
    item: str
    revision: int
    stage: str
    fence: int
    instance: object = field(repr=False)


class Queue:
    def __init__(self, concurrency=2, retries=2, batch=4):
        if not (1 <= concurrency <= 4 and 0 <= retries <= 4 and 1 <= batch <= 8):
            raise ValueError("Unsafe limits")
        self.concurrency, self.retries, self.batch = concurrency, retries, batch
        self._instance = object()
        self.now = self.fence = 0
        self.jobs, self.results, self.history = {}, {}, []

    def snapshot(self):
        state = {k: v for k, v in vars(self).items() if k != "_instance"}
        body = json.dumps(state, sort_keys=True)
        return json.dumps(["toy-queue-v1", sha256(body.encode()).hexdigest(), body])

    @classmethod
    def restart(cls, checkpoint):
        # Test-only simulation of restoring our own trusted committed state.
        # Detect accidental corruption, not maliciously replaced checkpoints.
        format_id, checksum, body = json.loads(checkpoint)
        if format_id != "toy-queue-v1" or not isinstance(body, str) or sha256(body.encode()).hexdigest() != checksum:
            raise ValueError("Damaged or unsupported snapshot")
        q = cls()
        state = json.loads(body)
        if set(state) != set(vars(q)) - {"_instance"}:
            raise ValueError("Invalid state")
        q.__dict__.update(state)
        return q

    def trigger(self, items, revision):
        if not items or len(items) > self.batch or type(revision) is not int or revision < 1:
            raise ValueError("Unbounded request")
        if any(item not in ("toy-a", "toy-b", "toy-c", "toy-d") for item in items):
            raise ValueError("Not a fixture")
        for item in items:
            if item in self.jobs and self.jobs[item]["revision"] >= revision:
                continue
            self.jobs[item] = dict(revision=revision, stage=STAGES[0], state="ready",
                                   attempts=0, due=self.now, fetch=None, last=None)

    def tick(self, ticks=1):
        if type(ticks) is not int or ticks < 1:
            raise ValueError("Clock must advance")
        self.now += ticks
        for item, job in self.jobs.items():
            if job["state"] == "running" and self.now >= job["expires"]:
                self._fail(item, job, "lease expired")

    def claim(self, item):
        job = self.jobs[item]
        if (job["state"] != "ready" or job["due"] > self.now or
                sum(x["state"] == "running" for x in self.jobs.values()) >= self.concurrency):
            return None
        self.fence += 1
        job.update(state="running", fence=self.fence, expires=self.now + 5,
                   attempts=job["attempts"]+1, last=self.now)
        return Ticket(item, job["revision"], job["stage"], self.fence, self._instance)

    def _fail(self, item, job, reason):
        failed_at = job["expires"] if reason == "lease expired" else self.now
        if reason not in ("timeout", "rate limit", "lease expired", "source policy blocked"):
            reason = "unclassified failure"
        self.history.append([failed_at, item, job["revision"], job["stage"], reason])
        if job["attempts"] > self.retries or reason not in ("timeout", "rate limit", "lease expired"):
            job["state"] = "failed"
        else:
            job.update(state="ready", due=failed_at + 2 ** (job["attempts"] - 1))

    def finish(self, ticket, outcome="ok"):
        if not isinstance(ticket, Ticket) or ticket.instance is not self._instance:
            return False
        job = self.jobs.get(ticket.item)
        if not job or job["state"] != "running" or (
                ticket.revision, ticket.stage, ticket.fence) != (
                job["revision"], job["stage"], job["fence"]):
            return False
        if outcome != "ok":
            self._fail(ticket.item, job, outcome)
            return False
        # One simulated atomic commit. Enabling the next stage is part of the same snapshot.
        key = f"{ticket.item}/{ticket.revision}/{ticket.stage}"
        if key in self.results:
            raise RuntimeError("Duplicate result")
        self.results[key] = self.now
        if ticket.stage == "fetch":
            job["fetch"] = self.now
        index = STAGES.index(ticket.stage) + 1
        if index == len(STAGES):
            job.update(state="complete")
        else:
            job.update(state="ready", stage=STAGES[index], attempts=0, due=self.now)
        return True

    def retry(self, item):
        job = self.jobs[item]
        if job["state"] != "failed" or next(x[-1] for x in reversed(self.history)
                if x[1] == item) not in ("timeout", "rate limit", "lease expired"):
            return False
        job.update(state="ready", attempts=0, due=self.now)
        return True

    def health(self, item):
        job = self.jobs[item]
        return {"lastAttempt": job["last"], "lastFetch": job["fetch"],
                "alert": job["state"] == "failed", "stage": job["stage"],
                "fresh": job["state"] == "complete" and self.now - job["fetch"] < 6}


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Synthetic fixtures only")
    q = Queue()
    q.trigger(["toy-a"], 1)
    q.finish(q.claim("toy-a"))
    for delay in (1, 2, 4):
        q.finish(q.claim("toy-a"), "timeout")
        q.tick(delay)
    print("Synthetic outage", q.health("toy-a"))
    q.retry("toy-a")
    while ticket := q.claim("toy-a"):
        q.finish(ticket)
    print("Synthetic recovery", q.health("toy-a"))
