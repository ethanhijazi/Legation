"""Serve the adjacent offline walkthrough only, never the surrounding directory."""
import os
import re
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

if any(os.getenv(key, "development") not in ("development", "test")
       for key in ("LEGATION_APP_ENV", "NEXT_PUBLIC_APP_ENV", "NODE_ENV")) or os.getenv("VERCEL"):
    raise SystemExit("Local use only")

html = Path(__file__).with_name("Legation.html").read_bytes()
match = re.search(rb'location.pathname==="(/[a-f0-9-]{36})"', html)
if not match:
    raise SystemExit("Use the original HTML from the same ZIP.")
route = match.group(1).decode()


class Demo(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        self.send_error(404)

    def do_GET(self):
        if self.headers.get("Host") != host or self.path != route:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(html)))
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(html)


with HTTPServer(("127.0.0.1", 0), Demo) as server:
    host = "127.0.0.1:" + str(server.server_port)
    print("http://" + host + route, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
