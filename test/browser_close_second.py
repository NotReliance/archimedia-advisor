# python3 test/browser_close_second.py
# Tests the close-second Warframe and weapon hints in the hero card "Take this loadout",
# including long names ("Sirius & Orion", "Kitgun (Secondary)"), backup Warframes, free choices,
# and layout/font-size checks at 390x844, 768x1024 and 1440x900 in both modes and both themes.
import json, os, re, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + ROOT + "/index.html"


def make_state(mode="EDA", theme="dark", goal=37, week_override=None, owned=None, backup=None):
    wk = {
        "F": ["Valkyr", "Sirius & Orion"],
        "P": ["Kitgun (Primary)", "Grinlok"],
        "S": ["Kitgun (Secondary)", "Viper"],
        "M": ["Skana"],
        "buffs": {"F": "", "P": "", "S": "", "M": ""},
        "mods": [],
        "missions": [
            {"n": "", "dev": "", "risks": ["", ""]},
            {"n": "", "dev": "", "risks": ["", ""]},
            {"n": "", "dev": "", "risks": ["", ""]}
        ]
    }
    if week_override:
        wk.update(week_override)
    return {
        "mode": mode,
        "theme": theme,
        "goal": goal,
        "solo": 0,
        "guideClosed": True,
        "backup": backup or [],
        "spare": {"P": [], "S": [], "M": []},
        "owned": owned or {},
        "links": {},
        "ownRuns": [],
        "addedRuns": [],
        "EDA": wk,
        "ETA": wk
    }


def main():
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    with sync_playwright() as p:
        browser = p.chromium.launch(**({"executable_path": chrome} if chrome else {}))
        errors = []

        def open_with(state_obj, width=390, height=844):
            ctx = browser.new_context(viewport={"width": width, "height": height})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route(re.compile("^https://"), lambda r: r.abort())
            page.goto(URL)
            page.evaluate("s => localStorage.setItem('archimedea-advisor-1', JSON.stringify(s))", state_obj)
            page.reload()
            if width < 1000:
                page.evaluate("location.hash = '#result'")
            return page

        # 1. Long names ("Sirius & Orion", "Kitgun (Secondary)") + close-second display + viewports/modes/themes.
        # Pair Sirius & Orion with another Warframe of similar score (no built/unbuilt marks), and two close guns.
        long_week = {
            "F": ["Sirius & Orion", "Temple"],
            "P": ["Kitgun (Primary)", "Stahlta"],
            "S": ["Kitgun (Secondary)", "Zylok"],
            "M": ["Skana"]
        }
        # First find a pair where engine actually produces near.F and near.S with long names.
        probe = open_with(make_state(week_override=long_week), 1440, 900)
        # Verify with the real engine in the page that we pick two frames within 1.5 and two secondaries within 0.3.
        chosen = probe.evaluate("""() => {
          const eng = Engine(window.ITEMS, window.RULES, window.RUNS.runs);
          const fScores = window.ITEMS.frames.map(f => ({ n: f.n, v: eng.score('F', f.n).v }));
          const so = fScores.find(x => x.n === 'Sirius & Orion');
          const fOther = fScores.find(x => x.n !== so.n && Math.abs(x.v - so.v) <= 1.2);
          const sScores = window.ITEMS.weapons.filter(w => w.s === 'S').map(w => ({ n: w.n, v: eng.score('S', w.n).v }));
          const ks = sScores.find(x => x.n === 'Kitgun (Secondary)');
          const sOther = sScores.find(x => x.n !== ks.n && Math.abs(x.v - ks.v) <= 0.25);
          return { F: [so.n, fOther.n], S: [ks.n, sOther.n] };
        }""")
        probe.close()

        test_week = {
            "F": chosen["F"],
            "P": ["Latron"],
            "S": chosen["S"],
            "M": ["Skana"]
        }

        for w, h in [(390, 844), (768, 1024), (1440, 900)]:
            page = open_with(make_state(week_override=test_week), w, h)
            for mode in ("EDA", "ETA"):
                page.click(f'[data-act="setMode"][data-arg="{mode}"]')
                if w < 1000:
                    page.evaluate("location.hash = '#result'")
                for theme in ("dark", "light"):
                    page.evaluate(f"""() => {{
                      const b = document.querySelector('[data-act="setTheme"][data-arg="{theme}"]');
                      if (b) b.click();
                    }}""")
                    info = page.evaluate("""() => {
                      const hero = document.querySelector('#result-panel .hero');
                      const nearF = hero.querySelector('.near-frame');
                      const nearW = [...hero.querySelectorAll('.near-alt')];
                      const weapons = [...hero.querySelectorAll('.weapon')];
                      const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
                      const boxOverflow = weapons.some(el => el.scrollWidth > el.clientWidth + 1)
                        || hero.scrollWidth > hero.clientWidth + 1;
                      const minFont = Math.min(
                        ...[nearF, ...nearW].filter(Boolean).map(el => parseFloat(getComputedStyle(el).fontSize))
                      );
                      const labelBottoms = weapons.map(el => Math.round(el.querySelector('.muted').getBoundingClientRect().bottom));
                      return {
                        nearFText: nearF ? nearF.textContent : '',
                        nearWTexts: nearW.map(el => el.textContent),
                        overflow,
                        boxOverflow,
                        minFont,
                        aligned: Math.max(...labelBottoms) - Math.min(...labelBottoms) <= 2
                      };
                    }""")
                    assert "Nearly as good:" in info["nearFText"], info
                    assert any(name in info["nearFText"] for name in chosen["F"]), info
                    assert len(info["nearWTexts"]) == 1 and info["nearWTexts"][0].startswith("or "), info
                    assert not info["overflow"] and not info["boxOverflow"], f"Overflow at {w}x{h} {mode} {theme}: {info}"
                    assert info["minFont"] >= 14, f"Text < 14px at {w}x{h} {mode} {theme}: {info}"
                    assert info["aligned"], f"Weapon labels misaligned at {w}x{h} {mode} {theme}: {info}"
            page.close()

        # 2. Nothing shown when there is no close second (first Built +2, second No build -1.5 => clear lead).
        clear_lead = open_with(
            make_state(
                week_override=test_week,
                owned={
                    "F" + chosen["F"][0]: "g",
                    "F" + chosen["F"][1]: "o",
                    "S" + chosen["S"][0]: "g",
                    "S" + chosen["S"][1]: "o"
                }
            ),
            390, 844
        )
        assert clear_lead.locator(".hero .near-frame").count() == 0
        assert clear_lead.locator(".hero .near-alt").count() == 0
        clear_lead.close()

        # 3. Nothing shown on a backup Warframe or a free-choice weapon slot.
        skipped_state = make_state(
            goal=31,
            week_override=test_week,
            backup=["Revenant"],
            owned={
                "F" + chosen["F"][0]: "x",
                "F" + chosen["F"][1]: "x",
                "S" + chosen["S"][0]: "x",
                "S" + chosen["S"][1]: "x"
            }
        )
        skipped_page = open_with(skipped_state, 390, 844)
        assert "Backup Warframe" in skipped_page.text_content(".hero")
        assert "free choice" in skipped_page.text_content(".hero")
        assert skipped_page.locator(".hero .near-frame").count() == 0
        assert skipped_page.locator(".hero .near-alt").count() == 0
        skipped_page.close()

        assert not errors, errors
        browser.close()
    print("browser close second ok")


if __name__ == "__main__":
    main()
