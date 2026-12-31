"""Reads a screenshot in a real browser: python test/browser_scan.py screenshot.png [more files]
Needs Playwright. Real screenshots are not part of the project, so the files come from your own computer.
Every file is read twice: with the app on a small local server (as on the web) and opened straight from the disk.
"?" behind a name means "please check", "!" means that the game shows a warning sign on it."""
import functools, http.server, os, pathlib, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = "/usr/bin/google-chrome"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
READ = """async () => {
  const start = performance.now(), r = await Scan.fromFile(document.querySelector("#test-shot").files[0]);
  const text = ["F", "P", "S", "M"].map(s => r[s].map(x => x.n + (x.sure ? "" : "?") + (x.sign ? "!" : "")).join(", ")).join(" | ");
  return (r.found ? "found" : "not the Archimedea screen") + ", " + Math.round(performance.now() - start) + " ms: " + text;
}"""
with sync_playwright() as p:
    browser = p.chromium.launch(**({"executable_path": CHROME, "args": ["--no-sandbox"]} if os.path.exists(CHROME) else {}))
    for place in ("http://127.0.0.1:%d/index.html" % server.server_port, (ROOT / "index.html").as_uri()):
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/cdn.warframestat.us/**", lambda route: route.abort())
        page.goto(place)
        page.evaluate("""() => new Promise((ok, fail) => {
          const i = document.createElement('input'); i.type = 'file'; i.id = 'test-shot'; document.body.append(i);
          if (window.Scan) return ok();
          const s = document.createElement('script'); s.src = 'scan.js'; s.onload = ok; s.onerror = fail; document.head.append(s);
        })""")
        for name in sys.argv[1:]:
            page.set_input_files("#test-shot", name)
            print(place.split(":")[0], os.path.basename(name), page.evaluate(READ))
        assert not errors, errors
    browser.close()
