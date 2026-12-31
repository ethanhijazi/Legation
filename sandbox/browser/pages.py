"""Static HTML components over the current synthetic allowlist."""
from html import escape
from urllib.parse import urlencode
from catalog import Absent, query, STATUSES, KINDS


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
    · <a href="/meetings/{r['date']}">Meeting {r['date']}</a>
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

def meetings(rows, date=None):
    groups = {}
    for r in rows:
        groups.setdefault(r["date"],[]).append(r)
    sessions = {"2000-01-05": "Split session", "2000-01-04":"Regular session",
                "2000-01-03":"Special session","2000-01-02":"Regular session"}
    if date is None:
        cards = ""
        for day in sorted(groups, reverse=True):
            cards += f"""<article><small>{sessions[day]}</small>
            <h2><a href="/meetings/{day}">{day}</a></h2>
            <p>{len(groups[day])} covered · {availability(groups[day])}</p></article>"""
        return 200, "Meeting archive", '<h1>Meeting archive</h1><p>Dates group the visible examples only.</p>' + (cards or '<p>No meetings available.</p>')
    if date not in groups:
        raise Absent()
    items = sorted(groups[date], key=lambda r:r["order"])
    parts = '<p>Two parts share this agenda. Part one is silent. Part two records the withdrawal.</p>' if date=="2000-01-05" else ""
    return 200, "Meeting "+date, f"""<a href="/meetings">Meeting archive</a>
    <h1>{date}</h1><div class="eyebrow">{sessions[date]}</div>
    <p>Agenda excerpts available · {availability(items)}</p>{parts}
    <h2>In agenda order</h2>""" + "".join(card(r) for r in items)


def availability(rows):
    return "Minutes incomplete" if any(r["stage"]=="unknown" for r in rows) else "Minutes excerpts available"

def home(rows):
    reasons = {"deferred":"The example records a deferral.",
               "withdrawn":"The item was withdrawn during the example meeting."}
    highlights = ""
    for r in rows:
        if r["stage"] in reasons:
            highlights += f"""<div class="highlight"><h3><a href="/proposals/{r['id']}">{escape(r['title'])}</a></h3>
            <p><b>Why this is highlighted</b><br>{reasons[r['stage']]}</p></div>"""
    return 200, "Home", f"""<section class="intro">
    <div class="eyebrow">Comal County Commissioners Court · Demonstration</div>
    <h1>What was proposed?<br>What happened next?</h1>
    <p>Compare invented agenda wording with the decision recorded in each example.</p>
    <a class="cta" href="/proposals">Explore all proposals →</a></section>
    <p class="flag">{len(rows)} covered examples · Fixed historical simulation · No live updates</p>
    <div class="grid"><section><h2>Recent examples</h2>
    {''.join(card(r) for r in rows[:3]) or '<p>No examples available.</p>'}</section>
    <aside><h2>Highlights</h2><p>Trial rule · All deferred or withdrawn agenda items, newest meeting first.</p>
    {highlights or '<p>None meet this rule.</p>'}
    <h2>Upcoming decisions</h2><p>No future action dates are documented in this exercise.</p></aside></div>"""

def methodology(rows):
    dates = sorted({r["date"] for r in rows})
    coverage = f"{dates[0]} through {dates[-1]}" if dates else "No available dates"
    choices = "".join(f'<option value="{r["id"]}@{r["revision"]}">{escape(r["title"])} · {r["date"]}</option>' for r in rows)
    return 200, "Methodology", f"""<div class="eyebrow">Independent exercise · Synthetic</div>
    <h1>How to read these examples</h1><div class="grid"><section>
    <h2>Scope and limits</h2><p>{len(rows)} visible examples across {len(dates)} invented meeting dates. {coverage}.</p>
    <p>These examples illustrate the Comal County Commissioners Court format. They do not represent actual county actions or complete coverage. No county endorsement or live synchronization is implied.</p>
    <h2>What counts as evidence?</h2><p>Agenda wording shows the request. Only a supported minutes excerpt can establish a decision. A spending ceiling does not show money spent. Missing evidence remains unknown.</p>
    <p>Follow each source number for the invented section and version. Local examples have no official document links. A missing or superseded source can remove an item from view.</p>
    <h2>Who checks the wording?</h2><p>Four examples were selected in advance. A scripted response simulates a draft for one more item. Local reviewers can rehearse checks and corrections. No live AI, human verification of official records, public votes or popularity ranking is involved.</p>
    <h2>Highlights and corrections</h2><p>The trial rule shows every deferred or withdrawn agenda item by meeting date. A reviewer retraction is different. It hides earlier details until a replacement is checked.</p></section>
    <aside><h2>Flag an example</h2><p>Practice only. A category and example revision remain in this private session until the server stops. No contact details, free text, emails or public comments.</p>
    <form action="/flag" method="post">
    <label>Example<select name="record">{choices}</select></label>
    <label>Issue category<select name="issue"><option value="amount">Amount</option><option value="stage">Stage</option><option value="citation">Citation</option></select></label>
    <button>Send private practice flag</button></form></aside></div>"""
