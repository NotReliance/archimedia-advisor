# python3 test/browser_send.py
# Tests task 30 (sending a run without a name). The page is opened under its real address, but the files come from this
# folder and the server is a stand-in, so nothing leaves the computer:
# 1. Nothing is sent before the button is pressed, and then exactly what the list shows.
# 2. Correct, send the change, withdraw. A run deleted on the device is withdrawn too, also later when offline.
# 3. Error messages of the server and no internet.
# 4. The sample week and the local file cannot send.
# 5. 360, 390, 768 and 1440 px in both modes and both themes.
import json, mimetypes, os, re, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = "https://notreliance.github.io/archimedia-advisor/"
SERVER = "https://runs.archimedea.workers.dev/runs"
KEY = "archimedea-advisor-1"
MODS = ["Hypersensitive", "Framecurse Syndrome", "Dropped Guard", "Untreatable"]


def week(**extra):
    return {
        "F": ["Saryn", "Koumei", "Excalibur"], "P": ["Cernos", "Latron", "Grinlok"],
        "S": ["Nukor", "Afuris", "Zakti"], "M": ["Galatine", "Tekko", "Sydon"],
        "buffs": {"F": "", "P": "", "S": "", "M": ""}, "mods": list(MODS),
        "missions": [{"n": "", "dev": "", "risks": ["", ""]} for _ in range(3)], **extra,
    }


def state(**extra):
    return {
        "mode": "EDA", "theme": "dark", "goal": 34, "solo": 0, "guideClosed": True, "backup": [],
        "spare": {"P": [], "S": [], "M": []}, "owned": {}, "links": {}, "ownRuns": [], "addedRuns": [],
        "EDA": week(), "ETA": week(), **extra,
    }


def main():
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    with sync_playwright() as p:
        browser = p.chromium.launch(**({"executable_path": chrome} if chrome else {}))
        errors, calls, mood = [], [], {"answer": "ok"}

        def server(route):
            request = route.request
            if request.method == "OPTIONS":
                route.fulfill(status=204, headers={"Access-Control-Allow-Origin": "https://notreliance.github.io",
                              "Access-Control-Allow-Methods": "POST, DELETE", "Access-Control-Allow-Headers": "Content-Type"})
                return
            calls.append((request.method, json.loads(request.post_data)))
            if mood["answer"] == "slow" and request.method == "POST":
                mood["held"] = route  # answered later by the test
                return
            if mood["answer"] == "offline":
                route.abort()
                return
            ok = mood["answer"] in ("ok", "slow")
            route.fulfill(status=200 if ok else 429, content_type="application/json",
                          headers={"Access-Control-Allow-Origin": "https://notreliance.github.io"},
                          body=json.dumps({"ok": True} if ok else {"error": "Too many <b>requests</b>."}))

        def files(route):
            name = route.request.url[len(LIVE):].split("?")[0].split("#")[0] or "index.html"
            path = os.path.join(ROOT, name)
            if name == "sw.js" or not os.path.isfile(path):
                route.abort()
                return
            route.fulfill(body=open(path, "rb").read(), content_type=mimetypes.guess_type(path)[0] or "text/plain")

        def open_page(saved, width=390, height=844, url=LIVE):
            # Without the service worker: the real one would answer with the files of the live site.
            page = browser.new_context(viewport={"width": width, "height": height}, service_workers="block").new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route(re.compile("^https://"), lambda route: route.abort())
            page.route(re.compile("^" + re.escape(LIVE)), files)
            page.route(SERVER, server)
            page.goto(url)
            if saved:
                page.evaluate("([key, value]) => localStorage.setItem(key, value)", [KEY, json.dumps(saved)])
            page.goto(url + "#result")
            page.reload()
            page.wait_for_function("document.body.dataset.view === 'result'")
            return page

        store = lambda page: json.loads(page.evaluate("key => localStorage.getItem(key)", KEY))
        press = lambda page, code: page.click(f'[data-act="setFeedback"][data-arg="{code}"]')
        note = lambda page, text: page.wait_for_function(
            "text => (document.querySelector('.share-note') || {}).textContent?.includes(text)", arg=text)

        # 1. Only after the button, and only what the list shows.
        page = open_page(state())
        assert page.locator(".share").count() == 0, "nothing to send before the run is saved"
        page.select_option("#took-F", "Koumei")
        page.select_option("#took-P", "")
        press(page, "g")
        assert calls == [] and page.locator("[data-act=sendRun]").inner_text() == "Send anonymously"
        page.click(".share summary")
        shown = page.inner_text(".share dl")
        page.click("[data-act=sendRun]")
        note(page, "Sent.")
        method, body = calls.pop()
        assert method == "POST" and calls == [], calls
        assert re.fullmatch(r"[0-9a-f-]{36}", body["key"]) and set(body) == {"key", "run"}, body
        run = body["run"]
        assert set(run) <= {"m", "of", "oP", "oS", "oM", "f", "P", "S", "M", "r", "skip", "e"}, run
        assert run["f"] == "Koumei" and "P" not in run and run["r"] == MODS and run["e"] == "g", run
        for value in [run["m"], run["f"], run["S"], run["M"], *run["of"], *run["oP"], *run["r"], run.get("skip", "")]:
            assert value in shown, (value, shown)
        assert "something else" in shown and "Went well" in shown and "squad" in shown, shown

        # 2. A change can be sent again with the same key.
        page.select_option("#took-P", "Latron")
        note(page, "You changed something")
        assert calls == []
        page.click("[data-act=sendRun]")
        note(page, "Sent.")
        assert calls[0][1]["key"] == body["key"] and calls[0][1]["run"]["P"] == "Latron", calls
        assert page.locator("[data-act=sendRun]").count() == 0
        page.reload()
        assert page.locator("[data-act=withdrawRun]").count() == 1, "remembered after a reload"
        # The export does not give the key away.
        page.evaluate("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } } })")
        page.evaluate("document.querySelector('[data-act=exportRuns]').click()")
        page.wait_for_function("window.copied")
        assert body["key"] not in page.evaluate("window.copied") and '"sent"' not in page.evaluate("window.copied")
        calls.clear()
        page.click("[data-act=withdrawRun]")
        page.wait_for_selector("[data-act=sendRun]")
        assert calls == [("DELETE", {"key": body["key"]})], calls
        assert not {"key", "sent"} & set(store(page)["ownRuns"][0]), store(page)["ownRuns"]

        # Deleted on the device while offline: withdrawn at the next start.
        page.click("[data-act=sendRun]")
        note(page, "Sent.")
        key = store(page)["ownRuns"][0]["key"]
        calls.clear()
        mood["answer"] = "offline"
        press(page, "g")
        page.wait_for_function("!document.querySelector('.share')")
        assert store(page)["ownRuns"] == [] and store(page)["withdraw"] == [key], store(page)
        mood["answer"] = "ok"
        page.reload()
        page.wait_for_function("key => JSON.parse(localStorage.getItem(key)).withdraw.length === 0", arg=KEY)
        assert calls[-1] == ("DELETE", {"key": key}), calls

        # Deleted while the run is on its way, and then the answer gets lost: withdrawn all the same, after the sending.
        press(page, "g")
        calls.clear()
        mood["answer"] = "slow"
        page.click("[data-act=sendRun]")
        page.wait_for_function("document.querySelector('[data-act=sendRun]').disabled")
        press(page, "g")
        assert store(page)["ownRuns"] == []
        mood["answer"] = "ok"
        with page.expect_request(lambda r: r.method == "DELETE"):
            mood.pop("held").abort()
        page.wait_for_function("key => JSON.parse(localStorage.getItem(key)).withdraw.length === 0", arg=KEY)
        assert calls[0][0] == "POST" and calls[-1] == ("DELETE", {"key": calls[0][1]["key"]}), calls
        calls.clear()

        # 3. Messages of the server are shown as plain text, the run stays unsent.
        press(page, "h")
        for answer, text in [("refused", "Too many <b>requests</b>."), ("offline", "could not be reached")]:
            mood["answer"] = answer
            page.click("[data-act=sendRun]")
            note(page, text)
            assert page.locator("[data-act=sendRun]").is_enabled()
        mood["answer"] = "ok"
        page.click('[data-act="setMode"][data-arg="ETA"]')
        assert page.locator(".share").count() == 0
        page.close()

        # 4. Sample week and local file.
        calls.clear()
        page = open_page(None)
        press(page, "g")
        assert page.locator(".share").count() == 0
        page.close()
        page = open_page(state(), url="file://" + ROOT + "/index.html")
        press(page, "g")
        assert page.locator("[data-act=sendRun]").is_disabled()
        assert "only works on the website" in page.inner_text(".share")
        page.close()
        assert calls == [], calls

        # A run of an older version (without a number) can be sent.
        old = {"m": "EDA", "d": "2026-12-29", "p": 0, "of": ["Saryn", "Koumei", "Excalibur"], "r": MODS[:3], "e": "g",
               "own": 1, "f": "Saryn", "P": "Latron", "skip": MODS[3], "pt": 34}
        page = open_page(state(ownRuns=[old], EDA=week(feedback="g")))
        page.click("[data-act=sendRun]")
        note(page, "Sent.")
        assert len(store(page)["ownRuns"]) == 1 and calls[0][1]["run"]["f"] == "Saryn", calls
        sent = calls[0][1]["run"]
        assert set(sent.get("skip", "").split(", ")) <= set(sent["r"]), sent
        page.close()

        # Only a backup Warframe, no offered ones: the server could not use this run, so the app says what is missing.
        calls.clear()
        page = open_page(state(backup=["Dante"], EDA=week(F=[])))
        press(page, "g")
        assert page.locator("[data-act=sendRun]").is_disabled()
        assert "enter the Warframes" in page.inner_text(".share-note") and calls == []
        page.close()

        # 5. Sizes, modes and themes.
        for w, h in [(360, 780), (390, 844), (768, 1024), (1440, 900)]:
            page = open_page(state(EDA=week(S=["Kitgun (Secondary)", "Afuris", "Zakti"], F=["Sirius & Orion"])), w, h)
            for name in ("EDA", "ETA"):
                page.click(f'[data-act="setMode"][data-arg="{name}"]')
                press(page, "g")
                if name == "ETA":
                    page.click("[data-act=sendRun]")
                    note(page, "Sent.")
                    page.select_option("#took-F", "Excalibur")
                page.evaluate("document.querySelector('.share details').open = true")
                for theme in ("dark", "light"):
                    page.evaluate("t => { const b = document.querySelector(`[data-act=setTheme][data-arg=${t}]`); if (b) b.click(); }", theme)
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (w, name, theme)
                    small = page.evaluate("""() => [...document.querySelectorAll('.share button, .share summary, .share p, .share dt, .share dd, .share span')]
                      .filter(el => el.textContent && (parseFloat(getComputedStyle(el).fontSize) < 14
                        || (el.matches('button, summary') && el.getBoundingClientRect().height < 44)))
                      .map(el => el.outerHTML.slice(0, 90))""")
                    assert not small, (w, name, theme, small)
                if os.environ.get("SHOTS"):
                    page.locator(".share").evaluate("el => el.scrollIntoView({ block: 'start' })")
                    page.screenshot(path=f"{os.environ['SHOTS']}/send-{w}-{name}.png")
            page.close()

        assert not errors, errors
        browser.close()
    print("browser send ok")


if __name__ == "__main__":
    main()
