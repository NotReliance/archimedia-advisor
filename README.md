# Archimedea Advisor

**[Open the app](https://notreliance.github.io/archimedia-advisor/)** — no installation or account needed (you can also open `index.html` directly from disk).

Archimedea Advisor recommends a loadout for Warframe's Elite Deep Archimedea (EDA) and Elite Temporal Archimedea (ETA). Enter your weekly selection, missions and restrictions, and it names the best combination, which requirement to skip for your points goal, and tips for the week's hazards.

## How to use it

1. **Load this week's missions** — pick **EDA** or **ETA** and tap **Load this week** to fetch the current missions, deviations and risks automatically (or edit them by hand).
2. **Enter your offered equipment** — tap **Read a screenshot** (or paste a screenshot) to scan your offered items and "not in arsenal" warning triangles locally on your device (Kitguns and Zaws have no picture and have to be picked by hand), or type names into Quick entry.
3. **Read the recommendation** — mark what you have built or do not own, set your points goal (34 is enough for the Legendary reward), and check the recommended loadout, skip choice, and mission/restriction tips.

## Screenshots

<p>
  <img src="docs/screenshots/phone-input.png" alt="Phone view of Input showing Missions, Quick entry, Read a screenshot, Points goal and the bottom bar" width="210">
  <img src="docs/screenshots/phone-result.png" alt="Phone view of the Result Play tab showing the Play and Why & Compare switch, the recommended Saryn loadout and skip suggestion" width="210">
  <img src="docs/screenshots/phone-why.png" alt="Phone view of the Result Why & Compare tab showing Why Saryn? score reasons and What skipping gains you" width="210">
  <img src="docs/screenshots/phone-guides.png" alt="Phone view of the Play tab showing foldable How to play Saryn, Incarnon form: Latron and Missions and tips" width="210">
</p>

![Desktop view in dark theme showing Input on the left and the recommended Saryn loadout with How to play Saryn below on the right](docs/screenshots/desktop-dark.png)

![Desktop view in light theme showing Input on the left and the recommended Saryn loadout with How to play Saryn below on the right](docs/screenshots/desktop-light.png)

## Features

- **EDA and ETA modes**: separate missions, twists, risks, restrictions and colors (teal for EDA, red for ETA), in dark or light theme.
- **Fast weekly setup**: tap **Load this week** for the current missions and hazards, scan a game screenshot right on your device (pictures never leave your device; pick Kitguns and Zaws by hand), or type names with typo tolerance.
- **Remembers your arsenal**: saves what you have built or do not own, your backup Warframes and weapons, weekly buffs, and your own build links in your browser.
- **Picks the best loadout and skip**: choose your points goal (37, 34, 31 or 28) and Squad or Solo. Shows close second choices and what each single skip gains you.
- **Knows your weapons**: accounts for guns that need no ammo, explosion size, and glaives or gunblades that hit from a distance.
- **Quick play guides**: short **Survive** and **Damage** tips with ability numbers (1–4) for all 67 Warframes, and Incarnon activation tips for all 53 Incarnon weapons, each with a Wiki link. Tap either heading to fold it; the app remembers your choice on your device.
- **Restriction and mission tips**: shows which mods, auras, arcanes, companions and Helminth abilities help against this week's restrictions and mission twists, hiding anything blocked by your loadout or active restrictions.
- **Clean phone layout**: below 1000 px, the Result splits into **Play** (loadout, play guides, missions, tips, feedback) and **Why & Compare** (score reasons, skip gains, full comparison, similar runs from the forum thread). On desktop, all cards stand below each other beside the Input panel.
- **Helpful for newcomers**: 3-step Getting started guide, unlock checklist, 12-term glossary, and inline `?` buttons.
- **Works anywhere**: tested in Chrome, Firefox and Safari (including iPhone notch and home bar), works offline and installable to your home screen, and supports keyboard-only and screen-reader use.
- **Your runs and anonymous sharing**: log what you actually took (your own runs count twice). Optionally send a run anonymously to improve the recommendations for everyone — no name, no account, no free text, full preview before sending, and withdrawable ([how it works](server/README.md)).

## Data and accuracy

Recommendations combine four sources covering **67 Warframes** and **377 weapons**:

- **218 player runs** from the Warframe forum thread ([Your EDA/ETA experience this week](https://forums.warframe.com/topic/1517346-your-edaeta-experience-this-week/)) — 108 EDA and 110 ETA
- **Digital Extremes' 2025 play-time statistics** for Mastery Rank 20 to 30 ([Warframe Stats](https://www.warframe.com/en/community/stats)) and July 2026 EDA/ETA Warframe favorites
- **Hand-set rules and Wiki-checked facts** for all 67 Warframes, 53 Incarnon weapons, 13 no-ammo guns, 79 explosive guns, 37 ranged melee weapons, 25 restrictions, 35 deviations, 33 risks and 95 tips
- **Item catalog and images** from [WFCD warframe-items](https://github.com/WFCD/warframe-items)

Tested against the recorded forum runs with known offers (hiding each run while predicting it):

| Slot | Choices tested | Blind guessing | Archimedea Advisor | Range |
|---|---:|---:|---:|---|
| Weapons | 196 | 34% | **67%** | 60% to 73% |
| Warframes | 71 | 34% | **54%** | 41% to 65% |

"Right" means the app's first pick matches what the player took. Weapon picks match about two of three times; Warframe scores are still a rough guide rather than a damage calculation, best for spotting restriction traps and weak options.

## Planned ideas

This is an open idea in [TASKS.md](TASKS.md) with no fixed date:

- **Sync item states between PC and phone** so your `Built` / `Don't own` marks and backup lists stay in sync across devices.

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for every version and merged pull request.

## Update the data

With a local LLM (Ollama, 16 GB graphics card):

    ollama pull gemma4:12b
    python update.py --pages 10-12

If the forum blocks the download, copy the page text into `thread.txt` and run `python update.py thread.txt`. Another model: `--model gpt-oss:20b`.

Runs that players sent in with the app: `python update.py --sent`. Look at the printed list before you open a pull request.

With Claude or Antigravity: open the repo and ask for "update the runs". The steps are in `AGENTS.md`.

Sources: a run or a mission tip can carry `u`, a link to the forum post, Reddit post, Reddit comment or wiki page it comes from. The app then links there instead of to the thread page.

New Warframes and weapons after a patch:

    python update.py --items
    node tools/prints.js

The second line makes the fingerprints that `scan.js` needs to recognise the new items on a screenshot of the game.

---

Fan project, not affiliated with Digital Extremes. Item data and images: [WFCD](https://github.com/WFCD/warframe-items). Game images © Digital Extremes, linked and not stored here apart from the screenshots.
