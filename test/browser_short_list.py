# python3 test/browser_short_list.py
# Tests the compact inline link button in EquipmentItem (task 33):
# - 44x44 px link button with clear aria-label, marked when a link is saved
# - Add build link form hidden until tapped; saved links stay one tap away
# - Digital Extremes stats link in "Data and method"
# - Clean layout with long names at 360, 390, 768 and 1440 px in both modes and both themes
import os, re, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + ROOT + "/index.html"


def main():
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    with sync_playwright() as p:
        browser = p.chromium.launch(**({"executable_path": chrome} if chrome else {}))
        errors = []

        def open_page(width=390, height=844):
            page = browser.new_context(viewport={"width": width, "height": height}).new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route(re.compile("^https://"), lambda r: r.abort())
            page.goto(URL)
            page.click('[data-act="closeGuide"]')
            return page

        # 1. Link button behavior: form hidden initially, opens on tap, saves link, marked with has-links,
        #    saved link reachable with one tap, and removable; Digital Extremes stats link present in #method.
        page = open_page(390, 844)
        assert page.locator("#selection .link-form").count() == 0, "link form must be hidden until tapped"
        link_btn = page.locator('[data-act="toggleLink"][data-arg="link:FSaryn"]')
        assert link_btn.count() == 1
        assert "Saryn" in (link_btn.get_attribute("aria-label") or "")
        assert link_btn.get_attribute("aria-expanded") == "false"
        assert "has-links" not in (link_btn.get_attribute("class") or "")

        # Tap link button -> form opens beneath Saryn.
        link_btn.click()
        assert link_btn.get_attribute("aria-expanded") == "true"
        assert page.locator('form.link-form[data-link-key="FSaryn"]').count() == 1
        page.fill('form.link-form[data-link-key="FSaryn"] input[name="u"]', "https://overframe.gg/items/arsenal/1/saryn/")
        page.fill('form.link-form[data-link-key="FSaryn"] input[name="t"]', "SP Saryn")
        page.click('form.link-form[data-link-key="FSaryn"] button[type="submit"]')

        # After saving: form closes, link button is marked (has-links), saved link is visible with one tap.
        assert page.locator('form.link-form[data-link-key="FSaryn"]').count() == 0
        assert "has-links" in (link_btn.get_attribute("class") or "")
        assert "1 saved build link" in (link_btn.get_attribute("aria-label") or "")
        saved_a = page.locator('.build-item a[href="https://overframe.gg/items/arsenal/1/saryn/"]')
        assert saved_a.is_visible() and saved_a.text_content() == "SP Saryn"
        assert saved_a.bounding_box()["height"] >= 44

        # Removing the link clears has-links and hides .item-links again.
        page.locator('[data-act="removeLink"][data-arg="FSaryn"]').click()
        assert "has-links" not in (link_btn.get_attribute("class") or "")
        assert page.locator('.build-item').count() == 0

        # Digital Extremes stats link in "Data and method".
        stats_href = page.locator('#method a[href="https://www.warframe.com/en/community/stats"]')
        assert stats_href.count() == 1, "missing Digital Extremes stats link in #method"
        page.close()

        # 2. Layout, tap targets (>= 44x44 px), text size (>= 14 px), and zero horizontal overflow
        #    at 360, 390, 768 and 1440 px in both modes and both themes, with long names.
        for w, h in [(360, 844), (390, 844), (768, 1024), (1440, 900)]:
            vp = open_page(w, h)
            # Replace items with long names ("Sirius & Orion", "Kitgun (Secondary)", "Kitgun (Primary)").
            vp.fill("#quick", "Sirius & Orion, Kitgun (Primary), Kitgun (Secondary), Zaw")
            vp.press("#quick", "Enter")
            for mode in ("EDA", "ETA"):
                vp.click(f'[data-act="setMode"][data-arg="{mode}"]')
                if mode == "ETA":
                    vp.fill("#quick", "Sirius & Orion, Kitgun (Primary), Kitgun (Secondary), Zaw")
                    vp.press("#quick", "Enter")
                for theme in ("dark", "light"):
                    vp.evaluate(f"""() => {{
                      const b = document.querySelector('[data-act="setTheme"][data-arg="{theme}"]');
                      if (b) b.click();
                    }}""")
                    metrics = vp.evaluate("""() => {
                      const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
                      const btns = [...document.querySelectorAll('#selection .states button')];
                      const smallBtn = btns.find(el => {
                        const r = el.getBoundingClientRect();
                        return r.width < 44 || r.height < 44;
                      });
                      const items = [...document.querySelectorAll('#selection .item')];
                      const itemOverflow = items.some(el => el.scrollWidth > el.clientWidth + 1);
                      const texts = [...document.querySelectorAll('#selection .item strong, #selection .item .muted')];
                      const smallText = texts.find(el => parseFloat(getComputedStyle(el).fontSize) < 14);
                      // Check that no item name is split inside a single word (e.g. "Kitgun (Second-ary)").
                      let splitWord = null;
                      for (const el of document.querySelectorAll('#selection .item-title strong')) {
                        const prev = el.style.overflowWrap;
                        el.style.overflowWrap = 'normal';
                        if (el.scrollWidth > el.clientWidth + 1) splitWord = el.textContent;
                        el.style.overflowWrap = prev;
                      }
                      return {
                        overflow,
                        itemOverflow,
                        smallBtn: smallBtn ? smallBtn.outerHTML.slice(0, 80) : null,
                        smallText: smallText ? smallText.outerHTML.slice(0, 80) : null,
                        splitWord
                      };
                    }""")
                    assert not metrics["overflow"] and not metrics["itemOverflow"], f"Overflow at {w}x{h} {mode} {theme}: {metrics}"
                    assert not metrics["smallBtn"], f"Button < 44x44 at {w}x{h}: {metrics['smallBtn']}"
                    assert not metrics["smallText"], f"Text < 14px at {w}x{h}: {metrics['smallText']}"
                    assert not metrics["splitWord"], f"Word split at {w}x{h} {mode} {theme}: {metrics['splitWord']}"
            vp.close()

        assert not errors, errors
        browser.close()
    print("browser short list ok")


if __name__ == "__main__":
    main()
