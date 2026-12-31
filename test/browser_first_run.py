# python3 test/browser_first_run.py
# Tests the three newcomer fixes on a phone (task 35):
# 1. Quick entry sits right below Missions (above Goal and Notice) and stays visible after "Load this week".
# 2. Quick entry announces "Added N item(s)." when items go in cleanly, and #bottom-bar visibly shows "Result" / "Input".
# 3. ReasoningPanel keeps only the top item open and folds the remaining items under "Why the other N items?",
#    staying open across re-renders.
# Also checks 360, 390, 768 and 1440 px in both modes and both themes for overflow, tap targets (>= 44 px),
# text size (>= 14 px), and clearance above the sticky bottom bar.
import os, re, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + ROOT + "/index.html"
WEEKLY = open(os.path.join(ROOT, "test/archimedeas-2026-12-28.json"), encoding="utf-8").read()


def main():
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    with sync_playwright() as p:
        browser = p.chromium.launch(**({"executable_path": chrome} if chrome else {}))
        errors = []

        def open_page(width=390, height=844):
            page = browser.new_context(viewport={"width": width, "height": height}).new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            def route_handler(route):
                if "api.warframestat.us" in route.request.url:
                    route.fulfill(status=200, content_type="application/json", body=WEEKLY)
                else:
                    route.abort()
            page.route(re.compile("^https://"), route_handler)
            page.goto(URL)
            page.click('[data-act="closeGuide"]')
            return page

        # 1-3. Newcomer walkthrough on a 390x844 phone.
        page = open_page(390, 844)
        page.click('[data-act="loadWeek"]')
        page.wait_for_function("!document.querySelector('.notice p').innerText.includes('Sample week')")

        # Fix 1: Quick entry is directly below Missions, above Goal and Notice, and visible above #bottom-bar.
        m_box = page.locator(".missions").bounding_box()
        q_box = page.locator("#quick-card").bounding_box()
        g_box = page.locator("#week-options .goal").bounding_box()
        n_box = page.locator("#week-options .notice").bounding_box()
        bar_box = page.locator("#bottom-bar a").bounding_box()
        assert m_box["y"] + m_box["height"] <= q_box["y"], f"quick-card should be below missions: {m_box} vs {q_box}"
        assert q_box["y"] + q_box["height"] <= g_box["y"], f"goal should be below quick-card: {q_box} vs {g_box}"
        assert g_box["y"] + g_box["height"] <= n_box["y"], f"notice should be below goal: {g_box} vs {n_box}"
        assert q_box["y"] + q_box["height"] <= bar_box["y"], f"quick-card should fit above bottom bar: {q_box} vs {bar_box}"

        # Fix 2a: Quick entry shows confirmation for clean adds (singular and plural).
        page.fill("#quick", "Dante")
        page.press("#quick", "Enter")
        assert page.locator("#message").inner_text() == "Added 1 item."
        page.fill("#quick", "Saryn, Revenant, Torid, Latron, Burston, Laetum, Nukor, Epitaph, Glaive, Hate, Galatine")
        page.press("#quick", "Enter")
        assert page.locator("#message").inner_text() == "Added 11 items."

        # Fix 2b: Sticky bottom bar visibly shows "Result" on Input and "Input" on Result.
        action_el = page.locator("#bottom-bar .bar-action")
        assert action_el.is_visible() and action_el.inner_text() == "Result"
        assert bar_box["height"] >= 44
        page.click("#bottom-bar a")
        page.wait_for_function("document.body.dataset.view === 'result'")
        assert action_el.is_visible() and action_el.inner_text() == "Input"

        # Fix 3: ReasoningPanel keeps only the top item open and folds the other 3 into .why-more.
        why_details = page.locator("#result-panel .why-more")
        assert why_details.count() == 1
        assert why_details.get_attribute("open") is None, ".why-more should start collapsed"
        summary = page.locator("#result-panel .why-more > summary")
        assert summary.inner_text() == "Why the other 3 items?"
        sum_box = summary.bounding_box()
        assert sum_box["height"] >= 44, f"summary tap target too small: {sum_box}"

        # Tapping opens .why-more and it stays open across a re-render (theme switch).
        why_card = page.locator("#result-panel .card", has=page.locator(".why-more"))
        collapsed_h = why_card.bounding_box()["height"]
        summary.click()
        assert why_details.get_attribute("open") is not None
        expanded_h = why_card.bounding_box()["height"]
        assert expanded_h > collapsed_h + 200, f"expected card to expand: {collapsed_h} -> {expanded_h}"
        page.click('[data-act="setTheme"]')
        assert why_details.get_attribute("open") is not None, ".why-more must stay open after re-render"
        page.close()

        # 4. Layout, tap targets, text size, and bottom-bar clearance across viewports, modes, and themes.
        for w, h in [(360, 844), (390, 844), (768, 1024), (1440, 900)]:
            vp = open_page(w, h)
            for mode in ("EDA", "ETA"):
                vp.click(f'[data-act="setMode"][data-arg="{mode}"]')
                for theme in ("dark", "light"):
                    vp.evaluate(f"""() => {{
                      const b = document.querySelector('[data-act="setTheme"][data-arg="{theme}"]');
                      if (b) b.click();
                    }}""")
                    views = ("input", "result") if w <= 1040 else ("input",)
                    for view in views:
                        if w <= 1040:
                            cur = vp.evaluate("document.body.getAttribute('data-view')")
                            if cur != view:
                                vp.click("#bottom-bar a")
                                vp.wait_for_function(f"document.body.dataset.view === '{view}'")
                        metrics = vp.evaluate("""() => {
                          const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
                          const bar = document.querySelector('#bottom-bar a');
                          const barStyle = bar ? getComputedStyle(document.querySelector('#bottom-bar')) : null;
                          const barVisible = barStyle && barStyle.display !== 'none';
                          const barRect = barVisible ? bar.getBoundingClientRect() : null;
                          const barAction = barVisible ? document.querySelector('#bottom-bar .bar-action') : null;
                          const barActionSize = barAction ? parseFloat(getComputedStyle(barAction).fontSize) : 16;
                          const whySum = document.querySelector('#result-panel .why-more > summary');
                          const whyRect = whySum && whySum.offsetParent ? whySum.getBoundingClientRect() : null;
                          const whySize = whyRect ? parseFloat(getComputedStyle(whySum).fontSize) : 16;
                          const msgEl = document.querySelector('#message');
                          const msgSize = msgEl ? parseFloat(getComputedStyle(msgEl).fontSize) : 16;
                          return {
                            overflow,
                            barVisible,
                            barHeight: barRect ? barRect.height : 44,
                            barActionSize,
                            whyHeight: whyRect ? whyRect.height : 44,
                            whySize,
                            msgSize,
                          };
                        }""")
                        assert not metrics["overflow"], f"Overflow at {w}x{h} {mode} {theme} {view}: {metrics}"
                        assert metrics["barHeight"] >= 44, f"Bottom bar < 44px at {w}x{h}: {metrics}"
                        assert metrics["barActionSize"] >= 14, f"Bottom bar action text < 14px at {w}x{h}: {metrics}"
                        assert metrics["whyHeight"] >= 44, f"Why summary < 44px at {w}x{h}: {metrics}"
                        assert metrics["whySize"] >= 14, f"Why summary text < 14px at {w}x{h}: {metrics}"
                        assert metrics["msgSize"] >= 14, f"Message text < 14px at {w}x{h}: {metrics}"

                        # On phones, verify nothing at the bottom of the page is hidden behind #bottom-bar.
                        if w <= 390:
                            cleared = vp.evaluate("""() => {
                              window.scrollTo(0, document.documentElement.scrollHeight);
                              const bar = document.querySelector('#bottom-bar').getBoundingClientRect();
                              const panel = document.body.getAttribute('data-view') === 'result'
                                ? document.querySelector('#result-panel')
                                : document.querySelector('#input-panel');
                              const cards = [...panel.querySelectorAll('.card')].filter(c => c.offsetParent);
                              const last = cards[cards.length - 1];
                              return !last || last.getBoundingClientRect().bottom <= bar.top + 1;
                            }""")
                            assert cleared, f"Last card hidden behind bottom bar at {w}x{h} {mode} {theme} {view}"
            vp.close()

        assert not errors, errors
        browser.close()
    print("browser first run ok")


if __name__ == "__main__":
    main()
