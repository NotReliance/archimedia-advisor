# python3 test/browser_sample.py
# The sample week is only an example. Its missions and restrictions must never end up in somebody's own week.
import json, os, re, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + ROOT + "/index.html"
WEEK = "JSON.parse(localStorage['archimedea-advisor-1']).EDA"


def main():
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    with sync_playwright() as p:
        browser = p.chromium.launch(**({"executable_path": chrome} if chrome else {}))
        errors = []

        def first_visit():
            page = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route(re.compile("^https://"), lambda r: r.abort())
            page.goto(URL)
            return page

        def clean(week):
            text = json.dumps(week)
            return not week.get("sample") and not any(x in text for x in ("Glyph Trap", "Untreatable", "Koumei"))

        # 1. Delete sample items one by one, then enter your own: nothing of the sample is left.
        page = first_visit()
        while page.locator("[data-act=removeItem]").count():
            page.locator("[data-act=removeItem]").first.click()
        assert page.evaluate(WEEK)["sample"], "deleting alone keeps the sample mark"
        assert "Sample week" in page.text_content(".notice")
        page.fill("#quick", "Limbo, Jade, Paris")
        page.press("#quick", "Enter")
        week = page.evaluate(WEEK)
        assert clean(week) and week["F"] == ["Limbo", "Jade"] and week["P"] == ["Paris"], week

        # 2. A weekly buff as the first own entry.
        page = first_visit()
        page.select_option("#buff-F", index=1)
        week = page.evaluate(WEEK)
        assert clean(week) and week["buffs"]["F"], week
        assert "your own week" in page.text_content("#message")

        # 3. A restriction as the first own entry, after one of the sample was removed.
        page = first_visit()
        page.evaluate("document.querySelector('[data-act=toggleMod][data-arg=Untreatable]').click()")
        assert page.evaluate(WEEK)["sample"] and len(page.evaluate(WEEK)["mods"]) == 3
        page.evaluate("document.querySelector('[data-act=toggleMod][data-arg=Powerless]').click()")
        week = page.evaluate(WEEK)
        assert clean(week) and week["mods"] == ["Powerless"] and not week["F"], week

        # 4. A mission as the first own entry.
        page = first_visit()
        page.evaluate("document.querySelector('.missions-edit').open = true")
        page.select_option("#m1-n", "Alchemy")
        week = page.evaluate(WEEK)
        assert clean(week) and [m["n"] for m in week["missions"]] == ["", "Alchemy", ""], week

        # 5. An own week keeps everything when single things change.
        page.fill("#quick", "Jade, Paris, Powerless")
        page.press("#quick", "Enter")
        page.locator("[data-act=removeItem][data-name=Paris]").click()
        week = page.evaluate(WEEK)
        assert week["F"] == ["Jade"] and week["mods"] == ["Powerless"] and week["missions"][1]["n"] == "Alchemy", week

        assert not errors, errors
        browser.close()
    print("browser sample ok")


if __name__ == "__main__":
    main()
