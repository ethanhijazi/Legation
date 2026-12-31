"""Fixed loopback load exercise, no external target or configuration."""
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
import json
from math import ceil
import secrets
import sys
from threading import Thread
from time import perf_counter

from serve import Handler, Lab, ThreadingHTTPServer

ROUTES = ("/", "/proposals", "/proposals/sample", "/meetings", "/records?kind=Consent")


def run():
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        server.lab = Lab(secrets.token_bytes(24))
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()

        def read(i):
            route = ROUTES[i % len(ROUTES)]
            connection = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
            start = perf_counter()
            try:
                connection.request("GET", route)
                resp = connection.getresponse()
                payload = resp.read()
                if (resp.status != 200 or "no-store" not in resp.getheader("Cache-Control","")
                        or b"synthetic" not in payload.lower() or b"Private note" in payload
                        or b"$999" in payload or b"mock-a" in payload):
                    raise RuntimeError("Unexpected or private response")
                return (perf_counter()-start)*1000, len(payload)
            finally:
                connection.close()

        try:
            for i in range(len(ROUTES)):
                read(i)
            start = perf_counter()
            with ThreadPoolExecutor(max_workers=4) as pool:
                samples = list(pool.map(read, range(1000)))
            elapsed = perf_counter()-start
            timings = sorted(ms for ms,_ in samples)
            return dict(synthetic=True, requests=len(samples), concurrency=4,
                        seconds=round(elapsed,2), bodyBytes=sum(n for _,n in samples),
                        p50ms=round(timings[499],2), p95ms=round(timings[ceil(len(samples)*.95)-1],2),
                        maxMs=round(timings[-1],2))
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    if len(sys.argv)!=1:
        raise SystemExit("Fixed synthetic scenario only")
    print(json.dumps(run()))
