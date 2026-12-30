# python3 test/browser_weekly.py
import json, os, shutil, threading
from http.server import HTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIXTURE = json.load(open(os.path.join(ROOT, "test", "archimedeas-2026-12-28.json"), encoding="utf-8"))


class Quiet(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass


def main():
    srv = HTTPServer(("127.0.0.1", 0), Quiet)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{port}/index.html"

    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    launch_kw = {"headless": True}
    if chrome:
        launch_kw["executable_path"] = chrome

    with sync_playwright() as p:
        browser = p.chromium.launch(**launch_kw)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))

        api_calls = []
        mode_resp = {"kind": "ok"}

        def handle_api(route):
            api_calls.append(route.request.url)
            if mode_resp["kind"] == "ok":
                route.fulfill(status=200, content_type="application/json", body=json.dumps(FIXTURE))
            elif mode_resp["kind"] == "expired":
                exp = json.loads(json.dumps(FIXTURE))
                exp[0]["expiry"] = "2020-01-01T00:00:00.000Z"
                route.fulfill(status=200, content_type="application/json", body=json.dumps(exp))
            else:
                route.abort("failed")

        page.route("https://api.warframestat.us/pc/archimedeas", handle_api)
        page.route("https://fonts.googleapis.com/**", lambda r: r.abort())
        page.route("https://fonts.gstatic.com/**", lambda r: r.abort())
        page.route("https://cdn.warframestat.us/**", lambda r: r.abort())

        page.goto(url, wait_until="domcontentloaded")
        assert len(api_calls) == 0, "must not fetch before button is clicked"

        # 1. First visit (sample week): clears sample items & buffs, tells user to add their own.
        assert "Saryn" in page.text_content("#selection")
        page.click('button[data-act="loadWeek"]')
        page.wait_for_selector(".weekly-note")
        note = page.text_content(".weekly-note")
        assert "Loaded 3 missions and 4 restrictions for EDA, valid until 4 Jan 2027." in note, note
        assert "add the Warframes and weapons the game offers" in note, note
        assert "Saryn" not in page.text_content("#selection")
        assert page.input_value("#buff-F") == ""
        assert page.input_value("#m0-dev") == "Barbed Glyphs"
        assert page.input_value("#m1-n") == "Alchemy"
        assert page.input_value("#m2-n") == "Assassination (Fragmented)"

        # Undo restores the sample week.
        page.click('button[data-act="undo"]')
        assert "Saryn" in page.text_content("#selection")
        assert page.input_value("#m0-dev") == "Glyph Trap"
        assert page.locator(".weekly-note").count() == 0

        # 2. Own week (non-sample): keeps items, buffs, and item states, no sample prompt.
        page.fill("#quick", "Saryn, Mirror Defense, Glyph Trap")  # an own entry clears the sample
        page.press("#quick", "Enter")
        page.select_option("#buff-F", "health")
        page.click('button[data-act="setState"][data-arg="FSaryn"][data-state="g"]')
        page.click('button[data-act="loadWeek"]')
        page.wait_for_selector(".weekly-note")
        note = page.text_content(".weekly-note")
        assert note == "Loaded 3 missions and 4 restrictions for EDA, valid until 4 Jan 2027.", note
        assert "Saryn" in page.text_content("#selection")
        assert page.input_value("#buff-F") == "health"
        assert page.get_attribute('button[data-act="setState"][data-arg="FSaryn"][data-state="g"]', "aria-pressed") == "true"
        assert page.input_value("#m0-dev") == "Barbed Glyphs"

        # 3. Expired & network failure change nothing.
        page.click('button[data-act="undo"]')
        mode_resp["kind"] = "expired"
        page.click('button[data-act="loadWeek"]')
        page.wait_for_selector(".weekly-note")
        assert "expired" in page.text_content(".weekly-note").lower()
        assert page.input_value("#m0-dev") == "Glyph Trap"

        mode_resp["kind"] = "fail"
        page.click('button[data-act="loadWeek"]')
        page.wait_for_function("document.querySelector('.weekly-note')?.textContent.includes('Could not reach')")
        assert page.input_value("#m0-dev") == "Glyph Trap"

        assert not errors, f"Page errors: {errors}"
        browser.close()

    srv.shutdown()
    print("browser weekly ok")


if __name__ == "__main__":
    main()
