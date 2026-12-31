"""Independent finite claim contract for the invented repair exercise."""
from dataclasses import dataclass, asdict
import sys
from drafts import (AGENDA, ALLOWED, CHECK, DATE, FIELDS, ITEM, MINUTES, PACKET, SCHEMA_PIN,
                    Script, Worker, digest, encode, example)

# Codepoint offsets into the immutable synthetic version. Data separate from the model reply.
TEXT = {"toy-a1": "Consider a repair contract up to $400.",
        "toy-m1": "Approved as amended, maximum $300.\n2000-01-02"}
RANGES = {"a": ("toy-a1", 0, 38, "agenda"), "m": ("toy-m1", 0, 34, "approved_minutes"),
          "d": ("toy-m1", 35, 45, "approved_minutes")}
RULES = {
    "kind": {"a": "Proposal"},
    "proposal": {"a": TEXT["toy-a1"]},
    "proposedCost": {"a": "$400"},
    "motion": {"m": "Approved as amended, maximum $300."},
    "approvedAmount": {"m": "$300"},
    "decisionDate": {"d": "2000-01-02"},
    "explanation": {"a": TEXT["toy-a1"], "m": "Approved as amended, maximum $300."}
}


@dataclass(frozen=True)
class Context:
    current: tuple = PACKET
    extracted: bool = True
    age: int = 0
    conflict: bool = False


@dataclass(frozen=True)
class Check:
    blockers: tuple
    warnings: tuple
    revision: str
    context: str


def validate(envelope, context=Context()):
    reasons = set()
    snapshot = digest(asdict(context))
    if context.extracted is not True:
        reasons.add("extraction")
    if type(context.age) is not int or not 0 <= context.age < 6:
        reasons.add("stale")
    if context.conflict is not False:
        reasons.add("source-conflict")
    current = context.current
    if (not current or AGENDA not in current or len(set(current)) != len(current)
            or any(record not in ALLOWED for record in current)):
        reasons.add("source-version")
    for record in current:
        if record.span not in RANGES:
            reasons.add("unsupported-record")
            continue
        version, start, end, authority = RANGES[record.span]
        if (record.version != version or record.start != start or record.authority != authority or
                TEXT[version][start:end] != record.body or end > len(TEXT[version])):
            reasons.add("span-integrity")
    draft = envelope.get("draft")
    settings = envelope.get("settings")
    if (envelope.get("status") != "unverified" or not isinstance(settings, dict)
            or not CHECK.is_valid(draft) or draft["itemKey"] != ITEM):
        return Check(tuple(sorted(reasons | {"invalid-draft"})), (), "", snapshot)
    if (settings.get("schema") != SCHEMA_PIN or settings.get("prompt") not in ("toy-1", "toy-2")
            or settings.get("model") not in ("mock-1", "mock-2") or settings.get("provider") != "script"
            or settings.get("outputBytes") != 8192):
        reasons.add("settings")
    key = digest(dict(settings=settings, item=ITEM, evidence=[asdict(r) for r in current]))
    revision = digest([key, draft])
    if envelope.get("key") != key or envelope.get("revision") != revision:
        reasons.add("revision")
    stage = "approved" if MINUTES in current else "unknown"
    if draft["stage"] != stage or draft["stageEvidence"] != ([MINUTES.citation()] if stage == "approved" else None):
        reasons.add("stage")
    if DATE in current and MINUTES not in current:
        reasons.add("orphan-date")
    for field in ("kind", "explanation", *(k for k in FIELDS if k != "stage")):
        claims = [draft[field]] if field == "kind" else draft[field] or []
        allowed = RULES.get(field, {})
        expected = sorted(r.span for r in current if r.span in allowed)
        seen = []
        for claim in claims:
            matches = [r for r in current if claim["evidence"] == [r.citation()]]
            if len(matches) != 1:
                reasons.add("citation:" + field)
                continue
            record = matches[0]
            seen.append(record.span)
            if claim["attributedTo"] is not None or allowed.get(record.span) != claim["text"]:
                reasons.add("unsupported:" + field)
        if sorted(seen) != expected:
            reasons.add("coverage:" + field)
    warnings = ("missing-disposition",) if stage == "unknown" else ()
    return Check(tuple(sorted(reasons)), warnings, revision, snapshot)


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Synthetic fixtures only")
    wrong = example()
    wrong["approvedAmount"][0]["text"] = "$400"
    for value in (example(), wrong):
        report = validate(Worker(Script(encode(value))).draft())
        print("Synthetic check", report.blockers or "awaiting mock review")
