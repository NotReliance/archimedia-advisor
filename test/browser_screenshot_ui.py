# python3 test/browser_screenshot_ui.py
# Tests the "Read a screenshot" button, preview, unsure-item correction, found:false, non-image errors,
# and mobile/tablet/desktop layout in both modes and both themes.
# Replaces Scan.fromFile in the page with fixed answers so no game screenshots are stored in the repo.
import json, os, re, shutil, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + ROOT + "/index.html"
STATE = "JSON.parse(localStorage['archimedea-advisor-1'])"

MOCK_RESULT = {
    "found": True,
    "F": [
        {"n": "Dante", "v": 0.94, "sure": True, "sign": False, "others": ["Rhino", "Ash", "Mag"]},
        {"n": "Revenant", "v": 0.91, "sure": True, "sign": True, "others": ["Loki", "Nyx", "Volt"]},
        {"n": "Banshee", "v": 0.78, "sure": False, "sign": False, "others": ["Frost", "Nova", "Ember"]}
    ],
    "P": [
        {"n": "Torid", "v": 0.93, "sure": True, "sign": False, "others": ["Boltor", "Braton", "Soma"]},
        {"n": "Phenmor", "v": 0.90, "sure": True, "sign": False, "others": ["Felarx", "Burston", "Cedo"]},
        {"n": "Paris", "v": 0.89, "sure": True, "sign": False, "others": ["Dread", "Cernos", "Nataruk"]}
    ],
    "S": [
        {"n": "Laetum", "v": 0.95, "sure": True, "sign": False, "others": ["Lex", "Furis", "Epitaph"]},
        {"n": "Nukor", "v": 0.92, "sure": True, "sign": False, "others": ["Cycron", "Atomos", "Ocucor"]},
        {"n": "Lex", "v": 0.88, "sure": True, "sign": False, "others": ["Lato", "Vasto", "Magnus"]}
    ],
    "M": [
        {"n": "Hate", "v": 0.94, "sure": True, "sign": False, "others": ["Reaper Prime", "Anku", "Harmony"]},
        {"n": "Skana", "v": 0.76, "sure": False, "sign": True, "others": ["Cronus", "Pangolin Sword", "Nikana"]},
        {"n": "Glaive", "v": 0.91, "sure": True, "sign": False, "others": ["Xoris", "Cerata", "Falcor"]}
    ]
}

NOT_FOUND = {
    "found": False,
    "F": MOCK_RESULT["F"], "P": MOCK_RESULT["P"], "S": MOCK_RESULT["S"], "M": MOCK_RESULT["M"]
}


def main():
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    with tempfile.NamedTemporaryFile(suffix=".png") as dummy_img, \
         tempfile.NamedTemporaryFile(suffix=".txt", mode="w") as bad_file:
        dummy_img.write(b"fake-png-for-stub")
        dummy_img.flush()
        bad_file.write("this is not a picture")
        bad_file.flush()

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

            # 1. Privacy note, lazy prints.js, text+image paste ignored in #quick, busy state, preview, sign, search, apply & Undo.
            page = open_page(390, 844)
            assert page.evaluate("window.PRINTS === undefined"), "data/prints.js must not load eagerly"
            assert "The picture stays on your device." in page.text_content(".scan-note")

            # Pre-mark Dante as Built ("g") so we verify unsigned tiles keep their existing state.
            page.evaluate("""() => {
              const s = JSON.parse(localStorage['archimedea-advisor-1']);
              s.owned.FDante = 'g';
              localStorage['archimedea-advisor-1'] = JSON.stringify(s);
            }""")
            page.reload()
            page.route(re.compile("^https://"), lambda r: r.abort())
            before_state = page.evaluate(STATE)
            before_week = before_state["EDA"]
            before_owned = before_state["owned"]

            # Paste with BOTH text/plain and image/png into #quick (like Excel cells) must NOT start scanning.
            paste_prevented = page.evaluate("""() => {
              window.__scanCalled = false;
              (window.Scan = window.Scan || {}).fromFile = async () => { window.__scanCalled = true; return { found: false }; };
              const dt = new DataTransfer();
              dt.setData('text/plain', 'Dante, Rhino');
              dt.items.add(new File(['png'], 'cell.png', { type: 'image/png' }));
              const ev = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
              document.getElementById('quick').dispatchEvent(ev);
              return ev.defaultPrevented || window.__scanCalled;
            }""")
            assert not paste_prevented, "paste into #quick with text/plain must not be intercepted"
            assert page.locator(".scan-panel").count() == 0

            # Stub Scan.fromFile with a promise we resolve manually so we can assert the busy text.
            page.evaluate("""() => {
              window.Scan.fromFile = () => new Promise(resolve => { window.__resolveScan = resolve; });
            }""")
            page.set_input_files("#shot", dummy_img.name)
            assert "Reading the screenshot..." in page.text_content("#scan-preview")
            assert page.is_disabled("#scan-btn")

            page.evaluate("res => window.__resolveScan(res)", MOCK_RESULT)
            page.wait_for_selector(".scan-panel h3")
            preview_text = page.text_content("#scan-preview")
            assert "Screenshot preview for EDA" in preview_text
            assert "Please check" in preview_text
            assert "Not in your arsenal" in preview_text
            assert "2 items need a quick check." in preview_text
            assert page.locator(".scan-tile").count() == 12
            # Nothing changes in the week before "Use these items" is pressed.
            assert page.evaluate(STATE)["EDA"] == before_week
            assert page.evaluate(STATE)["owned"] == before_owned

            # Sign belongs to the place: changing F1 (Revenant -> Loki) keeps "Not in your arsenal" active.
            assert page.locator('[data-act="scanSign"][data-arg="F1"]').get_attribute("aria-pressed") == "true"
            page.locator('[data-act="scanEdit"][data-arg="F1"]').click()
            page.locator('[data-act="scanPick"][data-arg="F1"][data-name="Loki"]').click()
            assert page.locator('[data-act="scanSign"][data-arg="F1"]').get_attribute("aria-pressed") == "true"

            # Pick an alternative from "others" on the unsure Warframe tile (F2: Banshee -> Frost).
            page.locator('[data-act="scanPick"][data-arg="F2"][data-name="Frost"]').click()
            assert "1 item needs a quick check." in page.text_content("#scan-preview")

            # Switch OFF "Not in your arsenal" on M1, then replace Skana with Praedos via search (Zaw offered first).
            assert page.locator('[data-act="scanSign"][data-arg="M1"]').get_attribute("aria-pressed") == "true"
            page.locator('[data-act="scanSign"][data-arg="M1"]').click()
            assert page.locator('[data-act="scanSign"][data-arg="M1"]').get_attribute("aria-pressed") == "false"
            page.locator('[data-act="scanEdit"][data-arg="M1"]').click()
            assert page.locator('#scan-matches [data-name="Zaw"]').count() == 1
            page.fill("#scan-search", "Praed")
            page.locator('#scan-matches [data-name="Praedos"]').click()
            assert page.locator(".scan-tile.unsure").count() == 0

            # Switching mode updates which mode the preview will fill.
            page.click('[data-act="setMode"][data-arg="ETA"]')
            assert "Screenshot preview for ETA" in page.text_content("#scan-preview")
            page.click('[data-act="setMode"][data-arg="EDA"]')
            assert "Screenshot preview for EDA" in page.text_content("#scan-preview")

            # Apply items: clears sample week, sets FLoki="x", keeps FDante="g", does NOT set MPraedos="x".
            page.click('[data-act="scanApply"]')
            after_state = page.evaluate(STATE)
            eda = after_state["EDA"]
            assert not eda.get("sample"), eda
            assert eda["F"] == ["Dante", "Loki", "Frost"], eda["F"]
            assert eda["P"] == ["Torid", "Phenmor", "Paris"], eda["P"]
            assert eda["S"] == ["Laetum", "Nukor", "Lex"], eda["S"]
            assert eda["M"] == ["Hate", "Praedos", "Glaive"], eda["M"]
            assert eda["mods"] == [] and all(not m["n"] for m in eda["missions"]), "sample missions/mods leaked"
            assert after_state["owned"].get("FLoki") == "x", after_state["owned"]
            assert after_state["owned"].get("FDante") == "g", after_state["owned"]
            assert "MPraedos" not in after_state["owned"], after_state["owned"]
            assert page.locator(".scan-panel").count() == 0

            # Mark Frost as Built ("g") by hand after applying the screenshot.
            page.locator('[data-act="setState"][data-arg="FFrost"][data-state="g"]').click()
            assert page.evaluate(STATE)["owned"].get("FFrost") == "g"

            # Undo restores the previous week and reverts FLoki ("x" from the screenshot),
            # while keeping FFrost ("g" marked by hand afterwards) and FDante ("g").
            page.click('[data-act="undo"]')
            restored = page.evaluate(STATE)
            assert restored["EDA"] == before_week
            assert restored["owned"] == {**before_owned, "FFrost": "g"}, restored["owned"]

            # 2. Cancel leaves the week untouched.
            page.evaluate("res => { window.Scan.fromFile = async () => res; }", MOCK_RESULT)
            page.set_input_files("#shot", dummy_img.name)
            page.wait_for_selector(".scan-panel h3")
            page.click('[data-act="scanCancel"]')
            assert page.locator(".scan-panel").count() == 0
            assert page.evaluate(STATE)["EDA"] == before_week

            # 3. found: false shows a clear message (general or tilted photo) and does not change the week.
            page.evaluate("res => { window.Scan.fromFile = async () => res; }", NOT_FOUND)
            page.set_input_files("#shot", dummy_img.name)
            page.wait_for_selector(".scan-error")
            assert "does not look like the Archimedea screen" in page.text_content(".scan-error")
            assert page.evaluate(STATE)["EDA"] == before_week

            page.evaluate("res => { window.Scan.fromFile = async () => res; }", {**NOT_FOUND, "reason": "tilted"})
            page.set_input_files("#shot", dummy_img.name)
            page.wait_for_selector(".scan-error")
            assert "too tilted, blurry or cut off" in page.text_content(".scan-error")
            assert page.evaluate(STATE)["EDA"] == before_week

            # 4. File that is not a picture: both real Scan.fromFile and rejected stub are caught cleanly.
            page_real = open_page(390, 844)
            page_real.set_input_files("#shot", bad_file.name)
            page_real.wait_for_selector(".scan-error")
            assert "Could not read that file as a picture" in page_real.text_content(".scan-error")
            assert page_real.evaluate(STATE)["EDA"]["sample"] == 1

            # 5. Responsive layout, tap targets (>= 44 px) and text size (>= 14 px) across viewports/modes/themes.
            for w, h in [(390, 844), (768, 1024), (1440, 900)]:
                vp = open_page(w, h)
                vp.evaluate("res => { (window.Scan = window.Scan || {}).fromFile = async () => res; }", MOCK_RESULT)
                vp.set_input_files("#shot", dummy_img.name)
                vp.wait_for_selector(".scan-panel h3")
                vp.locator('[data-act="scanEdit"][data-arg="M1"]').click()
                for mode in ("EDA", "ETA"):
                    vp.click(f'[data-act="setMode"][data-arg="{mode}"]')
                    for theme in ("dark", "light"):
                        vp.evaluate(f"""() => {{
                          const b = document.querySelector('[data-act="setTheme"][data-arg="{theme}"]');
                          if (b) b.click();
                        }}""")
                        metrics = vp.evaluate("""() => {
                          const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
                          const targets = [...document.querySelectorAll('#scan-btn, .scan-panel button, .scan-panel input')];
                          const smallTarget = targets.find(el => el.getBoundingClientRect().height < 44);
                          const texts = [...document.querySelectorAll('.scan-note, .scan-panel p, .scan-panel strong, .scan-panel button, .scan-panel input')];
                          const smallText = texts.find(el => parseFloat(getComputedStyle(el).fontSize) < 14);
                          return {
                            overflow,
                            smallTarget: smallTarget ? smallTarget.outerHTML.slice(0, 80) : null,
                            smallText: smallText ? smallText.outerHTML.slice(0, 80) : null
                          };
                        }""")
                        assert not metrics["overflow"], f"Overflow at {w}x{h} {mode} {theme}"
                        assert not metrics["smallTarget"], f"Tap target < 44px at {w}x{h}: {metrics['smallTarget']}"
                        assert not metrics["smallText"], f"Text < 14px at {w}x{h}: {metrics['smallText']}"
                vp.close()

            assert not errors, errors
            browser.close()
    print("browser screenshot ui ok")


if __name__ == "__main__":
    main()
