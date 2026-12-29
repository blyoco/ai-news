#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Ainevia on a slow connection, on your own computer, without Node.

A small proxy on 127.0.0.1 serves the live site (or a local server) and holds back the big files, news.json and
archive.json, for a few seconds. So you see what the page does while they are still on their way: the first tap, the
player, search, a language, a favourite. On a fast connection those files are in before anyone can click, and a fault
in the waiting code stays hidden (22 December 2026: the page froze when an episode was opened while archive.json was
still loading, and nobody had seen it for a day).

Nothing is counted on the live site: every request to /api/ (rate, visit, follow, sync, translate, preview, ...) is
answered here with 204 and not forwarded, except two read-only lookups the page needs to look normal, /api/top and
/api/visits, which the Worker caches and counts nowhere. Add --forward for another one. Every request that does go out
carries the test user-agent, which the Worker leaves out of its counts. By default no video can load (the YouTube and
Vimeo addresses are made unreachable), so nothing plays sound.

    python3 -I tools/slowsite.py                      live site, news.json and older.json 10 seconds late
    python3 -I tools/slowsite.py --delay 4            4 seconds
    python3 -I tools/slowsite.py --patch              the live page with your uncommitted changes to index.html laid over
                                                      it: test a fix without a build (each change must match the live
                                                      page exactly once; the script says which ones did not)
    python3 -I tools/slowsite.py --media              let YouTube and Vimeo load (sound: close the player after every test)
    python3 -I tools/slowsite.py --forward /api/translate      forward these /api/ paths after all (to test translating)
    python3 -I tools/slowsite.py --origin http://localhost:3333   a local "node server.mjs" instead of the live site
    python3 -I tools/slowsite.py --slow news.json,archive.json,steps   which paths are held back (prefix, no leading slash)
    python3 -I tools/slowsite.py --port 8802

Then open http://127.0.0.1:8801/ in a browser. Every file is fetched once and kept in memory until you stop the script
(Ctrl-C), so reloads show the same news. See TESTPLAN.md.
"""
import argparse, gzip, http.server, os, re, subprocess, sys, threading, time, urllib.error, urllib.request

sys.stdout.reconfigure(line_buffering=True)   # the log also shows up when it goes to a file
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "ainews-local-test/1.0 (python)"
NO_MEDIA = [   # (live address, dead address): nothing answers on 127.0.0.1:1, so no video loads and nothing plays
    ("https://www.youtube.com/iframe_api", "http://127.0.0.1:1/iframe_api"),
    ("https://www.youtube-nocookie.com/embed/", "http://127.0.0.1:1/embed/"),
    ("https://player.vimeo.com/video/", "http://127.0.0.1:1/video/"),
]
STATIC = re.compile(r"\.(json|js|css|txt|svg|png|jpe?g|webp|ico|woff2?|xml|webmanifest)$")

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--port", type=int, default=8801)
ap.add_argument("--delay", type=float, default=10, help="seconds to hold back the slow paths")
ap.add_argument("--slow", default="news.json,older.json,archive.json")
ap.add_argument("--origin", default="https://ainevia.com")
ap.add_argument("--patch", action="store_true")
ap.add_argument("--media", action="store_true")
ap.add_argument("--forward", default="", help="comma-separated /api/ paths to forward to the origin after all")
A = ap.parse_args()
SLOW = tuple(s.strip().lstrip("/") for s in A.slow.split(",") if s.strip())
FORWARD = tuple(s.strip() for s in A.forward.split(",") if s.strip())
ORIGIN = A.origin.rstrip("/")


def hunks():
    """The uncommitted changes to index.html as (old, new) text pairs, with one line of context on each side."""
    d = subprocess.run(["git", "diff", "-U1", "HEAD", "--", "index.html"], capture_output=True, text=True, cwd=ROOT).stdout
    out, old, new = [], None, None
    for line in d.splitlines():
        if line.startswith("@@"):
            if old is not None:
                out.append(("\n".join(old), "\n".join(new)))
            old, new = [], []
        elif old is None or line.startswith("\\"):
            continue   # the header, or "\ No newline at end of file"
        elif line.startswith("-"):
            old.append(line[1:])
        elif line.startswith("+"):
            new.append(line[1:])
        elif line.startswith(" "):
            old.append(line[1:])
            new.append(line[1:])
    if old is not None:
        out.append(("\n".join(old), "\n".join(new)))
    return out


HUNKS = hunks() if A.patch else []


def patch(html, where):
    n = 0
    for old, new in HUNKS:
        c = html.count(old)
        if c != 1:
            print("  PATCH NOT APPLIED on %s: this piece occurs %d times instead of once:\n    %s" % (where, c, old[:160].replace("\n", "\n    ")))
            continue
        html = html.replace(old, new)
        n += 1
    return html, n


def transform(html, where):
    n = 0
    if A.patch:
        html, n = patch(html, where)
    if not A.media:
        for live, dead in NO_MEDIA:
            html = html.replace(live, dead)
    return html, n


def fetch(path, data=None, ctype=None, method=None):
    headers = {"user-agent": UA, "accept-encoding": "gzip"}
    if ctype:
        headers["content-type"] = ctype
    req = urllib.request.Request(ORIGIN + path, data=data, headers=headers, method=method or ("POST" if data is not None else "GET"))
    try:
        r = urllib.request.urlopen(req, timeout=60)
        b = r.read()
        if r.headers.get("content-encoding") == "gzip":
            b = gzip.decompress(b)
        return r.status, r.headers.get("content-type", "application/octet-stream"), b
    except urllib.error.HTTPError as e:
        return e.code, "text/plain; charset=utf-8", b""


CACHE, LOCK = {}, threading.Lock()
API_OK = ("/api/top", "/api/visits")   # read-only lookups the page needs to look normal: cached by the Worker, counted nowhere


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"   # keep-alive, like the live site (every reply carries its content-length)

    def log_message(self, *a):
        pass

    def blocked(self, bare):
        """Everything that could count on the live site stays here: every request that is not a GET, and every GET to
        /api/ that is not one of the two lookups, gets a 204 and goes nowhere, unless --forward names the path."""
        if bare in FORWARD or (self.command == "GET" and (not bare.startswith("/api/") or bare in API_OK)):
            return False
        print("  (not forwarded) %s %s" % (self.command, bare))
        self.reply(204, "text/plain; charset=utf-8", b"")
        return True

    def reply(self, code, ctype, body):
        self.send_response(code)
        self.send_header("content-type", ctype)
        self.send_header("content-length", str(len(body)))
        self.send_header("cache-control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("content-length") or 0))
        bare = self.path.split("?")[0]
        if self.blocked(bare):
            return
        try:
            self.reply(*fetch(self.path, body, self.headers.get("content-type", "application/json"), self.command))
        except Exception as e:
            self.reply(502, "text/plain; charset=utf-8", ("proxy error: %s" % e).encode())

    do_DELETE = do_PUT = do_PATCH = do_POST

    def do_GET(self):
        bare = self.path.split("?")[0]
        if self.blocked(bare):
            return
        if bare.lstrip("/").startswith(SLOW):
            time.sleep(A.delay)
        key = bare if (STATIC.search(bare) or bare.endswith("/")) else self.path   # one copy per file, whatever the cache-buster
        with LOCK:
            hit = CACHE.get(key)
        if hit is None:
            try:
                code, ctype, body = fetch(self.path)
                if code == 200 and ctype.startswith("text/html"):
                    html, n = transform(body.decode("utf-8"), bare)
                    body = html.encode("utf-8")
                    if A.patch:
                        print("  %s: %d of %d changes applied" % (bare, n, len(HUNKS)))
                hit = (code, ctype, body)
            except Exception as e:
                hit = (502, "text/plain; charset=utf-8", ("proxy error: %s" % e).encode())
            if hit[0] == 200:
                with LOCK:
                    CACHE[key] = hit
        self.reply(*hit)


if __name__ == "__main__":
    if A.patch and not HUNKS:
        print("--patch: index.html has no uncommitted changes, so the page is served as the origin has it")
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", A.port), Handler)
    print("Ainevia test copy: http://127.0.0.1:%d/" % A.port)
    print("  origin %s | held back %g s: %s | video %s | /api/ forwarded: %s | patch: %s" % (
        ORIGIN, A.delay, ", ".join(SLOW) or "nothing", "can load (sound!)" if A.media else "cannot load",
        ", ".join(API_OK + FORWARD), ("%d change(s) from index.html" % len(HUNKS)) if A.patch else "off"))
    print("  When done: close the player, put the viewport back to desktop, close the tab. Ctrl-C stops this.")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
