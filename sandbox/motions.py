"""Finite, invented vocabulary for exercising resolution policy. No record adapter."""
from dataclasses import dataclass
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

FIXTURE = Path(__file__).resolve().parents[1] / "docs/planning/review-cases.json"
PIN = "f7a67f2313b5b85449221649cc2386b9431cce61ca16d917f90df3faf675cc6d"


def cases():
    body = FIXTURE.read_bytes()
    if sha256(body).hexdigest() != PIN:
        raise ValueError("Review any fixture change before running")
    return json.loads(body)["cases"]


@dataclass(frozen=True)
class Fragment:
    item: str
    part: str
    ref: str
    authority: str
    excerpt: str | None
    version: int = 1

    def span(self, phrase):
        start = self.excerpt.index(phrase)
        return (self.ref, self.part, self.version, self.authority, start, start + len(phrase))


def inputs(case):
    key = "toy/" + case["id"] + "/1"
    return key, case["proposal"], [Fragment(key, **r) for r in case["records"]]


# Inventory is derived from source fragments only. A silent part must still be
# present, so dropping one side of a conflict cannot make a decision appear valid.
def inventory():
    index = {}
    for case in cases():
        key, proposal, rows = inputs(case)
        index[key] = (proposal, {row.ref: row for row in rows})
    return index


INDEX = inventory()

STATES = {
    "Item deferred.": "deferred", "Tabled until the next meeting.": "deferred",
    "Item withdrawn.": "withdrawn", "Item rejected.": "rejected",
    "No action was taken.": "no_action", "Item approved.": "approved",
}
AMEND = "Amend the cap to $300. Amendment carried."
FINAL = "Motion approved as amended with a $300 cap."


def resolve(item, proposal, records):
    if item not in INDEX or INDEX[item][0] != proposal:
        raise ValueError("Synthetic identity required")
    if len({r.ref for r in records}) != len(records):
        raise ValueError("Duplicate evidence")
    events = [("scheduled", (item, "agenda", 1, "proposal", 0, len(proposal)))]
    refs, finals, issues, votes = [], [], [], []
    expected = INDEX[item][1]
    if expected.keys() != {r.ref for r in records}:
        issues.append("incomplete source inventory")
    motion = tally = amendment = None
    for r in records:
        if type(r.version) is not int or r != expected.get(r.ref):
            issues.append("identity")
            continue
        if r.authority == "silent" and r.excerpt is None:
            continue
        refs.append(r.ref)
        text = r.excerpt
        if not text or r.authority != "approved_minutes":
            issues.append("authority")
            continue
        reason = None
        if text in STATES:
            state = STATES[text]
        elif text in (AMEND, "Amendment carried."):
            state = "amended"
            if amendment:
                issues.append("multiple amendments")
            amendment = r
        elif text == FINAL:
            if not amendment or amendment.excerpt != AMEND or amendment.part != r.part or amendment.version != r.version:
                issues.append("amendment linkage")
            state, motion = "approved", text
        elif text == "Lee present. Motion to authorize repair A passed 3–1.":
            state, motion, tally = "approved", text.split(". ", 1)[1], (3, 1)
            events.append(("tally", r.span("3–1")))
        elif re.fullmatch(r"Repair A approved\.(?: (?:Lee|Kim) voted (?:yes|no|abstain)\.)*", text):
            state, motion = "approved", "Repair A approved."
            for m in re.finditer(r"(Lee|Kim) voted (yes|no|abstain)\.", text):
                votes.append({"name": m[1], "vote": m[2]})
                events.append(("vote", r.span(m[0])))
        else:
            state, reason = "unresolved", "unsupported or ambiguous"
        events.append((state, r.span(text)))
        if reason:
            issues.append(reason)
        elif state != "amended":
            finals.append(state)
    if len(finals) != 1:
        issues.append("conflicting or repeated decisions" if finals else "no final decision")
    if amendment and motion != FINAL:
        issues.append("missing amended disposition")
    if len({v["name"] for v in votes}) != len(votes):
        issues.append("repeated voter")
    return dict(item=item, proposal=proposal, resultCount=1, refs=refs, events=events,
                issues=issues, decision=None if issues else finals[0],
                adoptedMotion=None if issues else motion, tally=None if issues else tally,
                individualVotes=None if issues else votes or None)


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Synthetic fixtures only")
    results = [resolve(*inputs(case)) for case in cases()]
    print(json.dumps({"synthetic": True, "items": len(results),
                      "unresolved": sum(bool(x["issues"]) for x in results)}))
