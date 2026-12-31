"""Trusted in-memory exercise for the lab. No checkpoint files or import interface."""
from contextlib import contextmanager
from http.client import HTTPConnection
import json
import re
import secrets
import sys
from threading import Thread
from urllib.parse import urlencode

from serve import Lab, Handler, ThreadingHTTPServer, ACTOR, digest, encode


def require(value):
    if not value:
        raise RuntimeError("Recovery invariant failed")


@contextmanager
def local(lab):
    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
        server.lab = lab
        thread = Thread(target=server.serve_forever,daemon=True)
        thread.start()

        def request(path, status, cookie="", data=None):
            client = HTTPConnection("127.0.0.1",server.server_port,timeout=5)
            headers = {"Origin":"http://127.0.0.1:"+str(server.server_port),
                       "Content-Type":"application/x-www-form-urlencoded","Cookie":cookie}
            try:
                client.request("POST" if data is not None else "GET",path,
                               urlencode(data) if data is not None else None, headers)
                response = client.getresponse()
                payload = response.read()
                require(response.status==status and b"synthetic" in payload.lower())
                return payload, response.getheader("Set-Cookie","").split(";")[0]
            finally:
                client.close()

        try:
            yield request
        finally:
            server.shutdown()
            thread.join()


def fingerprint(lab):
    history = lab.book.history(ACTOR)
    return digest([history["events"],[digest(json.loads(body)) for body in history["versions"]],
                   lab.book.view(ACTOR)["evidence"]])


def checkpoint(lab, actions):
    return encode({"format":"synthetic-v1","events":actions,"expected":fingerprint(lab)})


def recover(body, trusted_head):
    # The witness must be retained independently of the backup being tested.
    data = json.loads(body)
    if data.get("format")!="synthetic-v1" or data.get("expected") != trusted_head:
        raise ValueError("Wrong generation or format")
    if not isinstance(data.get("events"),list) or len(data["events"])>12:
        raise ValueError("Invalid rehearsal journal")
    new = Lab(secrets.token_bytes(24))
    for action in data["events"]:
        token = digest(new.book.view(ACTOR)["token"])
        new.action({"ticket":token,"action":action})
    if fingerprint(new)!=trusted_head:
        raise ValueError("Incomplete recovery")
    return new


def run():
    phrase = secrets.token_hex(16)
    lab = Lab(phrase.encode())
    events = []
    with local(lab) as client:
        _, cookie = client("/review/login",303,data={"phrase":phrase})
        def apply(action):
            html,_ = client("/review",200,cookie)
            ticket = re.search(rb'name="ticket" value="([0-9a-f]+)"',html)[1].decode()
            client("/review/action",303,cookie,{"ticket":ticket,"action":action})
            events.append(action)
        apply("rewrite")
        apply("accept")
        before = checkpoint(lab,events)
        require(b"$300" in client("/records?id=repair",200)[0])
        apply("missing")
        latest = checkpoint(lab,events)
        head = fingerprint(lab)
        require(b"$300" not in client("/proposals/repair",410)[0])
    require(cookie.encode() not in latest and phrase.encode() not in latest)
    for damaged in (before,latest[:-1],latest.replace(b'"missing"',b'"withdraw"'),
                    latest.replace(b"synthetic-v1",b"synthetic-v0")):
        try:
            recover(damaged,head)
        except ValueError:
            continue
        raise RuntimeError("Invalid journal accepted")
    restored = recover(latest,head)
    with local(restored) as client:
        client("/review",403,cookie)
        for path,status in [("/proposals/repair",410),("/records?id=repair",200),
                            ("/proposals?q=repair",200),("/meetings/2000-01-02",404)]:
            payload,_ = client(path,status)
            require(b"$300" not in payload and b"$999" not in payload and b"Private note" not in payload)
    restored.action({"ticket":digest(restored.book.view(ACTOR)["token"]), "action":"correct"})
    with local(restored) as client:
        client("/proposals/repair",410)
    require(restored.book.view(ACTOR)["state"]=="pending")
    return dict(synthetic=True, rejectedSnapshots=4, priorSessionDenied=True,
                disposition="withdrawn", replacement="pending")


if __name__=="__main__":
    if len(sys.argv)!=1:
        raise SystemExit("Fixed synthetic scenario only")
    print(json.dumps(run()))
