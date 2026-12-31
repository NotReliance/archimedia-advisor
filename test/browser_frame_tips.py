# python3 test/browser_frame_tips.py
# Tests task 42 (Warframe tips in the app):
# 1. Recommended Warframe shows "How to play <Name>" directly below the hero card with >= 16 px text and Wiki link.
# 2. Backup Warframes also show their "How to play <Name>" card and Wiki link when recommended.
# 3. "Compare all options" shows each offered Warframe's tip inside its opened row (and none for weapons).
# 4. Checks 360, 390, 768 and 1440 px in both modes (EDA & ETA, including long name "Sirius & Orion") and both themes.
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
            page.route(re.compile("^https://"), lambda route: route.abort())
            page.goto(URL)
            page.click('[data-act="closeGuide"]')
            return page

        # 1. Sample week (Saryn): tip card directly below hero card, >= 16 px, Wiki link, and Compare all options tips.
        page = open_page(390, 844)
        page.click("#bottom-bar a")
        page.wait_for_function("document.body.dataset.view === 'result'")

        cards = page.locator("#result-panel > .card")
        assert "hero" in (cards.nth(0).get_attribute("class") or "")
        assert "frame-tip" in (cards.nth(1).get_attribute("class") or ""), "Frame tip must sit directly below hero card"

        tip_card = cards.nth(1)
        assert tip_card.locator("h2").inner_text() == "How to play Saryn"
        tip_text = tip_card.locator(".frame-tip-text")
        assert "Molt" in tip_text.inner_text() and "Spores" in tip_text.inner_text()
        wiki_link = tip_card.locator("a", has_text="Wiki")
        assert wiki_link.get_attribute("href") == "https://wiki.warframe.com/w/Saryn"
        tip_size = tip_text.evaluate("el => parseFloat(getComputedStyle(el).fontSize)")
        assert tip_size >= 16, f"Expected >= 16 px in main tip card, got {tip_size}"

        # 3. Compare all options: each offered Warframe shows its tip inside its opened row; weapons do not.
        compare = page.locator("#result-panel .compare > details.outer")
        compare.locator("> summary").click()
        for frame_name, keyword in [("Saryn", "Molt"), ("Koumei", "Omamori"), ("Excalibur", "Exalted Blade")]:
            row = compare.locator(f'details[data-open="F{frame_name}"]')
            row.locator("> summary").click()
            ctip = row.locator(".compare-tip")
            assert ctip.count() == 1, f"Missing compare tip for {frame_name}"
            assert keyword in ctip.inner_text(), f"Unexpected compare tip for {frame_name}: {ctip.inner_text()}"
            csize = ctip.evaluate("el => parseFloat(getComputedStyle(el).fontSize)")
            assert csize >= 14, f"Compare tip < 14 px for {frame_name}: {csize}"
        weapon_row = compare.locator('details[data-open="PLatron"]')
        weapon_row.locator("> summary").click()
        assert weapon_row.locator(".compare-tip").count() == 0, "Weapons must not have a Warframe compare tip"
        page.close()

        # 2. Backup Warframe recommended: "How to play Revenant" appears below hero card.
        bp = open_page(390, 844)
        bp.evaluate("""() => {
          localStorage.setItem('archimedea-advisor-1', JSON.stringify({
            mode: 'EDA', theme: 'dark', goal: 34, solo: 0, guideClosed: true,
            backup: ['Revenant'],
            spare: { P: [], S: [], M: [] },
            owned: { FExcalibur: 'x' },
            links: {}, ownRuns: [], addedRuns: [],
            EDA: {
              F: ['Excalibur'], P: ['Latron'], S: ['Lex'], M: ['War'],
              buffs: { F: '', P: '', S: '', M: '' },
              mods: [],
              missions: [{ n: '', dev: '', risks: ['', ''] }, { n: '', dev: '', risks: ['', ''] }, { n: '', dev: '', risks: ['', ''] }]
            },
            ETA: {
              F: [], P: [], S: [], M: [],
              buffs: { F: '', P: '', S: '', M: '' },
              mods: [],
              missions: [{ n: '', dev: '', risks: ['', ''] }, { n: '', dev: '', risks: ['', ''] }, { n: '', dev: '', risks: ['', ''] }]
            }
          }));
        }""")
        bp.reload()
        bp.click("#bottom-bar a")
        bp.wait_for_function("document.body.dataset.view === 'result'")
        assert "Backup Warframe" in bp.locator(".hero").inner_text()
        b_tip = bp.locator("#result-panel .frame-tip")
        assert b_tip.count() == 1
        assert b_tip.locator("h2").inner_text() == "How to play Revenant"
        assert "Mesmer Skin" in b_tip.locator(".frame-tip-text").inner_text()
        assert b_tip.locator("a", has_text="Wiki").get_attribute("href") == "https://wiki.warframe.com/w/Revenant"
        bp.close()

        # 4. Viewport / mode / theme matrix: 360, 390, 768, 1440 px, EDA & ETA (long name Sirius & Orion), dark & light.
        for w, h in [(360, 844), (390, 844), (768, 1024), (1440, 900)]:
            vp = open_page(w, h)
            # Populate ETA with Sirius & Orion so ETA also renders a tip card and compare row.
            vp.click('[data-act="setMode"][data-arg="ETA"]')
            vp.fill("#quick", "Sirius & Orion, Torid, Nukor, Magistar")
            vp.press("#quick", "Enter")
            for mode in ("EDA", "ETA"):
                vp.click(f'[data-act="setMode"][data-arg="{mode}"]')
                for theme in ("dark", "light"):
                    vp.evaluate(f"""() => {{
                      const b = document.querySelector('[data-act="setTheme"][data-arg="{theme}"]');
                      if (b) b.click();
                    }}""")
                    if w <= 1040:
                        if vp.evaluate("document.body.getAttribute('data-view')") != "result":
                            vp.click("#bottom-bar a")
                            vp.wait_for_function("document.body.dataset.view === 'result'")
                    # Open Compare all options and the first Warframe row to check layout there too.
                    vp.evaluate("""() => {
                      const outer = document.querySelector('#result-panel .compare > details.outer');
                      if (outer && !outer.open) outer.querySelector(':scope > summary').click();
                      const firstF = document.querySelector('#result-panel .compare details[data-open^="F"]');
                      if (firstF && !firstF.open) firstF.querySelector(':scope > summary').click();
                    }""")
                    metrics = vp.evaluate("""() => {
                      const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
                      const card = document.querySelector('#result-panel .frame-tip');
                      const text = card && card.querySelector('.frame-tip-text');
                      const ctip = document.querySelector('#result-panel .compare .compare-tip');
                      return {
                        overflow,
                        cardOverflow: card ? card.scrollWidth > card.clientWidth + 1 : false,
                        tipSize: text ? parseFloat(getComputedStyle(text).fontSize) : 0,
                        compareTipSize: ctip ? parseFloat(getComputedStyle(ctip).fontSize) : 0,
                      };
                    }""")
                    assert not metrics["overflow"], f"Page overflow at {w}x{h} {mode} {theme}: {metrics}"
                    assert not metrics["cardOverflow"], f"Card overflow at {w}x{h} {mode} {theme}: {metrics}"
                    assert metrics["tipSize"] >= 16, f"Tip text < 16px at {w}x{h} {mode} {theme}: {metrics}"
                    assert metrics["compareTipSize"] >= 14, f"Compare tip < 14px at {w}x{h} {mode} {theme}: {metrics}"
            vp.close()

        assert not errors, errors
        browser.close()
    print("browser frame tips ok")


if __name__ == "__main__":
    main()
