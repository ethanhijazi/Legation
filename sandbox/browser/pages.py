"""Static HTML components over the current synthetic allowlist."""
from html import escape
from urllib.parse import urlencode
from catalog import query, STATUSES, KINDS


def card(row):
    return f"""<article><small>{row['date']} · {row['kind']} · Item {row['order']}</small>
    <h2><a href="/proposals/{row['id']}">{escape(row['title'])}</a></h2>
    <p>{escape(row['original'])}</p><span class="badge">{row['stage'].capitalize()}</span>
    {' · Correction recorded' if row['corrected'] else ''}</article>"""


def directory(rows, notices, params):
    mode = params.pop("state","")
    if mode=="error":
        return 503,"Directory unavailable",'<h1>Directory unavailable</h1><p>Simulated error. No results shown.</p><a href="/proposals">Retry directory</a>'
    if mode not in ("","stale","empty"):
        raise ValueError()
    result = query([] if mode=="empty" else rows, notices, params)
    if "items" not in result:
        raise ValueError()
    number = int(params.get("page") or 1)

    def options(key, values):
        return "".join(f'<option value="{v}"'+(" selected" if params.get(key)==v else "")+
                       f'>{v.capitalize()}</option>' for v in values)

    def link(n,label):
        url = urlencode({**params,"page":n,**({"state":mode} if mode else {})})
        return f'<a href="/proposals?{escape(url)}">{label}</a>'

    controls = f"""<form class="filters" action="/proposals">
    <label>Search titles<input name="q" maxlength="80" value="{escape(params.get('q',''))}"></label>
    <label>Stage<select name="status"><option value="">Any stage</option>{options("status",STATUSES)}</select></label>
    <label>Item type<select name="kind"><option value="">Any type</option>{options("kind",KINDS)}</select></label>
    <label>From<input type="date" name="from" value="{params.get('from','')}"></label>
    <label>Through<input type="date" name="to" value="{params.get('to','')}"></label>
    <button>Apply filters</button><a href="/proposals">Clear filters</a></form>"""
    count = result["total"]
    pages = max(1,(count+1)//2)
    if number>pages:
        raise ValueError()
    results = "".join(card(r) for r in result["items"]) or '<p class="flag">No matching covered items. Try clearing the filters.</p>'
    alert = '<p class="flag">Updates delayed · simulated stale coverage</p>' if mode=="stale" else ""
    return 200,"All proposals",f"""<div class="eyebrow">Comal County · Reader rehearsal</div>
    <h1>All proposals</h1><p>Invented agenda items only. Routine and discussion items are included.</p>
    {alert}{controls}<p>{count} covered items · Page {number} of {pages}</p>{results}
    <nav aria-label="Results">{link(number-1,"Previous") if number>1 else ""}
    {link(number+1,"Next") if number<pages else ""}</nav>"""

def detail(rows, notices, slug):
    record = query(rows, notices, {"id": slug})
    if "notice" in record:
        return 410,"Withdrawn",'<h1>Withdrawn for review.</h1><p>Earlier details are unavailable.</p><a href="/proposals">Back to directory</a>'
    r = record
    def cite(text):
        for i, (section, quote) in enumerate(r["evidence"],1):
            if text in quote:
                return f'{escape(text)} <a href="#source-{i}">Source {i}</a>'
        raise ValueError("Missing synthetic reference")
    evidence = "".join(f'<li id="source-{i}" tabindex="-1"><b>Section {escape(section)} · v1</b><p>{escape(text)}</p></li>'
                       for i,(section,text) in enumerate(r["evidence"],1))
    explanation = "".join(f"<p>{cite(text)}</p>" for text in r["explanation"])
    decision = cite(r["explanation"][-1]) if r["stage"]!="unknown" else "No confirmed decision in the available example."
    motion = cite(r["motion"]) if r["motion"] else "Exact motion unavailable."
    votes = " ".join(cite(v) for v in r["votes"]) or "No vote details supplied."
    notice = '<p class="flag">Corrected after withdrawal. Previous details remain hidden.</p>' if r["corrected"] else ""
    return 200, r["title"], f"""<a href="/proposals">All proposals</a>
    <h1>{escape(r['title'])}</h1>
    <div class="eyebrow">{r['kind']} · {r['stage']} · Revision {r['revision']}</div>{notice}
    <div class="grid"><section><h2>What the record says</h2>{explanation}
    <h2>Decision timeline</h2>
    <ol class="timeline"><li><b>Scheduled · {r['date']}</b><p>{cite(r['original'])}</p></li>
    <li><b>Decision · {r['stage']}</b><p>{decision}</p></li>
    <li><b>Motion and votes</b><p>{motion}</p><p>{votes}</p></li>
    <li><b>Implementation</b><p>Effective date and spending are unknown.</p></li></ol>
    <h2>Original wording</h2><blockquote>{cite(r['original'])}</blockquote></section>
    <aside><h2>Evidence</h2><p>Invented excerpts only. Version numbers identify local examples.</p>
    <ol>{evidence}</ol></aside></div>"""
