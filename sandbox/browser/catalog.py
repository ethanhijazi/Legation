"""Allowlisted synthetic reader data, assembled anew under the server lock."""
from datetime import date
import re
from motions import cases, supplemental
from projection import project


class Absent(Exception):
    pass


# Explicit reader-only examples. Nothing else in the case packet is visible.
SEEDS = (
    ("access", "split-second", "2000-01-05", 1, "Action", "Access request"),
    ("routine", "supplement-consent-included", "2000-01-04", 1, "Consent", "Routine repair A"),
    ("delay", "deferred", "2000-01-04", 2, "Action", "Access schedule"),
    ("sample", "agenda-only", "2000-01-03", 1, "Discussion", "Sample contract discussion"),
)
STATUSES = ("approved","withdrawn","deferred","unknown")
KINDS = ("Action","Discussion","Consent")


def row(slug, day, order, kind, title, draft, sources, revision=1, corrected=False):
    return dict(synthetic=True, id=slug, date=day, order=order, kind=kind, title=title,
                stage=draft["stage"], original=draft["proposal"][0]["text"],
                explanation=[c["text"] for c in draft["explanation"]],
                motion=draft["motion"][0]["text"] if draft["motion"] else None,
                votes=[c["text"] for c in draft["votes"] or []], evidence=sources,
                revision=revision, corrected=corrected)


def fixtures():
    rows = []
    examples = {c["id"]: c for c in cases()+supplemental()}
    for slug, name, day, order, kind, title in SEEDS:
        result = project(examples[name])
        sources = [(s["document"].split("/")[-2],s["quote"]) for s in result["index"].values()]
        rows.append(row(slug,day,order,kind,title,result["example"],sources))
    return rows


STATIC = fixtures()


def snapshot(lab):
    rows = list(STATIC)
    view = lab.book.view("mock-a")
    log = view["history"]
    event = log[-1]
    notices = sum(e.action=="withdrawn" for e in log)
    if (view["state"] == event.action == "accept-simulation" and
            not view["report"]["blockers"] and event.revision == view["report"]["revision"]
            and event.context == view["report"]["context"]):
        sources = [(name,view["evidence"][key]) for key,name in
                   (("a","agenda"),("m","minutes"),("d","decision date")) if key in view["evidence"]]
        rows.append(row("repair","2000-01-02",1,"Action","Repair contract",
                        view["draft"], sources,event.generation, bool(notices)))
    return rows, notices


def query(rows, notices, params):
    if "id" in params:
        if len(params)!=1:
            raise ValueError()
        for r in rows:
            if r["id"]==params["id"]:
                return r
        if params["id"]=="repair" and notices:
            return dict(synthetic=True, notice="Withdrawn for review.")
        raise Absent()
    if set(params)-{"q","from","to","status","kind","page"}:
        raise ValueError()
    term = params.get("q","").strip().casefold()
    status, kind, page = (params.get(k,"") for k in ("status","kind","page"))
    if len(term)>80 or status and status not in STATUSES or kind and kind not in KINDS:
        raise ValueError()
    dates = [params.get(k) or default for k,default in (("from","0001-01-01"),("to","9999-12-31"))]
    for value in dates:
        if date.fromisoformat(value).isoformat()!=value:
            raise ValueError()
    if dates[0]>dates[1] or not re.fullmatch("[1-9][0-9]?",page or "1"):
        raise ValueError()
    matches = [r for r in rows if dates[0]<=r["date"]<=dates[1]
               and (not status or status==r["stage"]) and (not kind or kind==r["kind"])
               and term in (r["title"]+" "+r["original"]).casefold()]
    first = (int(page or 1)-1)*2
    return dict(synthetic=True, total=len(matches), items=matches[first:first+2])
