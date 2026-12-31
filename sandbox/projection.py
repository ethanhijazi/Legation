"""Check representability of #12 fixture events in the #14 structural contract.

No model or integration. A schema-valid example remains a private exercise.
"""
import sys
from drafts import CHECK, FIELDS, SCHEMA, citations, digest
from motions import cases, inputs, resolve


def project(case):
    item, proposal, records = inputs(case)
    outcome = resolve(item, proposal, records)
    stage = outcome["decision"] or "unknown"
    if stage not in SCHEMA["properties"]["stage"]["enum"]:
        return {"hold": "unrepresentable-stage", "stage": stage}
    excerpts = {item: proposal, **{r.ref: r.excerpt for r in records}}
    index = {}

    def quote(span, phrase=None):
        ref, part, version, authority, start, end = span
        text = excerpts[ref]
        if not text or not 0 <= start < end <= len(text):
            raise ValueError("Broken fixture span")
        if phrase is not None:
            start = text.index(phrase, start, end)
            end = start + len(phrase)
        document = f"{item}/{part}/v{version}"
        span_id = digest([document, ref, start, end, text])
        index[span_id] = dict(document=document, ref=ref, start=start, end=end,
                              authority=authority, quote=text[start:end])
        return {"text": text[start:end], "attributedTo": None,
                "evidence": [{"documentVersionId": document, "spanId": span_id}]}

    scheduled = quote(outcome["events"][0][1])
    draft = dict.fromkeys(FIELDS)
    draft.update(schema="legation-summary-v1", itemKey=item, stage=stage, stageEvidence=None,
                 kind={**scheduled, "text": "Agenda item"}, proposal=[scheduled],
                 explanation=[scheduled])
    if stage != "unknown":
        eligible = [(kind, span) for kind, span in outcome["events"] if span[3]=="approved_minutes"]
        final, = [span for kind, span in eligible if kind == stage]
        disposition = quote(final)
        draft["stageEvidence"] = disposition["evidence"]
        draft["explanation"].append(disposition)
        if outcome["adoptedMotion"]:
            draft["motion"] = [quote(final, outcome["adoptedMotion"])]
        amendments = [quote(span) for kind, span in eligible if kind == "amended"]
        if amendments:
            draft["change"] = amendments
        votes = [quote(span) for kind, span in eligible if kind in ("vote", "tally")]
        if votes:
            draft["votes"] = votes
    draft["unknowns"] = [k for k in FIELDS if draft[k] in (None, "unknown")]
    CHECK.validate(draft)
    return {"example": draft, "index": index, "reviewRequired": True}


def sweep():
    represented = unresolved = references = 0
    gaps = []
    for case in cases():
        projection = project(case)
        if "hold" in projection:
            gaps.append(projection["stage"])
            continue
        draft = projection["example"]
        represented += 1
        unresolved += draft["stage"] == "unknown"
        for ref in citations(draft):
            entry = projection["index"][ref["spanId"]]
            if entry["document"] != ref["documentVersionId"]:
                raise ValueError("Citation crossed versions")
            references += 1
    return dict(synthetic=True, structurallyRepresented=represented, unknownStage=unresolved,
                unsupported=gaps, references=references)


if __name__ == "__main__":
    if len(sys.argv) != 1:
        raise SystemExit("Synthetic fixtures only")
    print(sweep())
