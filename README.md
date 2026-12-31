# Archimedea Advisor

**[Open the app](https://notreliance.github.io/archimedia-advisor/)** — no installation or account needed (you can also open `index.html` directly from disk).

Archimedea Advisor recommends a loadout for Warframe's Elite Deep Archimedea (EDA) and Elite Temporal Archimedea (ETA). Enter your weekly selection, missions and restrictions, and it names the best combination, which requirement to skip for your points goal, and tips for the week's hazards.

## How to use it

1. **Load this week's missions** — pick **EDA** or **ETA** and tap **Load this week** to fetch the current missions, deviations and risks automatically (or edit them by hand).
2. **Enter your offered equipment** — tap **Read a screenshot** (or paste a screenshot) to scan your offered items and "not in arsenal" warning triangles locally on your device (Kitguns and Zaws have no picture and have to be picked by hand), or type names into Quick entry.
3. **Read the recommendation** — mark what you have built or do not own, set your points goal (34 is enough for the Legendary reward), and check the recommended loadout, skip choice, and mission/restriction tips.

## Screenshots

<p>
  <img src="docs/screenshots/phone-input.png" alt="Phone view of the Input tab showing Missions, Quick entry, Read a screenshot, Points goal and the sticky bottom bar" width="210">
  <img src="docs/screenshots/phone-result.png" alt="Phone view of the Result tab showing the recommended Saryn loadout, weapon boxes, skip suggestion and 34 of 37 points bar" width="210">
  <img src="docs/screenshots/phone-guides.png" alt="Phone view of the Result tab showing How to play Saryn (Survive and Damage lines) and the Incarnon forms card for Latron and Lex" width="210">
  <img src="docs/screenshots/phone-tips.png" alt="Phone view of the Tips, mods and arcanes card showing restriction tips, folded mod and arcane lists, and Good to know every week" width="210">
</p>

![Desktop view in dark theme showing Input on the left and the recommended Saryn loadout with How to play Saryn below on the right](docs/screenshots/desktop-dark.png)

![Desktop view in light theme showing Input on the left and the recommended Saryn loadout with How to play Saryn below on the right](docs/screenshots/desktop-light.png)

## Features

- **EDA and ETA modes** with dedicated missions, deviations, risks, restrictions and color themes (teal for EDA, red for ETA), plus **dark and light** themes.
- **One-tap weekly mission loader** (`Load this week`) pulling the current rotation from `api.warframestat.us`, with a compact summary and expandable manual editor.
- **Local screenshot reader** (`Read a screenshot` or clipboard paste) that recognises offered Warframes and weapons plus "not owned" warning triangles directly in your browser (Kitguns and Zaws have no picture and have to be picked by hand) — pictures never leave your device.
- **Quick entry** with typo tolerance and clickable suggestion chips for Warframes, weapons, missions and restrictions.
- **Persistent arsenal tracking** stored in your browser: item states (`Built`, `No build`, `Don't own`), weekly slot buffs, personal `https://` build links per item, and persistent **Backup Warframes** and **Backup weapons** used whenever a slot is skipped.
- **Points goal and skip optimizer** (`37`, `34`, `31` or `28` points, `Squad` or `Solo`), showing the best loadout, which requirement to skip, close-second choices (`Nearly as good` / `or ...`), and a **What skipping gains you** bar chart.
- **How to play each Warframe**: a **How to play** card below the recommended loadout (and inside **Compare all options**) with two plain-English lines — **Survive** and **Damage** — naming abilities with their keyboard numbers (`1`–`4`) and a Wiki link.
- **How to switch on each Incarnon form**: an **Incarnon forms** card below the Warframe tip (and inside **Compare all options**) explaining how to charge and activate the Incarnon form of each recommended Incarnon weapon, with a Wiki link.
- **Transparent explanations and tips**: per-item score reasons (`Why ...?`), full option comparison, similar runs from the forum thread linked to their exact posts, folded mission/deviation/risk hints, and restriction-specific tips, mods, auras, arcanes, companions and Helminth notes (automatically hiding anything blocked by active restrictions or incompatible Warframes).
- **Built-in newcomer help**: a 3-step **Getting started** guide on first visit, unlock requirements, a 12-term glossary, and inline `?` explanations.
- **Keyboard and screen-reader support**: skip link (`Skip to content`), region landmarks, `Escape` to close inline forms, help boxes, suggestions and the screenshot preview, preserved focus across redraws, and accessible button labels with live-region announcements.
- **Offline PWA support**: installable on phones and desktops, works offline (caching shown item pictures), and lets you log your own runs (what you really took, not only what the app suggested) or import/export run JSON.
- **Send a run anonymously** (only if you press the button after "How did it go?"): no name, no account, no free text. The app shows exactly what is sent, and you can withdraw it. Sent runs are checked before they count ([how it works](server/README.md)).

## Data and accuracy

Recommendations combine four sources:

- **218 player runs** from the Warframe forum thread ([Your EDA/ETA experience this week](https://forums.warframe.com/topic/1517346-your-edaeta-experience-this-week/))
- **Digital Extremes' 2025 play-time statistics** of players with Mastery Rank 20 to 30 ([Warframe Stats](https://www.warframe.com/en/community/stats)) and July 2026 EDA/ETA Warframe favorites
- **Hand-set rules and wiki-checked tips** covering Warframes, Incarnon weapons, restrictions, mission deviations, risks, mods, auras, arcanes, companions and Helminth abilities
- **Item catalog and images** from [WFCD warframe-items](https://github.com/WFCD/warframe-items)

Tested against the recorded forum runs with known offers (`node test/backtest.js`, hiding each run while predicting it):

| Slot | Choices tested | Blind guessing | Archimedea Advisor | Range |
|---|---:|---:|---:|---|
| Weapons | 196 | 34% | **66%** | 59% to 72% |
| Warframes | 71 | 34% | **49%** | 37% to 61% |

Here, "right" means the app's first-place pick is the one the player actually took. Weapon recommendations are right in about two of three cases, while Warframe scores are still only modestly better than guessing (mostly helpful for ruling out weak picks and restriction traps), so treat the result as a rough guide rather than a damage calculation.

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
