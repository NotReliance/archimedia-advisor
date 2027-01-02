# python3 test/browser_result_tabs.py
# Tests task 61:
# 1. Below 1000 px: Result page shows two tabs ("Play" and "Why & Compare") at the top.
#    - Play has Take this loadout, How to play, Incarnon form, Missions and tips, Tips mods and arcanes, How did it go.
#    - Why & Compare has Why ...?, What skipping gains you, Compare all options, Similar runs.
#    - Contact stays at the end of both tabs.
#    - Play is always open first, also after a mode switch or New week.
#    - Cross-tab anchor links from Play to a card on Why & Compare switch tabs automatically.
#    - Keyboard navigation (ArrowLeft/ArrowRight/Home/End) and ARIA tablist/tab/tabpanel work without scroll jumps.
#    - From 1000 px up, tabs are hidden and all cards stay visible together.
# 2. How to play and Incarnon form fold/unfold independently via their heading, open by default,
#    persist in archimedea-advisor-1 as optional "folded", survive old/broken saved data, never leave
#    the device when exporting or sending a run, and keep focus & scroll stable.
# 3. Checks 390x844, 768x1024, 1440x900 and sideways phone with notch (844x390), both modes and both themes.
import json, os, re
from playwright.sync_api import sync_playwright
from browser_helper import launch_browser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + ROOT + "/index.html"


def main():
    browser_name = os.environ.get("BROWSER", "chromium").strip().lower() or "chromium"
    with sync_playwright() as p:
        browser = launch_browser(p)
        errors = []

        def open_page(width=390, height=844, storage=None, hash_part="#result"):
            ctx = browser.new_context(viewport={"width": width, "height": height})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route(re.compile("^https://"), lambda route: route.abort())
            if storage is not None:
                page.add_init_script(f"localStorage.setItem('archimedea-advisor-1', {json.dumps(storage)});")
            page.goto(URL + hash_part)
            page.wait_for_selector("#header h1")
            return ctx, page

        # 1. Phone (390x844): Result tabs, card split, Contact on both, keyboard & scroll stability
        ctx, page = open_page(390, 844)
        tablist = page.locator('#result-panel .result-tabs[role="tablist"]')
        assert tablist.is_visible(), "Result tablist must be visible below 1000 px"
        tab_play = page.locator('#tab-play[role="tab"]')
        tab_why = page.locator('#tab-why[role="tab"]')
        assert tab_play.inner_text() == "Play"
        assert tab_why.inner_text() == "Why & Compare"
        assert tab_play.get_attribute("aria-selected") == "true"
        assert tab_play.get_attribute("tabindex") == "0"
        assert tab_why.get_attribute("aria-selected") == "false"
        assert tab_why.get_attribute("tabindex") == "-1"
        assert tab_play.bounding_box()["height"] >= 44
        assert tab_why.bounding_box()["height"] >= 44

        # Verify card placement and visibility on Play tab
        assert page.locator('#result-play[role="tabpanel"]').is_visible()
        assert not page.locator('#result-why[role="tabpanel"]').is_visible()
        play_headings = [h.inner_text() for h in page.locator("#result-play > .card h2").all()]
        assert play_headings[0] == "Take this loadout"
        assert any(h.startswith("How to play ") for h in play_headings)
        assert any(h.startswith("Incarnon form") for h in play_headings)
        assert "Missions and tips" in play_headings
        assert "Tips, mods and arcanes" in play_headings
        assert "How did it go?" in play_headings
        assert page.locator("#result-panel > .contact").is_visible(), "Contact must be visible on Play tab"

        # Switch to Why & Compare via click: scroll position must not jump and focus stays on #tab-why
        page.evaluate("window.scrollTo(0, 40)")
        y_before = page.evaluate("window.scrollY")
        tab_why.click()
        assert tab_why.get_attribute("aria-selected") == "true"
        assert tab_why.get_attribute("tabindex") == "0"
        assert tab_play.get_attribute("aria-selected") == "false"
        assert tab_play.get_attribute("tabindex") == "-1"
        assert page.evaluate("window.scrollY") == y_before, "Tab switch must not jump scroll position"
        assert not page.locator("#result-play").is_visible()
        assert page.locator("#result-why").is_visible()
        why_headings = [h.inner_text() for h in page.locator("#result-why > .card h2").all()]
        assert any(h.startswith("Why ") for h in why_headings)
        assert "What skipping gains you" in why_headings
        assert any(h.startswith("Compare all options") for h in why_headings)
        assert any(h.startswith("Similar runs") for h in why_headings)
        assert page.locator("#result-panel > .contact").is_visible(), "Contact must stay visible on Why & Compare tab"

        # Keyboard navigation: ArrowLeft -> Play, End -> Why & Compare, Home -> Play, ArrowRight -> Why & Compare
        tab_why.focus()
        page.keyboard.press("ArrowLeft")
        assert page.evaluate("document.activeElement.id") == "tab-play"
        assert tab_play.get_attribute("aria-selected") == "true"
        page.keyboard.press("End")
        assert page.evaluate("document.activeElement.id") == "tab-why"
        assert tab_why.get_attribute("aria-selected") == "true"
        page.keyboard.press("Home")
        assert page.evaluate("document.activeElement.id") == "tab-play"
        assert tab_play.get_attribute("aria-selected") == "true"
        page.keyboard.press("ArrowRight")
        assert page.evaluate("document.activeElement.id") == "tab-why"
        assert tab_why.get_attribute("aria-selected") == "true"

        # Mode switch resets tab to Play
        page.click('[data-act="setMode"][data-arg="ETA"]')
        page.click('[data-act="setMode"][data-arg="EDA"]')
        assert page.locator("#tab-play").get_attribute("aria-selected") == "true", "Mode switch must reset to Play"

        # Cross-tab link from Play to Why & Compare switches tabs automatically
        page.evaluate("""() => {
          const a = document.createElement('a');
          a.id = 'test-cross-link';
          a.href = '#result-why';
          a.textContent = 'Jump to Why';
          document.querySelector('#result-play .hero').appendChild(a);
        }""")
        page.click("#test-cross-link")
        assert page.locator("#tab-why").get_attribute("aria-selected") == "true", "Cross-tab link must switch to Why & Compare"
        assert page.locator("#result-why").is_visible()

        # Returning from Input via bottom bar after changing an item opens Play again
        page.click("#bottom-bar a")
        page.wait_for_function("document.body.dataset.view === 'input'")
        page.locator('[data-act="setState"]').first.click()
        page.click("#bottom-bar a")
        page.wait_for_function("document.body.dataset.view === 'result'")
        assert page.locator("#tab-play").get_attribute("aria-selected") == "true", "Opening Result from bottom bar must open Play"
        assert page.locator("#result-play").is_visible()

        # New week resets tab to Play
        page.click("#tab-why")
        page.click("#bottom-bar a")
        page.wait_for_function("document.body.dataset.view === 'input'")
        page.click('[data-act="newWeek"]')
        page.fill("#quick", "Saryn, Latron, Nukor, Galatine")
        page.press("#quick", "Enter")
        page.click("#bottom-bar a")
        page.wait_for_function("document.body.dataset.view === 'result'")
        assert page.locator("#tab-play").get_attribute("aria-selected") == "true", "New week must reset to Play"
        ctx.close()

        # 2. Foldable "How to play" and "Incarnon form" cards: independent, persistent, keyboard/focus/scroll safe
        ctx, page = open_page(390, 844)
        frame_btn = page.locator('[data-act="toggleFold"][data-arg="frame"]')
        weapon_btn = page.locator('[data-act="toggleFold"][data-arg="weapon"]')
        assert frame_btn.get_attribute("aria-expanded") == "true"
        assert weapon_btn.get_attribute("aria-expanded") == "true"
        assert page.locator("#frame-tip-body").is_visible()
        assert page.locator("#weapon-tip-body").is_visible()
        assert frame_btn.bounding_box()["height"] >= 44
        assert weapon_btn.bounding_box()["height"] >= 44

        # Fold How to play via keyboard without jumping focus or scroll
        page.evaluate("window.scrollTo(0, 120)")
        y_fold = page.evaluate("window.scrollY")
        frame_btn.focus()
        page.keyboard.press("Enter")
        assert frame_btn.get_attribute("aria-expanded") == "false"
        assert not page.locator("#frame-tip-body").is_visible()
        assert weapon_btn.get_attribute("aria-expanded") == "true", "Folding frame tip must not fold Incarnon tip"
        assert page.evaluate("document.activeElement.dataset.arg") == "frame", "Focus must stay on toggle button"
        assert page.evaluate("window.scrollY") == y_fold, "Folding must not jump scroll position"

        # "?" button on Incarnon card opens help without folding Incarnon card
        page.click('[data-act="toggleTerm"][data-arg="incarnon"]')
        assert page.locator(".weapon-tip .help-box").is_visible()
        assert weapon_btn.get_attribute("aria-expanded") == "true"

        # Persisted in archimedea-advisor-1 and restored after reload
        saved = page.evaluate("JSON.parse(localStorage.getItem('archimedea-advisor-1'))")
        assert saved.get("folded") == {"frame": True}, f"Unexpected folded state: {saved.get('folded')}"
        page.reload()
        page.wait_for_selector("#result-panel .hero")
        assert page.locator('[data-act="toggleFold"][data-arg="frame"]').get_attribute("aria-expanded") == "false"
        assert not page.locator("#frame-tip-body").is_visible()
        assert page.locator('[data-act="toggleFold"][data-arg="weapon"]').get_attribute("aria-expanded") == "true"

        # Fold Incarnon too, then unfold both -> folded key removed
        page.locator('[data-act="toggleFold"][data-arg="weapon"]').click()
        assert not page.locator("#weapon-tip-body").is_visible()
        saved2 = page.evaluate("JSON.parse(localStorage.getItem('archimedea-advisor-1'))")
        assert saved2.get("folded") == {"frame": True, "weapon": True}
        page.locator('[data-act="toggleFold"][data-arg="frame"]').click()
        page.locator('[data-act="toggleFold"][data-arg="weapon"]').click()
        saved3 = page.evaluate("JSON.parse(localStorage.getItem('archimedea-advisor-1'))")
        assert "folded" not in saved3, f"Unfolding both should clear folded key: {saved3.get('folded')}"
        ctx.close()

        # 3. Broken saved folded values must not hurt; folded must never be sent or exported with a run
        for bad in [None, "yes", 123, [True], {"frame": "yes", "weapon": 0, "other": True}]:
            raw = json.dumps({
                "mode": "EDA", "theme": "dark", "goal": 34, "solo": 0, "guideClosed": True,
                "folded": bad,
                "backup": [], "spare": {"P": [], "S": [], "M": []},
                "owned": {}, "links": {}, "ownRuns": [], "addedRuns": [], "withdraw": [],
                "EDA": {
                    "F": ["Saryn"], "P": ["Latron"], "S": ["Nukor"], "M": ["Galatine"],
                    "buffs": {"F": "", "P": "", "S": "", "M": ""}, "mods": [],
                    "missions": [{"n": "", "dev": "", "risks": ["", ""]}] * 3
                },
                "ETA": {
                    "F": [], "P": [], "S": [], "M": [],
                    "buffs": {"F": "", "P": "", "S": "", "M": ""}, "mods": [],
                    "missions": [{"n": "", "dev": "", "risks": ["", ""]}] * 3
                }
            })
            ctx, page = open_page(390, 844, storage=raw)
            assert page.locator('[data-act="toggleFold"][data-arg="frame"]').get_attribute("aria-expanded") == "true"
            assert page.locator('[data-act="toggleFold"][data-arg="weapon"]').get_attribute("aria-expanded") == "true"
            ctx.close()

        # Verify folded is not in exported run JSON or "What is sent?"
        own_week = json.dumps({
            "mode": "EDA", "theme": "dark", "goal": 34, "solo": 0, "guideClosed": True,
            "folded": {"frame": True, "weapon": True},
            "backup": [], "spare": {"P": [], "S": [], "M": []},
            "owned": {}, "links": {}, "ownRuns": [], "addedRuns": [], "withdraw": [],
            "EDA": {
                "F": ["Saryn", "Koumei", "Excalibur"], "P": ["Latron", "Cernos", "Grinlok"],
                "S": ["Nukor", "Afuris", "Zakti"], "M": ["Galatine", "Tekko", "Sydon"],
                "buffs": {"F": "", "P": "", "S": "", "M": ""}, "mods": ["Hypersensitive"],
                "missions": [{"n": "", "dev": "", "risks": ["", ""]}] * 3
            },
            "ETA": {
                "F": [], "P": [], "S": [], "M": [],
                "buffs": {"F": "", "P": "", "S": "", "M": ""}, "mods": [],
                "missions": [{"n": "", "dev": "", "risks": ["", ""]}] * 3
            }
        })
        ctx, page = open_page(1440, 900, storage=own_week, hash_part="")
        # Desktop (>= 1000 px): tabs hidden, both groups visible, no role=tabpanel
        assert not page.locator("#result-panel .result-tabs").is_visible(), "Tabs must be hidden at >= 1000 px"
        assert page.locator("#result-play").is_visible() and page.locator("#result-why").is_visible()
        assert page.locator("#result-play").get_attribute("role") is None
        assert page.locator("#result-why").get_attribute("role") is None
        page.click('[data-act="setFeedback"][data-arg="g"]')
        run_saved = page.evaluate("JSON.parse(localStorage.getItem('archimedea-advisor-1')).ownRuns[0]")
        assert "folded" not in run_saved, f"folded must not be saved on a run: {run_saved}"
        assert "folded" not in page.locator(".share").inner_text().lower()
        ctx.close()

        # 4. Layout matrix: 390x844, 768x1024, 1440x900, and sideways phone with notch (844x390), both modes & themes
        viewports = [
            (390, 844, None),
            (768, 1024, None),
            (1440, 900, None),
            (844, 390, {"top": 0, "right": 59, "bottom": 21, "left": 59}),
        ]
        for w, h, insets in viewports:
            ctx, page = open_page(w, h, hash_part="#input")
            if insets and browser_name == "chromium":
                cdp = ctx.new_cdp_session(page)
                cdp.send("Emulation.setSafeAreaInsetsOverride", {"insets": insets})
            page.click('[data-act="closeGuide"]')
            page.click('[data-act="setMode"][data-arg="ETA"]')
            page.fill("#quick", "Saryn, Latron, Nukor, Galatine")
            page.press("#quick", "Enter")
            for mode in ("EDA", "ETA"):
                page.click(f'[data-act="setMode"][data-arg="{mode}"]')
                for theme in ("dark", "light"):
                    page.evaluate(f"""() => {{
                      const b = document.querySelector('[data-act="setTheme"][data-arg="{theme}"]');
                      if (b) b.click();
                    }}""")
                    if w < 1000 and page.evaluate("document.body.dataset.view") != "result":
                        page.click("#bottom-bar a")
                        page.wait_for_function("document.body.dataset.view === 'result'")
                    tabs_to_check = ("play", "why") if w < 1000 else ("all",)
                    for tname in tabs_to_check:
                        if tname in ("play", "why"):
                            page.click(f"#tab-{tname}")
                        m = page.evaluate("""() => {
                          const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
                          const tabs = document.querySelector('#result-panel .result-tabs');
                          const tabsVis = tabs && getComputedStyle(tabs).display !== 'none';
                          const tabBtns = tabsVis ? [...tabs.querySelectorAll('button')] : [];
                          const minTabH = tabBtns.length ? Math.min(...tabBtns.map(b => b.getBoundingClientRect().height)) : 44;
                          const minTabFont = tabBtns.length ? Math.min(...tabBtns.map(b => parseFloat(getComputedStyle(b).fontSize))) : 15;
                          const foldBtns = [...document.querySelectorAll('[data-act="toggleFold"]')].filter(b => b.offsetParent);
                          const minFoldH = foldBtns.length ? Math.min(...foldBtns.map(b => b.getBoundingClientRect().height)) : 44;
                          return { overflow, tabsVis, minTabH, minTabFont, minFoldH };
                        }""")
                        assert not m["overflow"], f"Overflow at {w}x{h} {mode} {theme} {tname}: {m}"
                        assert m["tabsVis"] == (w < 1000), f"Tab visibility mismatch at {w}x{h}: {m}"
                        assert m["minTabH"] >= 44, f"Tab button < 44px at {w}x{h}: {m}"
                        assert m["minTabFont"] >= 14, f"Tab font < 14px at {w}x{h}: {m}"
                        assert m["minFoldH"] >= 44, f"Fold heading < 44px at {w}x{h}: {m}"
            ctx.close()

        assert not errors, errors
        browser.close()
    print("browser result tabs ok")


if __name__ == "__main__":
    main()
