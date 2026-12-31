"""#09 fixed synthetic archive only. No storage, DSN, parser or real meeting adapter."""
from datetime import datetime
from hashlib import sha256
import json
import sqlite3
import sys
from uuid import UUID

SOURCE = "granicus-view-1"
A, B = "synthetic:clip:a", "synthetic:clip:b"
KINDS = ("agenda", "minutes")
PDF, HTML = "application/pdf", "text/html"
FIRST, SECOND = b"%PDF-1.4 invented-one %%EOF", b"%PDF-1.4 invented-two %%EOF"
NOTES = b"<body>Synthetic minutes</body>"
REQUIRED = set("id meeting kind sourceUrl resolvedUrl sha256 byteSize contentType retrievedAt supersedesId objectPath".split())
LIMIT = 25 * 1024 * 1024

# Subset of 20261230000100_records.sql. Keep the real uniqueness and composite
# predecessor rules, including the limitation on recurring historical bytes.
DDL = """
pragma foreign_keys = on;
create table meetings (
    id text primary key not null, source_id text not null, external_id text not null,
    unique(source_id, external_id)
);
create table document_versions (
    id text primary key not null,
    meeting_id text not null references meetings,
    external_id text not null,
    kind text not null check(kind in ('agenda','minutes','attachment')),
    source_url text not null, resolved_url text,
    content_type text not null check(content_type in ('application/pdf','text/html')),
    sha256 text not null check(length(sha256)=64 and sha256 not glob '*[^a-f0-9]*'),
    object_path text generated always as ('sha256/' || sha256) stored,
    byte_size integer not null check(byte_size>0),
    retrieved_at text not null,
    supersedes_id text unique check(supersedes_id<>id),
    unique(meeting_id,external_id,kind,id),
    foreign key(meeting_id,external_id,kind,supersedes_id)
        references document_versions(meeting_id,external_id,kind,id)
);
"""


CURRENT = "create unique index content_key on document_versions(meeting_id,external_id,sha256)"
PROPOSED = """
create index content_lookup on document_versions(meeting_id,external_id,sha256);
create unique index one_root on document_versions(meeting_id,external_id,kind)
    where supersedes_id is null;
"""


class Hold(ValueError):
    """Only fixed reason codes go to the operator."""


def require(condition, code):
    if not condition:
        raise Hold(code)


def uid(i):
    return str(UUID(int=i, version=4))


def digest(data):
    return sha256(data).hexdigest()


def prefix(meeting, kind):
    return "versions/" + digest((meeting + "/" + kind).encode()) + "/"


def manifest_path(meeting, kind, parent=None):
    return prefix(meeting, kind) + (parent or "first") + ".json"


def fixture(objects, meeting, kind, number, body, parent=None):
    """Write just the invented JSON and binary stand-ins into the test dictionary."""
    sha = digest(body)
    url = f"https://fixture.invalid/{meeting}/{kind}"
    data = dict(id=uid(number), meeting=meeting, kind=kind, sourceUrl=url, resolvedUrl=url,
                sha256=sha, byteSize=len(body), contentType=HTML if body==NOTES else PDF,
                retrievedAt=f"2000-01-01T00:00:{number:02}Z", supersedesId=parent,
                objectPath="sha256/"+sha)
    objects[data["objectPath"]] = body
    objects[manifest_path(meeting, kind, parent)] = json.dumps(data).encode()
    return data["id"]


def unique(pairs):
    result = dict(pairs)
    require(len(result)==len(pairs), "duplicate-json-key")
    return result


def chain(objects, meeting, kind, *, occurrences=False):
    require(meeting in (A,B) and kind in KINDS, "outside-fixtures")
    found = {path for path in objects if path.startswith(prefix(meeting,kind))}
    require(0 < len(found) <= 32, "missing-or-oversized-chain")
    parent, seen, hashes = None, set(), set()
    rows = []
    while found:
        path = manifest_path(meeting, kind, parent)
        require(path in found, "broken-chain")
        found.remove(path)
        raw = objects[path]
        require(type(raw) is bytes and 0 < len(raw) <= 8192, "manifest-size")
        try:
            m = json.loads(raw.decode(), object_pairs_hook=unique)
            require(type(m) is dict and set(m)-{"redirectUrl"}==REQUIRED, "manifest-fields")
            require(all(type(m[k]) is str for k in set(m)-{"byteSize","supersedesId"}), "manifest-types")
            require(str(UUID(m["id"]))==m["id"] and m["id"] not in seen, "invalid-version")
            stamp = m["retrievedAt"]
            require(stamp.endswith("Z") and "T" in stamp and datetime.fromisoformat(stamp).tzinfo,
                    "invalid-time")
        except Hold:
            raise
        except (ValueError, RecursionError):
            raise Hold("invalid-manifest") from None
        require((m["meeting"],m["kind"],m["supersedesId"])==(meeting,kind,parent), "identity")
        url = f"https://fixture.invalid/{meeting}/{kind}"
        require(m["sourceUrl"]==url, "source")
        if "redirectUrl" in m:
            require(m["redirectUrl"]==m["resolvedUrl"]==url+"/redirect.pdf"
                    and m["contentType"]==PDF, "redirect")
        else:
            require(m["resolvedUrl"]==url, "resolution")
        sha = m["sha256"]
        require(m["objectPath"]=="sha256/"+sha, "object-path")
        blob = objects.get(m["objectPath"])
        require(type(blob) is bytes, "missing-blob")
        require(type(m["byteSize"]) is int and 0<len(blob)<=LIMIT and len(blob)==m["byteSize"]
                and digest(blob)==sha, "corrupt-blob")
        require((m["contentType"]==PDF and blob in (FIRST,SECOND)) or
                (kind=="minutes" and m["contentType"]==HTML and blob==NOTES), "fixture-content")
        if occurrences:
            require(not rows or rows[-1]["sha256"] != sha, "redundant-successor")
        else:
            require(sha not in hashes, "historical-hash-reuse")
        hashes.add(sha)
        seen.add(m["id"])
        parent = m["id"]
        rows.append(m)
    return rows


class Mirror:
    def __init__(self, *, occurrences=False):
        self.occurrences = occurrences
        self.db = sqlite3.connect(":memory:", isolation_level=None)
        self.db.executescript(DDL + (PROPOSED if occurrences else CURRENT))
        self.db.executemany("insert into meetings values(?,?,?)",
                            [(uid(100),SOURCE,A),(uid(101),SOURCE,B)])

    def reconcile(self, objects, requested, *, apply=False):
        """Check complete requested streams as one unit. Default to rollback."""
        require(type(apply) is bool and 0<len(requested)<=4 and len(set(requested))==len(requested),
                "invalid-request")
        batch = [(meeting,kind,chain(objects,meeting,kind,occurrences=self.occurrences)) for meeting,kind in sorted(requested)]
        counts = dict(synthetic=True, mode="apply" if apply else "dry-run", unchanged=0,
                      additions=0, revisionHolds=0)
        db = self.db
        db.execute("begin immediate")
        try:
            for meeting,kind,versions in batch:
                link = db.execute("select id from meetings where source_id=? and external_id=?",
                                  (SOURCE,meeting)).fetchone()
                require(link is not None, "missing-meeting")
                mid, external = link[0], meeting+"/"+kind
                existing = db.execute(
                    "select id, external_id from document_versions where meeting_id=? and kind=?",
                    (mid,kind)).fetchall()
                require(all(name==external for _,name in existing), "unmapped-stream")
                require({key for key,_ in existing} <= {m["id"] for m in versions}, "database-divergence")
                for m in versions:
                    values = (m["id"],mid,external,kind,m["sourceUrl"],m["resolvedUrl"],
                              m["contentType"],m["sha256"],m["byteSize"],m["retrievedAt"],m["supersedesId"])
                    select = """select id,meeting_id,external_id,kind,source_url,resolved_url,
                        content_type,sha256,byte_size,retrieved_at,supersedes_id,object_path
                        from document_versions where id=?"""
                    key = (m["id"],)
                    prior = db.execute(select,key).fetchone()
                    if prior is None:
                        db.execute("""insert into document_versions
                            (id,meeting_id,external_id,kind,source_url,resolved_url,
                             content_type,sha256,byte_size,retrieved_at,supersedes_id)
                            values(?,?,?,?,?,?,?,?,?,?,?)""",values)
                        counts["additions"] += 1
                    else:
                        counts["unchanged"] += 1
                    require(db.execute(select,key).fetchone()==values+(m["objectPath"],), "version-conflict")
                if len(versions)>1:
                    counts["revisionHolds"] += 1
            if apply:
                db.commit()
            return counts
        except sqlite3.IntegrityError:
            raise Hold("constraint-failure") from None
        finally:
            if db.in_transaction:
                db.rollback()


def run():
    objects = {}
    parent = fixture(objects,A,"agenda",1,FIRST)
    fixture(objects,A,"minutes",2,NOTES)
    wanted = [(A,"agenda"),(A,"minutes")]
    mirror = Mirror()
    try:
        plan = mirror.reconcile(objects,wanted)
        initial = mirror.reconcile(objects,wanted,apply=True)
        replay = mirror.reconcile(objects,wanted,apply=True)
        fixture(objects,A,"agenda",3,SECOND,parent)
        revised = mirror.reconcile(objects,wanted,apply=True)
        return dict(synthetic=True, database="sqlite-memory", plan=plan, initial=initial,
                    replay=replay, revised=revised)
    finally:
        mirror.db.close()


if __name__=="__main__":
    if len(sys.argv)!=1:
        raise SystemExit("Synthetic fixtures only")
    print(json.dumps(run(), sort_keys=True))
