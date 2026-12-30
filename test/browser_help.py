# python3 test/browser_help.py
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
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("https://api.warframestat.us/pc/archimedeas",
                   lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(FIXTURE)))
        page.route("https://fonts.googleapis.com/**", lambda r: r.abort())
        page.route("https://fonts.gstatic.com/**", lambda r: r.abort())
        page.route("https://cdn.warframestat.us/**", lambda r: r.abort())

        # 1. Phone-first (390x844), first visit: 3-step guide is open
        page.goto(url, wait_until="domcontentloaded")
        assert page.locator(".guide").count() == 1
        assert page.locator(".guide .steps li").count() == 3
        assert "Sanctum Anatomica" in page.text_content(".guide")

        # Open "Before you start" and "Terms explained" by tapping
        page.click('.guide details[data-open="ready"] > summary')
        assert "Whispers in the Walls" in page.text_content('.guide details[data-open="ready"]')
        page.click('.guide details[data-open="glossary"] > summary')
        assert page.locator('.guide details[data-open="glossary"] li').count() == 12

        # "Load this week" is above Equipment and shrinks missions to a summary once loaded
        pos = page.evaluate("""() => ({
          m: document.querySelector('.missions').getBoundingClientRect().top,
          e: document.querySelector('#selection').getBoundingClientRect().top
        })""")
        assert pos["m"] < pos["e"], f"Missions must be above Equipment: {pos}"

        page.click('button[data-act="loadWeek"]')
        page.wait_for_selector(".weekly-note")
        assert page.locator(".mission-summary li").count() == 3
        assert page.evaluate("!document.querySelector('.missions-edit').open")
        # Tapping summary opens the 12 selects
        page.click(".missions-edit > summary")
        assert page.evaluate("document.querySelector('.missions-edit').open")
        page.click(".missions-edit > summary")

        # Close guide, reload: stays closed; tap header ? button: reopens
        page.click('button[data-act="closeGuide"]')
        assert page.locator(".guide").count() == 0
        page.reload(wait_until="domcontentloaded")
        assert page.locator(".guide").count() == 0
        page.click('button[data-act="toggleGuide"]')
        assert page.locator(".guide").count() == 1

        # Tap-to-open grouped inline term explanations (one ? per heading, no hover required)
        assert page.evaluate("""() => [...document.querySelectorAll('.title-with-help')].every(el => el.querySelectorAll('.info-btn').length === 1)""")
        for arg, expected in [
            ("goal,elite", ["Points goal:", "Elite:"]),
            ("deviation,risk", ["Deviation:", "Risk:"]),
            ("rolled,buff", ["Rolled items:", "Weekly buff:"]),
        ]:
            btn = f'button[data-act="toggleTerm"][data-arg="{arg}"]'
            page.click(btn)
            box_text = page.locator(".help-box").last.text_content()
            for part in expected:
                assert part in box_text, f"Expected {part} in {box_text}"
            page.click(btn)
            assert page.locator(".help-box").count() == 0

        # Newcomer missing-items note & backup jump button on its own line below it
        assert "Do you miss many items?" in page.text_content("#selection")
        layout = page.evaluate("""() => ({
          noteBottom: document.querySelector('.newcomer-note').getBoundingClientRect().bottom,
          jumpTop: document.querySelector('button[data-act="jumpBackup"]').getBoundingClientRect().top,
          insideNote: document.querySelector('.newcomer-note').contains(document.querySelector('button[data-act="jumpBackup"]'))
        })""")
        assert not layout["insideNote"] and layout["jumpTop"] >= layout["noteBottom"] - 1, layout

        # 2. Returning user with old saved data (no guideClosed key) does NOT see guide
        ctx2 = browser.new_context(viewport={"width": 390, "height": 844})
        p2 = ctx2.new_page()
        p2.on("pageerror", lambda e: errors.append(str(e)))
        p2.route("https://fonts.googleapis.com/**", lambda r: r.abort())
        p2.route("https://fonts.gstatic.com/**", lambda r: r.abort())
        p2.route("https://cdn.warframestat.us/**", lambda r: r.abort())
        p2.add_init_script("""
          localStorage.setItem('archimedea-advisor-1', JSON.stringify({
            mode: 'EDA', theme: 'dark', goal: 34, solo: 0, backup: [], owned: {},
            ownRuns: [], addedRuns: [],
            EDA: { F: ['Saryn'], P: ['Latron'], S: ['Nukor'], M: ['Galatine'], mods: [], missions: [{n:'Mirror Defense',dev:'Glyph Trap',risks:['','']},{n:'',dev:'',risks:['','']},{n:'',dev:'',risks:['','']}] },
            ETA: { F: [], P: [], S: [], M: [], mods: [], missions: [{n:'',dev:'',risks:['','']},{n:'',dev:'',risks:['','']},{n:'',dev:'',risks:['','']}] }
          }));
        """)
        p2.goto(url, wait_until="domcontentloaded")
        assert p2.locator(".guide").count() == 0, "Returning user with saved data must not see guide"
        assert "forum thread" in p2.text_content("#result-panel")

        # 3. Viewport x mode x theme checks (390x844, 768x1024, 1440x900)
        p2.click('button[data-act="toggleGuide"]')  # open guide so all new UI is measured
        p2.click('button[data-act="toggleTerm"][data-arg="goal,elite"]')
        for w, h in [(390, 844), (768, 1024), (1440, 900)]:
            p2.set_viewport_size({"width": w, "height": h})
            for mode in ["EDA", "ETA"]:
                p2.click(f'button[data-act="setMode"][data-arg="{mode}"]')
                for theme in ["dark", "light"]:
                    if p2.evaluate("document.body.dataset.theme") != theme:
                        p2.click(f'button[data-act="setTheme"][data-arg="{theme}"]')
                    info = p2.evaluate("""() => {
                        const overflow = document.documentElement.scrollWidth > window.innerWidth;
                        const smallBtns = [...document.querySelectorAll('.help-toggle, .info-btn, .jump-link, button[data-act="closeGuide"], button[data-act="loadWeek"], .missions-edit > summary, .guide details > summary')]
                          .filter(el => el.offsetParent !== null)
                          .map(el => ({ t: el.textContent.trim().slice(0, 20), w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
                          .filter(r => r.w < 43.5 || r.h < 43.5);
                        const smallText = [...document.querySelectorAll('.steps p, .help-box, .mission-summary li, .newcomer-note, .source-note')]
                          .filter(el => el.offsetParent !== null)
                          .map(el => parseFloat(getComputedStyle(el).fontSize))
                          .filter(fs => fs < 14);
                        const bar = document.getElementById('bottom-bar');
                        const barVis = getComputedStyle(bar).display !== 'none';
                        const barH = barVis ? bar.getBoundingClientRect().height : 0;
                        const mainPad = parseFloat(getComputedStyle(document.querySelector('main')).paddingBottom);
                        return { overflow, smallBtns, smallText, barVis, barH, mainPad };
                    }""")
                    assert not info["overflow"], f"Horizontal overflow at {w}x{h} {mode} {theme}"
                    assert not info["smallBtns"], f"Tap target < 44px at {w}x{h} {mode} {theme}: {info['smallBtns']}"
                    assert not info["smallText"], f"Font < 14px at {w}x{h} {mode} {theme}: {info['smallText']}"
                    if info["barVis"]:
                        assert info["mainPad"] >= info["barH"], f"Bottom bar overlap at {w}x{h}: {info}"

        assert not errors, f"Page errors: {errors}"
        browser.close()

    srv.shutdown()
    print("browser help ok")


if __name__ == "__main__":
    main()
