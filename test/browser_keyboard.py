# python3 test/browser_keyboard.py
# Tests task 47 (keyboard-only use, focus preservation, Escape handling, screen-reader structure, 200% zoom and reduced motion):
# 1. Skip link, landmarks, heading hierarchy, accessible names, and hidden #shot file input.
# 2. First-visit guide, header toggles, inline "?" term boxes, and Escape handling.
# 3. Quick entry, New week / Undo, item states, build-link form, removeItem, jumpBackup.
# 4. Screenshot preview accessible names, tile search Escape/Enter, and preview close focus.
# 5. Result panel: Compare all options, How did it go? + SharePanel, Your runs deleteRun, Copy Discord name live announcement.
# 6. Mobile (390x844) theme toggle focus & bottom-bar navigation, 200% zoom (720x450, 640x360), reduced motion, and visible focus ring in both themes.
import os, re, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + ROOT + "/index.html"


def active_info(page):
    return page.evaluate("""() => {
      const el = document.activeElement;
      return {
        tag: el ? el.tagName : null,
        id: el ? el.id : "",
        act: el && el.dataset ? el.dataset.act || "" : "",
        arg: el && el.dataset ? el.dataset.arg || "" : "",
        name: el ? el.getAttribute("name") || "" : "",
        aria: el ? el.getAttribute("aria-label") || "" : ""
      };
    }""")


def main():
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    with sync_playwright() as p:
        browser = p.chromium.launch(**({"executable_path": chrome} if chrome else {}))
        errors = []

        def open_page(width=1440, height=900, reduced_motion="no-preference"):
            ctx = browser.new_context(viewport={"width": width, "height": height}, reduced_motion=reduced_motion)
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route(re.compile("^https://"), lambda route: route.abort())
            page.goto(URL)
            return page

        # 1. Desktop keyboard & screen-reader walkthrough
        page = open_page(1440, 900)

        # Skip link is first Tab stop and visible when keyboard-focused
        page.keyboard.press("Tab")
        skip = page.locator(".skip-link")
        assert page.evaluate("document.activeElement.classList.contains('skip-link')")
        assert skip.bounding_box()["x"] >= 0, "Skip link must move on-screen when focused"
        assert skip.evaluate("el => getComputedStyle(el).outlineStyle") != "none", "Skip link must have visible focus ring"

        # Landmarks & #shot hidden from keyboard and screen readers
        assert page.locator('#input-panel[role="region"][aria-label="Input"]').count() == 1
        assert page.locator('#result-panel[role="region"][aria-label="Result"]').count() == 1
        assert page.locator('#shot[tabindex="-1"][aria-hidden="true"]').count() == 1

        # First-visit guide: toggleGuide keeps focus; closeGuide & Escape return focus to "?" button
        page.locator(".help-toggle").focus()
        page.keyboard.press("Enter")
        assert active_info(page)["act"] == "toggleGuide"
        assert page.locator(".guide").count() == 0
        page.keyboard.press("Enter")
        assert active_info(page)["act"] == "toggleGuide"
        assert page.locator(".guide").count() == 1
        page.locator('[data-act="closeGuide"]').focus()
        page.keyboard.press("Enter")
        assert page.locator(".guide").count() == 0
        assert active_info(page)["act"] == "toggleGuide", "closeGuide must return focus to header ? button"
        # Reopen and close with Escape from inside the guide
        page.keyboard.press("Enter")
        page.locator(".guide summary").first.focus()
        page.keyboard.press("Escape")
        assert page.locator(".guide").count() == 0
        assert active_info(page)["act"] == "toggleGuide", "Escape inside guide must close it and focus ? button"

        # Inline "?" term box: open with Enter, close with Escape, focus stays on trigger
        term_btn = page.locator('[data-act="toggleTerm"]').first
        term_arg = term_btn.get_attribute("data-arg")
        term_btn.focus()
        page.keyboard.press("Enter")
        assert active_info(page)["act"] == "toggleTerm"
        assert page.locator(f'[data-act="toggleTerm"][data-arg="{term_arg}"][aria-expanded="true"]').count() == 1
        page.keyboard.press("Escape")
        assert page.locator(f'[data-act="toggleTerm"][data-arg="{term_arg}"][aria-expanded="false"]').count() == 1
        assert active_info(page)["act"] == "toggleTerm"

        # Quick entry: suggestions clear on Escape, Enter adds items; New week <-> Undo focus handoff
        quick = page.locator("#quick")
        quick.focus()
        quick.type("sar")
        assert page.locator("#suggestions button").count() > 0
        page.keyboard.press("Escape")
        assert page.locator("#suggestions button").count() == 0
        assert active_info(page)["id"] == "quick"

        page.locator('[data-act="newWeek"]').focus()
        page.keyboard.press("Enter")
        assert active_info(page)["act"] == "undo", "New week must move focus to Undo"
        page.keyboard.press("Enter")
        assert active_info(page)["act"] == "newWeek", "Undo must move focus back to New week"

        # Item states, build-link form (open focuses URL input, Escape closes, submit saves & returns focus, removeLink returns focus)
        page.locator('[data-act="setState"]').first.focus()
        page.keyboard.press("Space")
        assert active_info(page)["act"] == "setState"

        link_btn = page.locator('[data-act="toggleLink"]').first
        link_arg = link_btn.get_attribute("data-arg")
        link_btn.focus()
        page.keyboard.press("Enter")
        assert active_info(page)["name"] == "u", "Opening build-link form must focus the URL input"
        page.keyboard.press("Escape")
        assert page.locator("form.link-form").count() == 0
        assert active_info(page)["act"] == "toggleLink" and active_info(page)["arg"] == link_arg

        page.keyboard.press("Enter")
        page.locator('form.link-form input[name="u"]').fill("https://overframe.gg/build/12345/test")
        page.locator('form.link-form button[type="submit"]').focus()
        page.keyboard.press("Enter")
        assert page.locator(".build-item a").count() == 1
        assert active_info(page)["act"] == "toggleLink" and active_info(page)["arg"] == link_arg

        page.locator('[data-act="removeLink"]').first.focus()
        page.keyboard.press("Enter")
        assert page.locator(".build-item a").count() == 0
        assert active_info(page)["act"] == "toggleLink" and active_info(page)["arg"] == link_arg

        # removeItem keeps focus on neighbouring remove button, and focuses the group section (not #quick) when empty
        page.locator('[data-act="removeItem"][data-arg="F"]').first.focus()
        page.keyboard.press("Enter")
        assert active_info(page)["act"] == "removeItem", "removeItem must keep focus on next item's remove button"
        while page.locator('[data-act="removeItem"][data-arg="F"]').count() > 0:
            page.keyboard.press("Enter")
        assert active_info(page)["id"] == "group-F", "Emptying a group must focus the group section, not #quick"

        # jumpBackup moves focus to #backup-frames
        page.locator('[data-act="jumpBackup"]').focus()
        page.keyboard.press("Enter")
        assert active_info(page)["id"] == "backup-frames"

        # Screenshot preview: specific accessible names, Escape from tile search, scanPick focus, Escape from preview
        page.evaluate("""() => {
          window.Scan = {
            fromFile: async () => ({
              found: true,
              F: [
                { n: "Saryn", sure: true, sign: false, others: [] },
                { n: "Wisp", sure: false, sign: true, others: ["Dante", "Frost"] },
                { n: "Koumei", sure: true, sign: false, others: [] }
              ],
              P: [{ n: "Latron", sure: true, sign: false, others: [] }, { n: "Torid", sure: true, sign: false, others: [] }, { n: "Burston", sure: true, sign: false, others: [] }],
              S: [{ n: "Nukor", sure: true, sign: false, others: [] }, { n: "Laetum", sure: true, sign: false, others: [] }, { n: "Epitaph", sure: true, sign: false, others: [] }],
              M: [{ n: "Galatine", sure: true, sign: false, others: [] }, { n: "Glaive", sure: true, sign: false, others: [] }, { n: "Kronen", sure: true, sign: false, others: [] }]
            })
          };
          const dt = new DataTransfer();
          dt.items.add(new File(["x"], "shot.png", { type: "image/png" }));
          const input = document.getElementById("shot");
          input.files = dt.files;
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }""")
        page.wait_for_selector(".scan-panel h3")
        assert "Saryn" in (page.locator('[data-act="scanEdit"][data-arg="F0"]').get_attribute("aria-label") or "")
        assert "Wisp" in (page.locator('[data-act="scanSign"][data-arg="F1"]').get_attribute("aria-label") or "")

        page.locator('[data-act="scanEdit"][data-arg="F1"]').focus()
        page.keyboard.press("Enter")
        assert active_info(page)["id"] == "scan-search"
        page.keyboard.press("Escape")
        assert active_info(page)["act"] == "scanEdit" and active_info(page)["arg"] == "F1"

        page.locator('[data-act="scanPick"][data-arg="F1"]').first.focus()
        page.keyboard.press("Enter")
        assert active_info(page)["act"] == "scanEdit" and active_info(page)["arg"] == "F1"

        page.keyboard.press("Escape")
        assert page.locator(".scan-panel").count() == 0
        assert active_info(page)["id"] == "scan-btn", "Closing screenshot preview must return focus to #scan-btn"

        # Result panel: Compare all options, How did it go?, SharePanel, Your runs deleteRun, Copy Discord name
        quick.fill("Saryn, Latron, Nukor, Galatine")
        quick.press("Enter")
        compare_sum = page.locator("#result-panel .compare > details.outer > summary")
        compare_sum.focus()
        page.keyboard.press("Enter")
        assert page.locator("#result-panel .compare > details.outer").evaluate("el => el.open")

        page.locator('[data-act="setFeedback"][data-arg="g"]').focus()
        page.keyboard.press("Enter")
        assert active_info(page)["act"] == "setFeedback" and active_info(page)["arg"] == "g"
        assert page.locator("#result-panel .share").count() == 1
        share_sum = page.locator("#result-panel .share details > summary")
        share_sum.focus()
        page.keyboard.press("Enter")
        assert page.locator("#result-panel .share details").evaluate("el => el.open")

        # Your runs: specific aria-label and focus restoration after deleteRun
        data_sum = page.locator("details:has(#own-runs) > summary")
        data_sum.focus()
        page.keyboard.press("Enter")
        del_run = page.locator('[data-act="deleteRun"]').first
        assert "EDA" in (del_run.get_attribute("aria-label") or "")
        del_run.focus()
        page.keyboard.press("Enter")
        assert page.locator('[data-act="deleteRun"]').count() == 0
        assert active_info(page)["tag"] != "BODY", "deleteRun must not drop focus to body"

        # Copy Discord name announces result in #live
        page.locator('#result-panel [data-act="copyName"]').focus()
        page.keyboard.press("Enter")
        page.wait_for_function("document.getElementById('live').textContent.includes('Discord name')")

        # Heading order & accessible names check with all details open
        page.evaluate("() => document.querySelectorAll('details').forEach(d => d.open = true)")
        structure = page.evaluate("""() => {
          const hs = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")]
            .filter(el => el.offsetWidth || el.offsetHeight || el.getClientRects().length)
            .map(el => +el.tagName[1]);
          const skipped = [];
          for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 1) skipped.push([hs[i - 1], hs[i]]);
          const unnamed = [];
          for (const el of document.querySelectorAll("button, a[href], input, select, textarea, summary")) {
            if (el.getAttribute("aria-hidden") === "true") continue;
            const label = el.getAttribute("aria-label")
              || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent)
              || el.closest("label")?.textContent
              || el.textContent;
            if (!(label || "").trim()) unnamed.push(el.outerHTML.slice(0, 80));
          }
          const ids = [...document.querySelectorAll("[id]")].map(e => e.id);
          const dupIds = ids.filter((id, i) => ids.indexOf(id) !== i);
          return { skipped, unnamed, dupIds };
        }""")
        assert not structure["skipped"], f"Skipped heading levels: {structure['skipped']}"
        assert not structure["unnamed"], f"Unnamed controls: {structure['unnamed']}"
        assert not structure["dupIds"], f"Duplicate IDs: {structure['dupIds']}"

        # Visible :focus-visible outline in both modes and both themes
        for mode in ("EDA", "ETA"):
            page.locator(f'[data-act="setMode"][data-arg="{mode}"]').click()
            for theme in ("dark", "light"):
                page.locator(f'[data-act="setTheme"][data-arg="{theme}"]').click()
                page.locator('[data-act="setGoal"][data-arg="34"]').focus()
                page.keyboard.press("Tab")
                style = page.evaluate("() => { const s = getComputedStyle(document.activeElement); return { w: parseFloat(s.outlineWidth), st: s.outlineStyle }; }")
                assert style["st"] != "none" and style["w"] >= 2, f"Focus outline missing in {mode}/{theme}: {style}"
        page.close()

        # 2. Mobile (390x844): theme toggle keeps focus on visible button & bottom-bar Enter moves focus to panel
        mob = open_page(390, 844)
        mob.click('[data-act="closeGuide"]')
        mob.locator('[data-act="setTheme"][data-arg="light"]').focus()
        mob.keyboard.press("Enter")
        assert active_info(mob)["act"] == "setTheme" and active_info(mob)["arg"] == "dark", "Mobile theme toggle must move focus to visible button"
        assert mob.evaluate("parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) >= 80")

        mob.locator("#bottom-bar a").focus()
        mob.keyboard.press("Enter")
        mob.wait_for_function("document.body.dataset.view === 'result'")
        assert active_info(mob)["id"] == "result-panel", "Switching to Result via bottom bar must move focus to #result-panel"
        # Skip link on mobile #result must not change the hash or leave the result view
        mob.locator(".skip-link").focus()
        mob.keyboard.press("Enter")
        assert mob.evaluate("location.hash") == "#result", "Skip link must not change location.hash"
        assert mob.evaluate("document.body.dataset.view") == "result", "Skip link must stay on result view"
        assert active_info(mob)["id"] == "result-panel", "Skip link must focus the visible panel"
        mob.close()

        # 3. 200% zoom (720x450 and 640x360) and prefers-reduced-motion: reduce
        for w, h in [(720, 450), (640, 360)]:
            zp = open_page(w, h, reduced_motion="reduce")
            zp.click('[data-act="closeGuide"]')
            for view_hash in ("#input", "#result"):
                zp.evaluate(f"location.hash = '{view_hash}'")
                zp.wait_for_timeout(40)
                sw = zp.evaluate("document.documentElement.scrollWidth")
                cw = zp.evaluate("document.documentElement.clientWidth")
                assert sw <= cw, f"Horizontal overflow at {w}x{h} {view_hash}: {sw} > {cw}"
            # Verify reduced motion disables CSS transitions
            tr = zp.locator(".btn").first.evaluate("el => getComputedStyle(el).transitionDuration")
            assert tr in ("0s", "0ms"), f"Transitions not disabled under reduced motion: {tr}"
            zp.close()

        browser.close()
        assert not errors, f"Page errors: {errors}"
        print("OK: keyboard navigation, focus retention, Escape handling, screen-reader structure, 200% zoom and reduced motion.")


if __name__ == "__main__":
    main()
