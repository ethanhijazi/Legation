"""Run only on the operator's own loopback interface. No persistence."""
import getpass
from html import escape
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import secrets
import sys
from threading import RLock
from urllib.parse import parse_qsl, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from pages import directory, detail, meetings, home, methodology
from catalog import snapshot, query, Absent
from corrections import Ledger, Context
from drafts import AGENDA, PACKET, Worker, Script, digest, encode, example

CSS = Path(__file__).with_name("style.css").read_text()
ACTOR = "mock-a"


def make_draft(records=PACKET, wrong=False):
    sample = example(records)
    if wrong:
        sample["approvedAmount"][0]["text"] = "maximum $999"
    return Worker(Script(encode(sample))).draft(records)


class Lab:
    def __init__(self, phrase):
        self.phrase = phrase
        self.flags = set()
        self.session = None
        self.attempts = 0
        self.lock = RLock()
        self.records = PACKET
        self.book = Ledger(make_draft(wrong=True))

    def action(self, form):
        view = self.book.view(ACTOR)
        token = view["token"]
        if set(form) != {"ticket", "action"} or form["ticket"] != digest(token):
            raise ValueError("stale")
        action = form["action"]
        if action == "withdraw":
            self.book.withdraw(ACTOR, token, "source-error")
        elif action == "missing" and view["state"]=="accept-simulation" and self.records==PACKET:
            self.book.source_changed(token, Context(current=(AGENDA,)))
            self.records = (AGENDA,)
        elif action == "correct":
            self.book.schedule(ACTOR, token)
            self.book.complete(self.book.view(ACTOR)["token"], make_draft(self.records))
        elif action == "rewrite":
            self.book.act(ACTOR, token, "request-rewrite", "clarity")
            self.book.regenerate(self.book.view(ACTOR)["token"], make_draft(self.records))
        elif action == "accept":
            reason = "acknowledge-gap" if view["report"]["warnings"] else "checked"
            self.book.act(ACTOR, token, "accept-simulation", reason)
        elif action == "reject":
            self.book.act(ACTOR, token, "reject", "unsupported")
        else:
            raise ValueError("invalid")


def review_page(lab):
    view = lab.book.view(ACTOR)
    draft, report = view["draft"], view["report"]
    issues = list(report["blockers"]) + list(report["warnings"])
    hints = {"unsupported:approvedAmount": "Blocked · The approved ceiling differs from the minutes.",
             "missing-disposition": "missing-disposition · No decision record. Acknowledge this gap.",
             "source-version": "The source changed. Review a new version."}
    label = " · ".join(hints.get(issue,issue) for issue in issues) or "Checks complete. Inspect the evidence before deciding."
    names = {"proposal":"Request", "proposedCost":"Proposed ceiling",
             "approvedAmount":"Approved ceiling", "decisionDate":"Decision date"}
    fields = sorted(names,key=lambda k: "unsupported:"+k not in issues)
    comparison = ""
    for field in fields:
        for claim in draft.get(field) or []:
            key = claim["evidence"][0]["spanId"]
            version = escape(claim["evidence"][0]["documentVersionId"])
            comparison += f"""<article><small>{names[field]} · {version} · § {escape(key)}</small>
            <h3>{escape(claim['text'])}</h3><blockquote>{escape(view['evidence'].get(key,'Source unavailable · prior draft only'))}</blockquote></article>"""
    buttons = ""
    if view["state"] == "pending":
        if not report["blockers"]:
            buttons += '<button name="action" value="accept">' + ("Acknowledge gap and accept" if report["warnings"] else "Accept simulation") + "</button>"
        buttons += """<button name="action" value="rewrite">Request rewrite · clarity</button>
        <button class="light" name="action" value="reject">Reject · unsupported</button>"""
    elif view["state"] == "accept-simulation":
        buttons = '<button name="action" value="withdraw">Withdraw · source error</button>'
        if lab.records == PACKET:
            buttons += '<button name="action" value="missing">Simulate missing minutes</button>'
    elif view["state"] in ("withdrawn","reprocessing-failed"):
        buttons = '<button name="action" value="correct">Prepare correction</button>'
    flags = "".join(f"<li>{escape(key)} · {issue}</li>" for key,issue in sorted(lab.flags))
    history = "".join(f"<li>{e.action} · {e.reason} · {e.actor}</li>" for e in view["history"])
    return f"""<div class="eyebrow">Private queue · generation {view['token'][0]}</div>
    <h1>Repair contract</h1><p class="flag">{escape(view['state'])} · {escape(label)}</p>
    <div class="grid"><section><h2>Draft &amp; evidence</h2>{comparison}
    <p>Unknown fields · {escape(', '.join(draft['unknowns']))}</p></section>
    <aside><h2>Decision</h2><p>Private note · Verify the ceiling, not spending.</p>
    <form method="post" action="/review/action"><input type="hidden" name="ticket" value="{digest(view['token'])}">{buttons}</form>
    <h3>Changed fields</h3><p>{escape(', '.join(view['changed']) or 'None') if view['token'][0]>1 else 'First draft'}</p>
    <h3>Private practice flags</h3><ul>{flags}</ul>
    <h3>History</h3><ol>{history}</ol>
    <form method="post" action="/review/logout"><button class="light">End session</button></form></aside></div>"""


def shell(title, body, nonce, path):
    links = [("/","Home"),("/proposals","All proposals"),("/meetings","Meetings"),("/methodology","Methodology"),("/review","Reviewer")]
    nav = "".join(f'<a href="{href}"' + (' aria-current="page"' if href==path.split("?")[0] else '') +
                  f'>{label}</a>' for href,label in links)
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Synthetic · {escape(title)} · Legation</title><style nonce="{nonce}">{CSS}</style></head>
    <body><a class="skip" href="#content">Skip to content</a>
    <div class="banner">SYNTHETIC · Private rehearsal</div>
    <header><div class="wrap"><a class="brand" href="/">Legation</a><nav>{nav}</nav></div></header>
    <main class="wrap" id="content" tabindex="-1">{body}</main>
    <footer><div class="wrap">Synthetic Comal County exercise · No official records or publication</div></footer>
    <script nonce="{nonce}">
    const updates = new BroadcastChannel("synthetic-refresh");
    if(location.pathname==="/review") updates.postMessage("refresh");
    if(location.pathname==="/signed-out") updates.postMessage("clear-session");
    updates.onmessage=e=>{{
      if(location.pathname==="/signed-out" || (location.pathname==="/review" && e.data!=="clear-session"))return;
      document.body.replaceChildren();location.reload()
    }};
    addEventListener("pagehide",()=>document.body.replaceChildren());
    addEventListener("pageshow",e=>{{if(e.persisted) location.reload()}});
    </script></body></html>"""


def parse(raw):
    pairs = parse_qsl(raw, strict_parsing=True, max_num_fields=8, errors="strict",keep_blank_values=True)
    if len(pairs)!=len(dict(pairs)):
        raise ValueError()
    return dict(pairs)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_error(self, code, *args, **kwargs):
        self.page(code, "Unavailable")

    def page(self, status, title, body="", redirect=None, cookie=None, data=None):
        nonce = secrets.token_hex(16)
        payload = encode(data) if data is not None else shell(title, body or f"<h1>{escape(title)}</h1>", nonce, self.path).encode()
        self.send_response(status)
        for k,v in {
            "Cache-Control":"private, no-store, max-age=0", "Referrer-Policy":"same-origin",
            "X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow",
            "Content-Type":"application/json" if data is not None else "text/html; charset=utf-8","Content-Length":str(len(payload)),
            "Content-Security-Policy":f"default-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; style-src 'nonce-{nonce}'; script-src 'nonce-{nonce}'"
        }.items():
            self.send_header(k,v)
        if redirect:
            self.send_header("Location",redirect)
        if cookie is not None:
            self.send_header("Set-Cookie",f"lab={cookie}; HttpOnly; SameSite=Strict; Path=/review" +
                             ("" if cookie else "; Max-Age=0"))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        with self.server.lab.lock:
            try:
                return self.route()
            except Absent:
                return self.page(404,"Unavailable")
            except (ValueError, UnicodeError):
                return self.page(400,"Invalid request")

    do_POST = do_GET

    def route(self):
        host = "127.0.0.1:"+str(self.server.server_port)
        if self.headers.get_all("Host") != [host]:
            return self.page(403,"Local access only")
        lab = self.server.lab
        target = urlsplit(self.path)
        path = target.path
        jar = SimpleCookie(self.headers.get("Cookie",""))
        signed = bool(lab.session and "lab" in jar and jar["lab"].value==lab.session)
        if self.command=="POST":
            if self.headers.get_all("Origin") != ["http://"+host] or self.headers.get_content_type()!="application/x-www-form-urlencoded":
                return self.page(403,"Access denied")
            size = int(self.headers.get("Content-Length","0"))
            if not 0 <= size <= 2048 or self.headers.get("Transfer-Encoding") or target.query:
                return self.page(400,"Invalid form")
            form = parse(self.rfile.read(size).decode())
            if path=="/flag":
                allowed = {r["id"]+"@"+str(r["revision"]) for r in snapshot(lab)[0]}
                if (set(form)!={"record","issue"} or form["record"] not in allowed
                        or form["issue"] not in ("amount","stage","citation")):
                    return self.page(400,"Invalid practice flag")
                if len(lab.flags)>=12:
                    return self.page(429,"Session limit reached")
                lab.flags.add((form["record"],form["issue"]))
                return self.page(200,"Practice flag received",'<h1>Practice flag received</h1><a href="/methodology">Return to methodology</a>')
            if path=="/review/login":
                if lab.attempts>=8:
                    return self.page(429,"Restart the rehearsal")
                if set(form)!={"phrase"} or not secrets.compare_digest(form["phrase"].encode(),lab.phrase):
                    lab.attempts+=1
                    return self.page(403,"Access denied")
                lab.attempts = 0
                lab.session = secrets.token_hex(24)
                return self.page(303,"Signed in",redirect="/review",cookie=lab.session)
            if not signed:
                return self.page(403,"Access denied")
            if path=="/review/logout":
                lab.session = None
                return self.page(303,"Signed out",redirect="/signed-out",cookie="")
            if path=="/review/action":
                try:
                    lab.action(form)
                except ValueError:
                    return self.page(409,"Review changed or action blocked",'<h1>Action blocked</h1><a href="/review">Reload review</a>')
                return self.page(303,"Updated",redirect="/review")
            return self.page(404,"Unavailable")
        if path=="/signed-out":
            return self.page(200,"Session ended",'<h1>Session ended</h1><a href="/">Reader home</a>')
        if path=="/review":
            if not signed:
                return self.page(403,"Private access", """<h1>Reviewer sign-in</h1>
                <form method="post" action="/review/login" autocomplete="off"><label>Temporary rehearsal phrase
                <input name="phrase" type="password" required autocomplete="off"></label><button>Sign in</button></form>""")
            return self.page(200,"Review queue",review_page(lab))
        if path=="/methodology":
            return self.page(*methodology(snapshot(lab)[0]))
        if path=="/meetings" or path.startswith("/meetings/"):
            return self.page(*meetings(snapshot(lab)[0],None if path=="/meetings" else path[10:]))
        if path.startswith("/proposals/"):
            return self.page(*detail(*snapshot(lab),path.removeprefix("/proposals/")))
        if path == "/proposals":
            return self.page(*directory(*snapshot(lab), parse(target.query)))
        if path == "/records":
            data = query(*snapshot(lab), parse(target.query))
            return self.page(200, "Synthetic records", data=data)
        if path=="/":
            return self.page(*home(snapshot(lab)[0]))
        return self.page(404,"Unavailable")


def start():
    if len(sys.argv)!=1:
        raise SystemExit("Run without arguments")
    phrase = getpass.getpass("Create a temporary local phrase (12+ characters, never reuse a password): ") if sys.stdin.isatty() else sys.stdin.readline().rstrip("\n")
    if not 12<=len(phrase.strip())<=128:
        raise SystemExit("Use 12 to 128 characters")
    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
        server.lab = Lab(phrase.encode())
        print("Synthetic http://127.0.0.1:"+str(server.server_port),flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__=="__main__":
    start()
