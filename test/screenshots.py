# python3 test/screenshots.py
# Takes the README screenshots directly from the app using the built-in sample week (no player names):
# - docs/screenshots/phone-input.png  (390 x 844, dark, Input tab)
# - docs/screenshots/phone-result.png (390 x 844, dark, Result tab top)
# - docs/screenshots/phone-guides.png (390 x 844, dark, Result tab scrolled to How to play & Incarnon forms)
# - docs/screenshots/phone-tips.png   (390 x 844, dark, Result tab scrolled to Tips, mods and arcanes)
# - docs/screenshots/desktop-dark.png (1440 x 900, dark)
# - docs/screenshots/desktop-light.png (1440 x 900, light)
# Waits briefly for game images from cdn.warframestat.us if reachable, otherwise keeps the drawn icons.
# Checks that every generated file stays under 300 KB.
import os, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + ROOT + "/index.html"
OUT = os.path.join(ROOT, "docs", "screenshots")
MAX_BYTES = 300 * 1024


def wait_for_assets(page):
    # Wait up to 4 seconds for fonts and any visible game images to finish loading.
    page.evaluate("""() => Promise.race([
      Promise.all([
        document.fonts ? document.fonts.ready : Promise.resolve(),
        ...[...document.querySelectorAll('img')].map(img => (
          img.complete
            ? Promise.resolve()
            : new Promise(res => { img.addEventListener('load', res, { once: true }); img.addEventListener('error', res, { once: true }); })
        ))
      ]),
      new Promise(res => setTimeout(res, 4000))
    ])""")
    page.wait_for_timeout(150)


def save_shot(page, name):
    path = os.path.join(OUT, name)
    page.screenshot(path=path, type="png")
    size = os.path.getsize(path)
    # If a PNG ever exceeds 300 KB, compress it via Pillow (or fall back to JPEG) so every file stays under 300 KB.
    if size > MAX_BYTES:
        from PIL import Image
        img = Image.open(path).convert("RGBA")
        # Quantize to 256 colors for crisp UI screenshots well under 300 KB.
        img.quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(path, format="PNG", optimize=True)
        size = os.path.getsize(path)
    assert size <= MAX_BYTES, f"{name} is {size} bytes (> {MAX_BYTES})"
    loaded = page.evaluate("""() => {
      const imgs = [...document.querySelectorAll('img')].filter(i => i.offsetParent);
      return { visible: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length };
    }""")
    print(f"  {name}: {size // 1024} KB (images loaded: {loaded['loaded']}/{loaded['visible']})")


def main():
    os.makedirs(OUT, exist_ok=True)
    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    with sync_playwright() as p:
        browser = p.chromium.launch(**({"executable_path": chrome} if chrome else {}))

        # Phone screenshots (390 x 844, dark theme, sample week)
        phone = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1).new_page()
        phone.goto(URL)
        phone.click('[data-act="closeGuide"]')
        wait_for_assets(phone)
        save_shot(phone, "phone-input.png")

        phone.click("#bottom-bar a")
        phone.wait_for_function("document.body.dataset.view === 'result'")
        wait_for_assets(phone)
        save_shot(phone, "phone-result.png")

        # Scroll cleanly to the "Tips, mods and arcanes" card (with the bottom of "Missions and tips" just above it).
        phone.evaluate("""() => {
          const cards = [...document.querySelectorAll('#result-panel .card')];
          const target = cards.find(c => c.querySelector('h2') && c.querySelector('h2').textContent.includes('Tips, mods and arcanes'));
          if (target) target.scrollIntoView({ behavior: 'instant', block: 'start' });
          window.scrollBy(0, -12);
        }""")
        phone.wait_for_timeout(150)
        save_shot(phone, "phone-tips.png")
        phone.close()

        # Phone screenshot of the Warframe tip ("How to play ...") and Incarnon forms card (Latron + Lex).
        guides = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1).new_page()
        guides.goto(URL)
        guides.click('[data-act="closeGuide"]')
        guides.click('[data-act="newWeek"]')
        guides.click('[data-act="setGoal"][data-arg="37"]')
        guides.fill("#quick", "Saryn, Latron, Lex, Galatine")
        guides.press("#quick", "Enter")
        guides.click("#bottom-bar a")
        guides.wait_for_function("document.body.dataset.view === 'result'")
        wait_for_assets(guides)
        guides.evaluate("""() => {
          const cards = [...document.querySelectorAll('#result-panel .card')];
          const target = cards.find(c => c.querySelector('h2') && c.querySelector('h2').textContent.includes('How to play'));
          if (target) target.scrollIntoView({ behavior: 'instant', block: 'start' });
          window.scrollBy(0, -12);
        }""")
        guides.wait_for_timeout(150)
        save_shot(guides, "phone-guides.png")
        guides.close()

        # Desktop screenshots (1440 x 900, dark and light themes, sample week)
        desk = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1).new_page()
        desk.goto(URL)
        desk.click('[data-act="closeGuide"]')
        wait_for_assets(desk)
        save_shot(desk, "desktop-dark.png")

        desk.click('[data-act="setTheme"][data-arg="light"]')
        desk.wait_for_function("document.body.dataset.theme === 'light'")
        wait_for_assets(desk)
        save_shot(desk, "desktop-light.png")
        desk.close()

        browser.close()
    print("screenshots ok")


if __name__ == "__main__":
    main()
