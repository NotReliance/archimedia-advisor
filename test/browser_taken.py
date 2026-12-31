# python3 test/browser_taken.py
# Tests task 44 ("How did it go?" saves what you really took, not what the app recommended):
# 1. The recommendation is filled in. One tap saves it.
# 2. Another Warframe, a backup, "Something else" and a restriction that was switched off are saved, with the points.
# 3. Changing your mind corrects the same run. EDA and ETA do not touch each other's run.
# 4. A failed run has no points, the export has no internal fields.
# 5. Data saved by an older version still loads and can be corrected.
# 6. The sample week saves nothing.
# 7. 360, 390, 768 and 1440 px in both modes and both themes: no sideways scrolling, tap targets, text size.
import json, os, re, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + ROOT + "/index.html"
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
        "mode": "EDA", "theme": "dark", "goal": 34, "solo": 0, "guideClosed": True, "backup": ["Revenant"],
        "spare": {"P": ["Torid"], "S": [], "M": []}, "owned": {}, "links": {}, "ownRuns": [], "addedRuns": [],
        "EDA": week(), "ETA": week(), **extra,
    }


def main():
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    with sync_playwright() as p:
        browser = p.chromium.launch(**({"executable_path": chrome} if chrome else {}))
        errors = []

        def open_page(saved, width=390, height=844):
            page = browser.new_context(viewport={"width": width, "height": height}).new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route(re.compile("^https://"), lambda route: route.abort())
            page.goto(URL)
            if saved:
                page.evaluate("([key, value]) => localStorage.setItem(key, value)", [KEY, json.dumps(saved)])
            page.goto(URL + "#result")
            page.reload()
            page.wait_for_function("document.body.dataset.view === 'result'")
            return page

        store = lambda page: json.loads(page.evaluate("key => localStorage.getItem(key)", KEY))
        press = lambda page, code: page.click(f'[data-act="setFeedback"][data-arg="{code}"]')
        mode = lambda page, name: page.click(f'[data-act="setMode"][data-arg="{name}"]')
        value = lambda page, slot: page.input_value("#took-" + slot)

        # 1. One tap saves the recommendation.
        page = open_page(state())
        shown = {slot: value(page, slot) for slot in "FPSM"}
        assert shown["F"] and shown["F"] in page.inner_text(".hero"), shown
        press(page, "g")
        runs = store(page)["ownRuns"]
        assert len(runs) == 1
        run = runs[0]
        assert run["f"] == shown["F"] and run["r"] == MODS and run["e"] == "g" and run["own"] == 1, run
        assert [run.get(s, "") for s in "PSM"] == [shown[s] for s in "PSM"], run
        assert run["of"] == ["Saryn", "Koumei", "Excalibur"] and run["oP"] == ["Cernos", "Latron", "Grinlok"], run
        points = int(re.search(r"(\d+) of 37", page.inner_text(".hero")).group(1))
        assert run["pt"] == points and f"Up to {points} of 37" in page.inner_text(".taken-points"), run

        # The saved points follow every single change at once, down and up again.
        # Something else costs 3 points. If the app recommends the backup Warframe, an offered one brings them back.
        frame = ("Revenant", -3) if shown["F"] in run["of"] else ("Saryn", 3)
        for slot, (other, change) in {"P": ("", -3), "F": frame}.items():
            page.select_option(f"#took-{slot}", other)
            assert store(page)["ownRuns"][0]["pt"] == points + change, (slot, store(page)["ownRuns"])
            page.select_option(f"#took-{slot}", shown[slot])
            assert store(page)["ownRuns"][0]["pt"] == points, (slot, store(page)["ownRuns"])
        chip = page.locator('[data-act="toggleTaken"]').first
        step = -3 if chip.get_attribute("aria-pressed") == "true" else 3
        for expected in (points + step, points):
            page.locator('[data-act="toggleTaken"]').first.click()
            assert store(page)["ownRuns"][0]["pt"] == expected, (expected, store(page)["ownRuns"])

        # 2. Something else was taken: the same run is corrected, no second one appears.
        page.select_option("#took-F", "Koumei")
        page.select_option("#took-P", "")
        page.select_option("#took-S", "Zakti")
        page.select_option("#took-M", "Sydon")
        for name in MODS:
            chip = page.locator(f'[data-act="toggleTaken"][data-arg="{name}"]')
            if (chip.get_attribute("aria-pressed") == "true") != (name != "Untreatable"):
                chip.click()
        runs = store(page)["ownRuns"]
        assert len(runs) == 1, runs
        now = runs[0]
        assert (now["f"], now.get("P"), now["S"], now["M"]) == ("Koumei", None, "Zakti", "Sydon"), now
        assert now["skip"] == "Untreatable" and now["r"] == MODS and now["pt"] == 31 and "flex" not in now, now
        assert (now["id"], now["d"]) == (run["id"], run["d"]), now
        # What was taken stays, even if the recommendation changes.
        page.evaluate("document.querySelector(`[data-act=setGoal][data-arg=\"37\"]`).click()")
        assert value(page, "F") == "Koumei" and value(page, "P") == ""
        # Backups and Warframes that were not offered.
        page.select_option("#took-F", "Revenant")
        page.select_option("#took-P", "Torid")
        now = store(page)["ownRuns"][0]
        assert now["f"] == "Revenant" and now["flex"] == 1 and now["P"] == "Torid" and now["pt"] == 28, now
        groups = page.eval_on_selector_all("#took-F optgroup", "list => list.map(g => [g.label, g.children.length])")
        assert [g[0] for g in groups] == ["Offered this week", "Your backups", "Other Warframes"], groups
        assert sum(g[1] for g in groups) == page.evaluate("ITEMS.frames.length"), groups

        # 3. Other mode, then back: every mode corrects its own run.
        mode(page, "ETA")
        assert page.locator('[data-act="setFeedback"][aria-pressed="true"]').count() == 0
        page.select_option("#took-F", "Excalibur")  # chosen before a button is pressed
        press(page, "h")
        mode(page, "EDA")
        assert value(page, "F") == "Revenant"
        press(page, "f")
        runs = store(page)["ownRuns"]
        assert [(r["m"], r["f"], r["e"]) for r in runs] == [("EDA", "Revenant", "f"), ("ETA", "Excalibur", "h")], runs

        # 4. A failed run has no points. The export only has the public fields.
        assert "pt" not in runs[0] and runs[1]["pt"] > 0, runs
        page.evaluate("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } } })")
        page.evaluate("document.querySelector('[data-act=exportRuns]').click()")
        page.wait_for_function("window.copied")
        exported = json.loads(page.evaluate("window.copied"))["runs"]
        assert len(exported) == 2 and not any("own" in r or "id" in r for r in exported), exported

        # The active button again removes only this run, what was taken stays filled in.
        press(page, "f")
        saved = store(page)
        assert [r["m"] for r in saved["ownRuns"]] == ["ETA"] and value(page, "F") == "Revenant", saved["ownRuns"]
        # Deleting the ETA run in "Your runs" releases the button of ETA only.
        press(page, "g")
        page.evaluate("document.querySelector('[data-act=deleteRun][data-arg=\"0\"]').click()")
        saved = store(page)
        assert [r["m"] for r in saved["ownRuns"]] == ["EDA"], saved["ownRuns"]
        assert saved["EDA"].get("feedback") == "g" and "feedback" not in saved["ETA"], saved
        # An item state does not touch the saved run. A change of the week releases the button, the run stays.
        page.evaluate("document.querySelector('[data-act=setState][data-arg=FSaryn]').click()")
        assert store(page)["EDA"].get("feedback") == "g"
        page.evaluate("document.querySelector('[data-act=toggleMod][data-arg=Untreatable]').click()")
        saved = store(page)
        assert not {"feedback", "run", "taken"} & set(saved["EDA"]) and len(saved["ownRuns"]) == 1, saved["EDA"]
        page.close()

        # 5. Saved by an older version: runs without a number, "r" only has the restrictions that were kept.
        old = lambda m, f: {"m": m, "d": "2026-12-29", "p": 0, "of": ["Saryn", "Koumei", "Excalibur"], "oP": [], "oS": [],
                            "oM": [], "r": MODS[:3], "pt": 34, "e": "g", "own": 1, "f": f, "P": "Latron", "skip": MODS[3]}
        page = open_page(state(ownRuns=[old("EDA", "Saryn"), old("ETA", "Koumei")],
                               EDA=week(feedback="g"), ETA=week(feedback="g")))
        assert value(page, "F") == "Saryn"
        assert page.locator('[data-act="toggleTaken"][aria-pressed="true"]').count() == 3
        page.select_option("#took-F", "Excalibur")
        runs = store(page)["ownRuns"]
        assert [r["f"] for r in runs] == ["Excalibur", "Koumei"] and runs[0]["d"] == "2026-12-29", runs
        assert runs[0]["skip"] == MODS[3] and runs[0]["r"] == MODS, runs
        page.close()

        # 6. Sample week: no questions, nothing saved.
        page = open_page(None)
        assert page.locator("#took-F").count() == 0
        press(page, "g")
        assert store(page)["ownRuns"] == []
        page.close()

        # 7. Sizes, modes and themes.
        for w, h in [(360, 780), (390, 844), (768, 1024), (1440, 900)]:
            page = open_page(state(EDA=week(S=["Kitgun (Secondary)", "Afuris", "Zakti"], F=["Sirius & Orion"])), w, h)
            for name in ("EDA", "ETA"):
                mode(page, name)
                for theme in ("dark", "light"):
                    page.evaluate("t => { const b = document.querySelector(`[data-act=setTheme][data-arg=${t}]`); if (b) b.click(); }", theme)
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (w, name, theme)
                    small = page.evaluate("""() => {
                      const card = document.querySelector('.taken').closest('.card');
                      const bad = [];
                      for (const el of card.querySelectorAll('select, button')) {
                        const box = el.getBoundingClientRect();
                        if (box.height < 44 || box.width < 44) bad.push(el.outerHTML.slice(0, 80));
                      }
                      for (const el of card.querySelectorAll('p, label, select, button')) {
                        if (parseFloat(getComputedStyle(el).fontSize) < 14) bad.push(el.outerHTML.slice(0, 80));
                      }
                      return bad;
                    }""")
                    assert not small, (w, name, theme, small)
            if os.environ.get("SHOTS"):
                page.locator(".taken").evaluate("el => el.closest('.card').scrollIntoView({ block: 'center' })")
                page.screenshot(path=f"{os.environ['SHOTS']}/taken-{w}.png")
            page.close()

        assert not errors, errors
        browser.close()
    print("ok")


if __name__ == "__main__":
    main()
