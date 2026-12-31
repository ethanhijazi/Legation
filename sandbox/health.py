"""No notifications or real spend. One abstract unit per attempted scripted response."""
from threading import Lock
import sys
from drafts import Worker, Script, encode, example
from jobs import Queue


class Meter:
    def __init__(self, client, ceiling):
        if type(ceiling) is not int or not 1 <= ceiling <= 5:
            raise ValueError("Invalid simulation ceiling")
        self.ceiling = ceiling
        self._client = client
        self._lock = Lock()
        self.events = []

    def generate(self, request, output_limit):
        with self._lock:
            if len(self.events) >= self.ceiling:
                raise OSError("Simulation budget exhausted")
            # Charge before the mock call. A timeout does not prove the work did not run.
            event = dict(sequence=len(self.events)+1, requestBytes=len(request),
                         limit=output_limit, receivedBytes=0, result="interrupted")
            self.events.append(event)
        reply = self._client.generate(request, output_limit)
        if type(reply) is bytes:
            with self._lock:
                event.update(receivedBytes=len(reply), result="returned")
        return reply


class Monitor:
    def __init__(self, queue, meter, wait=3):
        if type(wait) is not int or wait < 1:
            raise ValueError("Invalid wait")
        self.queue = queue
        self.meter = meter
        self.wait = wait
        self._workers = {}
        self.paused = False
        self._review = {}

    def claim(self, item):
        if not self.paused:
            return self.queue.claim(item)

    def draft(self, item):
        q = self.queue
        if self.paused or not q.health(item)["fresh"]:
            return {"hold": "paused-or-stale"}
        scope = (item, q.jobs[item]["revision"])
        worker = self._workers.setdefault(scope, Worker(self.meter))
        result = worker.draft()
        if "revision" in result:
            self._review.setdefault((item, q.jobs[item]["revision"], result["revision"]), q.now)
        return result

    def reviewed(self, item, revision, bundle_revision):
        return self._review.pop((item, revision, bundle_revision), None) is not None

    def report(self):
        q = self.queue
        alerts = set()
        metrics = []
        if self.paused:
            alerts.add("paused")
        if len(self.meter.events) >= self.meter.ceiling:
            alerts.add("budget")
        for item, job in sorted(q.jobs.items()):
            health = q.health(item)
            metrics.append(health)
            if health["alert"]:
                alerts.add("source-outage" if job["stage"] in ("discover", "fetch") else "stage-failed")
            if job["state"] == "complete" and not health["fresh"]:
                alerts.add("stale")
            if job["state"] == "running" and q.now-job["last"] >= self.wait:
                alerts.add("slow-worker")
            if job["state"] == "ready" and q.now-job["due"] >= self.wait:
                alerts.add("backlog")
            if sum(entry[1:3] == [item, job["revision"]] for entry in q.history) >= 2:
                alerts.add("repeated-errors")
        oldest = max((q.now-t for t in self._review.values()), default=0)
        if oldest >= self.wait:
            alerts.add("review-delay")
        return dict(synthetic=True, alerts=sorted(alerts), sources=metrics,
                    attempts=len(self.meter.events), ceiling=self.meter.ceiling,
                    pending=len(self._review), oldestWait=oldest, publication=False)


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Synthetic fixtures only")
    queue = Queue(retries=0)
    monitor = Monitor(queue, Meter(Script(encode(example())), 1))
    queue.trigger(["toy-a", "toy-b"], 1)
    queue.finish(monitor.claim("toy-a"), "timeout")
    while ticket := monitor.claim("toy-b"):
        queue.finish(ticket)
    monitor.draft("toy-b")
    print("Synthetic health", monitor.report())
