# python3 test/browser_shorter_tips.py
# Tests the three fixes from task 38:
# 1. "Every week" tips in "Tips, mods and arcanes" are folded as <details class="tips-always"> ("Good to know every week (N)"),
#    closed by default, after this week's restriction tips, and stay open across re-renders.
# 2. In the hero weapon boxes at 360 px, "Kitgun (Secondary)" wraps cleanly as ["Kitgun ", "(Secondary)"] without an orphan ")".
# 3. WeekNotice guides newcomers to add equipment when no equipment is entered yet, and switches back once an item is added.
# Also checks 360, 390, 768 and 1440 px in both modes and both themes for overflow, tap targets (>= 44 px) and text (>= 14 px).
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

        # 1. Folded "Every week" tips in "Tips, mods and arcanes" (390x844).
        page = open_page(390, 844)
        page.click("#bottom-bar a")
        page.wait_for_function("document.body.dataset.view === 'result'")
        tips_card = page.locator("#result-panel .card", has_text="Tips, mods and arcanes")
        always = tips_card.locator(".tips-always")
        assert always.count() == 1
        assert always.get_attribute("open") is None, "Every week tips must start collapsed"
        summary = always.locator("> summary")
        assert summary.inner_text().startswith("Good to know every week (")
        assert summary.bounding_box()["height"] >= 44
        # Restriction tips come before the folded "Good to know every week" row.
        lis = tips_card.locator(".tips > li")
        assert lis.count() >= 2
        assert lis.last.locator(".tips-always").count() == 1, "Every week row must come after restriction tips"

        collapsed_h = tips_card.bounding_box()["height"]
        summary.click()
        assert always.get_attribute("open") is not None
        expanded_h = tips_card.bounding_box()["height"]
        assert expanded_h > collapsed_h + 400, f"expected Tips card to expand: {collapsed_h} -> {expanded_h}"
        # Stays open across a re-render (theme switch).
        page.click('[data-act="setTheme"]')
        assert always.get_attribute("open") is not None, ".tips-always must stay open after re-render"

        # 3. WeekNotice copy when empty vs when an item is entered.
        page.click("#bottom-bar a")
        page.wait_for_function("document.body.dataset.view === 'input'")
        assert "Sample week" in page.locator(".notice p").inner_text()
        page.click('[data-act="loadWeek"]')
        page.wait_for_function("!document.querySelector('.notice p').innerText.includes('Sample week')")
        empty_notice = page.locator(".notice p").inner_text()
        assert "Add your offered equipment" in empty_notice and "Built" not in empty_notice, empty_notice
        page.fill("#quick", "Dante")
        page.press("#quick", "Enter")
        filled_notice = page.locator(".notice p").inner_text()
        assert "Built" in filled_notice, filled_notice
        page.close()

        # 2. Hero weapon box wrapping for "Kitgun (Secondary)" at 360 px (both normal and main weapon).
        p360 = open_page(360, 844)
        p360.click('[data-act="newWeek"]')
        p360.click('[data-act="setGoal"][data-arg="37"]')
        p360.fill("#quick", "Dante, Torid, Kitgun (Secondary), Sirius & Orion")
        p360.press("#quick", "Enter")
        p360.click("#bottom-bar a")
        p360.wait_for_function("document.body.dataset.view === 'result'")
        lines = p360.evaluate("""() => {
          const strong = [...document.querySelectorAll('.loadout .weapon strong')].find(el => el.textContent.includes('Kitgun'));
          const tn = strong.firstChild;
          const out = [];
          let curTop = null, cur = '';
          for (let i = 0; i < tn.length; i++) {
            const r = document.createRange();
            r.setStart(tn, i); r.setEnd(tn, i + 1);
            const top = Math.round(r.getBoundingClientRect().top);
            if (curTop === null || Math.abs(top - curTop) > 2) {
              if (cur) out.push(cur);
              curTop = top; cur = tn.textContent[i];
            } else {
              cur += tn.textContent[i];
            }
          }
          if (cur) out.push(cur);
          return out;
        }""")
        assert lines == ["Kitgun ", "(Secondary)"], f"unexpected wrap at 360px: {lines}"
        p360.close()

        # 4. Full viewport / mode / theme matrix: 360, 390, 768, 1440 px, EDA & ETA, dark & light.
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
                          const sum = document.querySelector('#result-panel .tips-always > summary');
                          const sumRect = sum && sum.offsetParent ? sum.getBoundingClientRect() : null;
                          const sumSize = sumRect ? parseFloat(getComputedStyle(sum).fontSize) : 16;
                          const noticeP = document.querySelector('.notice p');
                          const noticeSize = noticeP && noticeP.offsetParent ? parseFloat(getComputedStyle(noticeP).fontSize) : 16;
                          const weaponStrongs = [...document.querySelectorAll('.loadout .weapon strong')].filter(el => el.offsetParent);
                          const smallWeapon = weaponStrongs.find(el => parseFloat(getComputedStyle(el).fontSize) < 14);
                          return {
                            overflow,
                            sumHeight: sumRect ? sumRect.height : 44,
                            sumSize,
                            noticeSize,
                            smallWeapon: smallWeapon ? smallWeapon.textContent : null,
                          };
                        }""")
                        assert not metrics["overflow"], f"Overflow at {w}x{h} {mode} {theme} {view}: {metrics}"
                        assert metrics["sumHeight"] >= 44, f"Summary < 44px at {w}x{h}: {metrics}"
                        assert metrics["sumSize"] >= 14, f"Summary text < 14px at {w}x{h}: {metrics}"
                        assert metrics["noticeSize"] >= 14, f"Notice text < 14px at {w}x{h}: {metrics}"
                        assert not metrics["smallWeapon"], f"Weapon text < 14px at {w}x{h}: {metrics}"
            vp.close()

        assert not errors, errors
        browser.close()
    print("browser shorter tips ok")


if __name__ == "__main__":
    main()
