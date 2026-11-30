"""A stand-in web server for test/health-check.bats.

Serves a handful of fixed routes on 127.0.0.1 and writes its port to the file
given as the first argument. Every request is appended to the log file given
as the second argument as "<host header> <path> <cookie header>", so tests can
see which hosts the health check contacted and what it sent them.
"""

import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

port_file, log_file = sys.argv[1], sys.argv[2]


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        with open(log_file, "a") as log:
            log.write(
                f"{self.headers.get('Host', '')} {self.path} "
                f"{self.headers.get('Cookie', '')}\n"
            )

        port = self.server.server_address[1]
        path = self.path

        if path == "/ok":
            self.respond(200)
        elif path == "/error":
            self.respond(500)
        elif path == "/redirect":
            # A relative Location, like Drupal's language prefix redirect.
            self.respond(302, "/ok")
        elif path == "/redirect-absolute":
            self.respond(301, f"http://127.0.0.1:{port}/ok")
        elif path.startswith("/chain/"):
            # /chain/N redirects N more times before landing on /ok.
            remaining = int(path.split("/")[2])
            self.respond(302, "/ok" if remaining <= 1 else f"/chain/{remaining - 1}")
        elif path == "/loop":
            self.respond(302, "/loop")
        elif path == "/offsite":
            # Same server, different host name: stands in for a redirect to a
            # production or canonical domain that happens to be up.
            self.respond(301, f"http://localhost:{port}/ok")
        elif path == "/no-location":
            self.respond(302)
        else:
            self.respond(404)

    def respond(self, status, location=None):
        self.send_response(status)
        if location is not None:
            self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
with open(port_file + ".tmp", "w") as f:
    f.write(str(server.server_address[1]))
# Rename so a reader never sees a half-written port.
os.replace(port_file + ".tmp", port_file)
server.serve_forever()
