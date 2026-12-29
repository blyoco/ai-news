#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Early checks for a change to the page, on a computer without Node. The real checks run in the build (server.mjs);
this catches the usual mistakes in seconds, before the push.

    python3 -I tools/check.py             everything below
    python3 -I tools/check.py syntax      the inline scripts of index.html compile (jsc on macOS, node elsewhere),
                                          the HTML has no inline event handlers (the CSP would block them), and
                                          worker.js, server.mjs, seo.mjs, archive.mjs, feeds.mjs and public/*.js compile
    python3 -I tools/check.py keys        every key of EN in index.html exists in every public/ui-*.json, each file is
                                          valid JSON, and the {placeholders} of a translation match the English
    python3 -I tools/check.py version     the page version the build publishes (v in news.json, data-v on the text pages);
                                          add --wait to poll the live site until the push is there
    python3 -I tools/check.py privacy     the commit address, and e-mail addresses in changes that are not committed yet

Exit code 1 when something is wrong. See TESTPLAN.md.
"""
import calendar, hashlib, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, "public")
INDEX = os.path.join(ROOT, "index.html")
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"
COMMIT_MAIL = "268465102+blyoco@users.noreply.github.com"
OK_MAIL = {COMMIT_MAIL, "noreply@anthropic.com"}
UA = "ainews-deploy-check/1.0 (python)"
SITE = "https://ainevia.com"


def read(p, mode="r"):
    with open(p, mode, **({} if "b" in mode else {"encoding": "utf-8"})) as f:
        return f.read()


def run(cmd, inp=None):
    return subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT, input=inp)


MODULES = ["worker.js", "server.mjs", "seo.mjs", "archive.mjs", "home.mjs", "langs.mjs", "feeds.mjs"]   # ES modules (import/export)
SCRIPTS = ["public/page.js", "public/submit.js", "public/soon.js", "public/sw.js"]   # plain scripts


def modules():
    """the Worker, the build files and the scripts of public/ compile (not run): a typo there breaks the deploy or the build, not the page"""
    ok = True
    for rel in MODULES + SCRIPTS:
        p = os.path.join(ROOT, rel)
        if not os.path.exists(p):
            continue
        mod = rel in MODULES
        if os.path.exists(JSC):   # jsc's shell compiles only, nothing runs: checkModuleSyntax(source text), checkSyntax(file path)
            call = "checkModuleSyntax(readFile(%s))" if mod else "checkSyntax(%s)"
            r = run([JSC, "-e", "try { %s; print('ok'); } catch (e) { print('ERR ' + e); }" % (call % json.dumps(p))])
            out = (r.stdout + r.stderr).strip()
            bad = r.returncode != 0 or not out.startswith("ok")
        elif shutil.which("node"):
            r = run(["node", "--input-type=module", "--check"], read(p)) if mod else run(["node", "--check", p])
            out = (r.stdout + r.stderr).strip()
            bad = r.returncode != 0
        else:
            print("FAIL syntax: neither jsc nor node found, cannot check " + rel)
            return False
        if bad:
            print("FAIL syntax %s: %s" % (rel, out[:400]))
            ok = False
    if ok:
        print("ok   syntax: %d module and script files compile" % len(MODULES + SCRIPTS))
    return ok


def syntax():
    src = read(INDEX)
    blocks = re.findall(r"<script(?![^>]*application/(?:ld\+)?json)[^>]*>(.*?)</script>", src, re.S)
    js = "\n".join("(function () {\n" + b + "\n});" for b in blocks)   # each block in its own function: compiled, not run
    ok = True
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "inline.js")
        with open(p, "w", encoding="utf-8") as f:
            f.write(js)
        if os.path.exists(JSC):
            r = run([JSC, p])
        elif shutil.which("node"):
            r = run(["node", "--check", p])
        else:
            print("FAIL syntax: neither jsc nor node found, cannot check")
            return False
        out = (r.stdout + r.stderr).strip()
        if r.returncode != 0 or "SyntaxError" in out:
            print("FAIL syntax: " + (out or "exit code %d" % r.returncode))
            ok = False
        else:
            print("ok   syntax: %d script blocks compile" % len(blocks))
    html = re.sub(r"<script[^>]*>.*?</script>", "", src, flags=re.S)
    handlers = re.findall(r"<[^>]*\son[a-z]+\s*=", html)
    if handlers:
        print("FAIL inline event handlers (the CSP blocks them): " + " | ".join(h[-80:] for h in handlers[:5]))
        ok = False
    else:
        print("ok   no inline event handlers in the HTML")
    return modules() and ok


PH = re.compile(r"\{(\w+)\}")
PH_OK = {"suggest"}   # "Read the news in {lang}?" names its own language in every translation, on purpose


def keys():
    m = re.search(r"^const EN = (\{.*\});$", read(INDEX), re.M)
    if not m:
        print("FAIL keys: const EN not found in index.html")
        return False
    en = json.loads(m.group(1))
    files = sorted(f for f in os.listdir(PUB) if re.match(r"^ui-[\w-]+\.json$", f))
    ok, warn = True, []
    for f in files:
        try:
            ui = json.loads(read(os.path.join(PUB, f)))
        except ValueError as e:
            print("FAIL %s: not valid JSON (%s)" % (f, e))
            ok = False
            continue
        miss = [k for k in en if k not in ui]
        if miss:
            print("FAIL %s: %d missing: %s" % (f, len(miss), ", ".join(miss[:8])))
            ok = False
        for k, v in en.items():
            t = ui.get(k)
            if k not in PH_OK and isinstance(v, str) and isinstance(t, str) and set(PH.findall(v)) != set(PH.findall(t)):
                warn.append("%s %s" % (f[3:-5], k))
    if warn:
        print("warn placeholders ({n} and the like) differ from English: " + ", ".join(warn[:12]) + (" ..." if len(warn) > 12 else ""))
    if ok:
        print("ok   keys: %d EN keys present in %d language files" % (len(en), len(files)))
    return ok


def page_version():
    h = hashlib.sha1(read(INDEX, "rb"))   # the same recipe as pageVersion() in server.mjs
    for f in sorted(f for f in os.listdir(PUB) if re.match(r"^(ui-[\w-]+|tools|updates)\.json$", f)):
        h.update(read(os.path.join(PUB, f), "rb"))
    return h.hexdigest()[:10]


def live_version():
    """What the live site serves now: data-v on a small text page, else v in news.json."""
    try:
        req = urllib.request.Request("%s/about/?d=%d" % (SITE, int(time.time())), headers={"user-agent": UA})
        m = re.search(r'data-v="([0-9a-f]{10})"', urllib.request.urlopen(req, timeout=30).read(200000).decode("utf-8", "replace"))
        if m:
            return m.group(1)
        req = urllib.request.Request("%s/news.json?d=%d" % (SITE, int(time.time())), headers={"user-agent": UA})
        return str(json.load(urllib.request.urlopen(req, timeout=60)).get("v"))
    except Exception as e:
        return "? (%s)" % e


def live_built():
    """When the live news.json was built, as seconds since the epoch (its first key is "updated"), or None."""
    try:
        req = urllib.request.Request("%s/news.json?d=%d" % (SITE, int(time.time())), headers={"user-agent": UA, "range": "bytes=0-400"})
        m = re.search(r'"updated"\s*:\s*"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)', urllib.request.urlopen(req, timeout=30).read(400).decode("utf-8", "replace"))
        return calendar.timegm(time.strptime(m.group(1), "%Y-%m-%dT%H:%M:%S")) if m else None
    except Exception:
        return None


def version(wait=False):
    v = page_version()
    print("version: %s (v in news.json and data-v on the text pages after the build)" % v)
    if not wait:
        return True
    start = time.time()
    print("waiting for %s to serve it from a build after now (a look every 20 s, at most 12 minutes) ..." % SITE)
    for n in range(36):
        live = live_version()
        if live == v:
            built = live_built()
            if built is None or built >= start - 120:
                print("LIVE after about %d s%s" % (n * 20, "" if built is None else ", built %s UTC" % time.strftime("%H:%M:%S", time.gmtime(built))))
                return True
            if n == 0:   # a push that touches worker.js, server.mjs, seo.mjs, tools or texts only does not change the version
                print("  the live site already has version %s (built %s UTC); your push did not change the page version, so this waits for the next build"
                      % (v, time.strftime("%H:%M:%S", time.gmtime(built))))
        else:
            print("  live is %s" % live)
        time.sleep(20)
    print("FAIL no build with this version after 12 minutes: look at the Actions tab on GitHub")
    return False


MAIL_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
PRIVATE_WORD = "g" + "mail"   # in two parts, so this file does not trip its own check


def privacy():
    ok = True
    mail = run(["git", "config", "user.email"]).stdout.strip()
    if mail != COMMIT_MAIL:
        print("FAIL git user.email is %r: set it to the GitHub noreply address first (see CLAUDE.md)" % mail)
        ok = False
    else:
        print("ok   commit address")
    diff = run(["git", "diff", "HEAD"]).stdout
    texts = [("changed lines", "\n".join(l[1:] for l in diff.splitlines() if l.startswith("+") and not l.startswith("+++")))]
    for l in run(["git", "status", "--porcelain", "--untracked-files=all"]).stdout.splitlines():
        if l.startswith("??"):
            p = l[3:].strip()
            try:
                texts.append((p, read(os.path.join(ROOT, p))))
            except (UnicodeDecodeError, OSError):
                pass   # a picture or something else that is not text
    found = {}
    for name, t in texts:
        for a in MAIL_RE.findall(t):
            if a not in OK_MAIL:
                found.setdefault(a, set()).add(name)
        if PRIVATE_WORD in t.lower():
            found.setdefault("the word " + PRIVATE_WORD, set()).add(name)
    if found:
        for a, where in found.items():
            print("FAIL privacy: %s in %s" % (a, ", ".join(sorted(where))))
        ok = False
    else:
        print("ok   privacy: no e-mail addresses in the uncommitted changes")
    print("     (addresses only: still read the diff for maker names, source names, account IDs and keys, see CLAUDE.md)")
    return ok


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    what = args[0] if args else "all"
    if what not in ("all", "syntax", "keys", "version", "privacy"):
        print(__doc__)
        sys.exit(2)
    res = []
    if what in ("all", "syntax"):
        res.append(syntax())
    if what in ("all", "keys"):
        res.append(keys())
    if what in ("all", "version"):
        res.append(version("--wait" in sys.argv))
    if what in ("all", "privacy"):
        res.append(privacy())
    sys.exit(0 if all(res) else 1)
