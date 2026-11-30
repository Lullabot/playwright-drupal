// A stand-in web server for test/health-check.bats.
//
// Serves a handful of fixed routes on 127.0.0.1 and writes its port to the
// file given as the first argument. Every request is appended to the log file
// given as the second argument as "<host header> <path> <cookie header>", so
// tests can see which hosts the health check contacted and what it sent them.

import { appendFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";

const [portFile, logFile] = process.argv.slice(2);

const server = createServer((req, res) => {
  appendFileSync(
    logFile,
    `${req.headers.host ?? ""} ${req.url} ${req.headers.cookie ?? ""}\n`,
  );

  const port = server.address().port;
  const path = req.url;

  const respond = (status, location) => {
    const headers = { "Content-Length": "0" };
    if (location !== undefined) {
      headers.Location = location;
    }
    res.writeHead(status, headers);
    res.end();
  };

  if (path === "/ok") {
    respond(200);
  } else if (path === "/error") {
    respond(500);
  } else if (path === "/redirect") {
    // A relative Location, like Drupal's language prefix redirect.
    respond(302, "/ok");
  } else if (path === "/redirect-absolute") {
    respond(301, `http://127.0.0.1:${port}/ok`);
  } else if (path.startsWith("/chain/")) {
    // /chain/N redirects N more times before landing on /ok.
    const remaining = Number(path.split("/")[2]);
    respond(302, remaining <= 1 ? "/ok" : `/chain/${remaining - 1}`);
  } else if (path === "/loop") {
    respond(302, "/loop");
  } else if (path === "/offsite") {
    // Same server, different host name: stands in for a redirect to a
    // production or canonical domain that happens to be up.
    respond(301, `http://localhost:${port}/ok`);
  } else if (path === "/no-location") {
    respond(302);
  } else {
    respond(404);
  }
});

server.listen(0, "127.0.0.1", () => {
  // Rename so a reader never sees a half-written port.
  writeFileSync(`${portFile}.tmp`, String(server.address().port));
  renameSync(`${portFile}.tmp`, portFile);
});
