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
