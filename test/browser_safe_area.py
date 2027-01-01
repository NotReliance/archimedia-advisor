"""Checks iPhone/tablet safe-area insets in portrait, landscape, and wide landscape via Chromium CDP.
Run: python3 test/browser_safe_area.py
Uses Emulation.setSafeAreaInsetsOverride (Chromium CDP only; skips cleanly under Firefox/WebKit).
"""
import os, re
from playwright.sync_api import sync_playwright
from browser_helper import browser_name, launch_browser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + ROOT + "/index.html"

CASES = [
    # (label, width, height, insets, expect_bottom_bar)
    ("portrait phone", 390, 844, {"top": 59, "bottom": 34, "left": 0, "right": 0}, True),
    ("landscape phone", 844, 390, {"top": 0, "bottom": 21, "left": 59, "right": 59}, True),
    ("landscape wide", 1024, 480, {"top": 24, "bottom": 20, "left": 59, "right": 59}, False),
]


def main():
    if browser_name() != "chromium":
        print(f"browser safe area skipped ({browser_name()} has no CDP)")
        return

    with sync_playwright() as p:
        browser = launch_browser(p)
        errors = []
        for label, w, h, insets, has_bar in CASES:
            ctx = browser.new_context(viewport={"width": w, "height": h})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route(re.compile(r"^https://"), lambda r: r.abort())

            cdp = ctx.new_cdp_session(page)
            cdp.send("Emulation.setSafeAreaInsetsOverride", {
                "insets": {
                    "top": insets["top"], "topMax": insets["top"],
                    "bottom": insets["bottom"], "bottomMax": insets["bottom"],
                    "left": insets["left"], "leftMax": insets["left"],
                    "right": insets["right"], "rightMax": insets["right"],
                }
            })

            page.goto(URL, wait_until="load")
            page.keyboard.press("Tab")  # first Tab focuses .skip-link with :focus-visible
            skip = page.evaluate("""() => {
              const r = document.querySelector('.skip-link').getBoundingClientRect();
              return { left: r.left, top: r.top };
            }""")
            page.click('[data-act="closeGuide"]')

            m = page.evaluate("""({ hasBar }) => {
              const rect = sel => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
              };
              const headerLogo = rect('#header .logo');
              const headerActions = rect('#header .header-actions');
              const firstCard = rect('#main section.card');
              const barLink = hasBar ? rect('#bottom-bar a') : null;
              const skip = rect('.skip-link');
              const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;

              let lastCardBottom = 0, barTop = window.innerHeight;
              if (hasBar) {
                window.scrollTo(0, document.body.scrollHeight);
                const bar = document.getElementById('bottom-bar');
                barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
                const cards = [...document.querySelectorAll('#main section.card, #main footer')]
                  .filter(e => e.getBoundingClientRect().height > 0);
                if (cards.length) lastCardBottom = cards[cards.length - 1].getBoundingClientRect().bottom;
                window.scrollTo(0, 0);
              }
              const panels = [...document.querySelectorAll('#main .panel')]
                .filter(e => e.getBoundingClientRect().width > 0)
                .map(e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right }; });
              return { headerLogo, headerActions, firstCard, barLink, skip, overflow, lastCardBottom, barTop, panels };
            }""", {"hasBar": has_bar})

            top, bottom, left, right = insets["top"], insets["bottom"], insets["left"], insets["right"]
            assert not m["overflow"], f"{label}: horizontal overflow"
            assert m["headerLogo"]["top"] >= top, f"{label}: logo top {m['headerLogo']['top']} < {top}"
            assert m["headerLogo"]["left"] >= left, f"{label}: logo left {m['headerLogo']['left']} < {left}"
            assert m["headerActions"]["right"] <= w - right + 0.5, f"{label}: header actions right {m['headerActions']['right']} > {w - right}"
            assert m["firstCard"]["left"] >= left, f"{label}: card left {m['firstCard']['left']} < {left}"
            assert m["firstCard"]["right"] <= w - right + 0.5, f"{label}: card right {m['firstCard']['right']} > {w - right}"
            assert skip["top"] >= top, f"{label}: skip-link top {skip['top']} < {top}"
            assert skip["left"] >= left, f"{label}: skip-link left {skip['left']} < {left}"

            if has_bar:
                assert m["barLink"]["left"] >= left, f"{label}: bottom bar left {m['barLink']['left']} < {left}"
                assert m["barLink"]["right"] <= w - right + 0.5, f"{label}: bottom bar right {m['barLink']['right']} > {w - right}"
                assert m["barLink"]["bottom"] <= h - bottom + 0.5, f"{label}: bottom bar bottom {m['barLink']['bottom']} > {h - bottom}"
                assert m["lastCardBottom"] <= m["barTop"] + 2, f"{label}: last card {m['lastCardBottom']} hidden behind bottom bar {m['barTop']}"
            else:
                assert min(p["left"] for p in m["panels"]) >= left, f"{label}: wide panel left < {left}"
                assert max(p["right"] for p in m["panels"]) <= w - right + 0.5, f"{label}: wide panel right > {w - right}"

            ctx.close()

        assert not errors, errors
        browser.close()
    print("browser safe area ok")


if __name__ == "__main__":
    main()
