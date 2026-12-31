"""Closed, deterministic integration rehearsal. Never reports a release decision."""
import json
import sys
from corrections import Ledger, Context
from drafts import (AGENDA, PACKET, SCHEMA_PIN, Script, Worker, citations, digest,
                    encode, example)
from jobs import Queue, STAGES
from motions import cases, inputs, resolve, PIN
from validation import validate


def check(ok):
    # Keep controls active even under python -O.
    if not ok:
        raise RuntimeError("Synthetic control failed")


def trace():
    corpus = cases()
    expected = {"scheduled", "decision", "refs", "adoptedMotion", "individualVotes"}
    resolved = traced = total = 0
    for row in corpus:
        item, proposal, records = inputs(row)
        output = resolve(item, proposal, records)
        check(output["events"][0][0] == "scheduled" and output["resultCount"] == 1)
        check(all(output[k] == row["expected"][k] for k in expected - {"scheduled"}))
        resolved += output["decision"] is not None
        for kind, (ref, part, version, authority, start, end) in output["events"]:
            total += 1
            if kind == "scheduled":
                valid = (ref, part, version, authority, start, end) == (
                    item, "agenda", 1, "proposal", 0, len(proposal))
            else:
                valid = any((ref, part, version, authority) == (r.ref, r.part, r.version, r.authority)
                            and r.excerpt and 0 <= start < end <= len(r.excerpt) for r in records)
            traced += bool(valid)
    check(total > 0 and traced == total)
    return dict(cases=len(corpus), dispositions=resolved, held=len(corpus)-resolved,
                eventRangesChecked=traced, eventRangesTotal=total)


def challenge():
    # Use well-formed provider responses wherever possible. Each one gets a fresh cache.
    controls = []
    for field, error in (("approvedAmount", "$400"), ("decisionDate", "2001-01-02"),
                         ("proposedCost", "$400"), ("explanation", "Everyone benefits.")):
        payload = example()
        payload[field][0]["text"] = error
        controls.append((field, payload, "unsupported:" + field))
    for field in ("motion", "spending", "appropriation"):
        invented = example()
        invented[field] = invented["approvedAmount"]
        invented["unknowns"].remove(field)
        controls.append((field, invented, "unsupported:" + field))
    controls.append(("status", dict(example(), stage="rejected"), "stage"))
    mismatch = example()
    mismatch["approvedAmount"][0]["evidence"] = [AGENDA.citation()]
    controls.append(("wrong-source", mismatch, "coverage:approvedAmount"))
    absent = example()
    absent["proposal"][0]["evidence"][0]["spanId"] = "not-a-span"
    controls.append(("missing-span", absent, "citation"))
    caught = []
    for name, payload, code in controls:
        envelope = Worker(Script(encode(payload))).draft()
        check(code == envelope.get("hold") or code in validate(envelope).blockers)
        desk = Ledger(envelope)
        try:
            desk.act("mock-a", desk.view("mock-a")["token"], "accept-simulation", "checked")
        except ValueError as exc:
            check(str(exc) == "Hard block")
            caught.append(name)
    check(len(caught) == len(controls))
    return {"blocked": caught, "seeded": len(controls)}


def lifecycle():
    queue = Queue()
    queue.trigger(["toy-a", "toy-a"], 1)
    lost = queue.claim("toy-a")
    queue = Queue.restart(queue.snapshot())
    queue.tick(5)
    queue.tick()
    while ticket := queue.claim("toy-a"):
        check(queue.finish(ticket))
    check(not queue.finish(lost) and queue.health("toy-a")["fresh"])
    check(len(queue.results) == len(STAGES))
    client = Script(encode(example()))
    worker = Worker(client)
    bundle = worker.draft()
    check(worker.draft() == bundle and len(client.calls) == 1)
    report = validate(bundle)
    check(not report.blockers and not report.warnings)
    refs = list(citations(bundle["draft"]))
    check(all(c in [r.citation() for r in PACKET] for c in refs))
    desk = Ledger(bundle)
    desk.act("mock-a", desk.view("mock-a")["token"], "accept-simulation", "checked")
    queue.tick(6)
    check(not queue.health("toy-a")["fresh"])
    desk.source_changed(desk.view("mock-a")["token"], Context(age=6))
    check(desk.view("mock-a")["state"] == "withdrawn")
    return dict(committedStages=len(queue.results), scriptedCalls=len(client.calls),
                mockClaimsAndStageReferences=len(refs), notices=len(desk.history("mock-b")["notices"]),
                finalState=desk.view("mock-b")["state"])


def run():
    return dict(synthetic=True, assessment="not-evaluated", humanReviews=0, publication=False,
                fixtures=PIN, schema=SCHEMA_PIN, motions=trace(), negativeControls=challenge(),
                draftLifecycle=lifecycle(), mockEvidence=digest([r.body for r in PACKET]))


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("No inputs accepted")
    print(json.dumps(run(), sort_keys=True))
