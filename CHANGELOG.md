# Changelog

Every pull request adds its own entry with the next version number. If two pull requests collide on the same number, the later one takes the next number.

Times are in German time (CET). Every merged pull request increases the version by one, in the order the merges landed on `main`.

## 2027-01-02

- **1.80** · `claude/trait-fixes`
  Fairer Warframe scores after a check of all 67 Warframes on the Wiki: Nidus, Trinity, Nezha and Yareli no longer count as "rarely gets hit", Equinox no longer counts as unprotected, and Caliban, Brysko and Nyx got a feature that was missing. The reason for every feature is in [docs/traits.md](docs/traits.md).

- **1.79** · [#79](https://github.com/NotReliance/archimedia-advisor/pull/79)
  Audited every hand-written trait letter of all 67 Warframes in `data/rules.js` against the official Warframe Wiki ability pages and the definitions in `data/README.md`. Added `docs/traits.md` with one row per Warframe (current letters, short Wiki-verified reason with ability name and numbers for each letter, notes on missing/borderline letters, and Warframe Wiki link) and listed all suggested letter additions/removals with exact `test/backtest.js` deltas in the pull request without changing `data/rules.js`, `engine.js`, or any scores.

- **1.78** · [#76](https://github.com/NotReliance/archimedia-advisor/pull/76)
  Docs and screenshots only: refreshed all six README screenshots from the sample week (showing both the **Play** and **Why & Compare** phone tabs, the foldable **How to play** / **Incarnon form** cards, and desktop dark/light views), tightened `README.md` Features and Data and accuracy in plain language with verified counts (67 Warframes, 377 weapons, 218 runs, 67% weapon and 54% Warframe backtest), linked PRs #74–#78 in `CHANGELOG.md`, and marked tasks 61, 62, 63 and 65 done in `TASKS.md`.

- **1.77** · [#78](https://github.com/NotReliance/archimedia-advisor/pull/78)
  Better Warframe scores, found by looking at every case in which players took something else than the app would: one plus is no longer counted twice (Nezha and five others), Khora and Equinox no longer get two reasons that contradict each other, Mag and Dagath no longer count as unprotected, and Ember, Atlas and Frost lose less under Dropped Guard.

- **1.76** · [#77](https://github.com/NotReliance/archimedia-advisor/pull/77)
  Added `test/misses.js` to print every Warframe and weapon choice that `engine.js` gets wrong under the leave-one-out rules of `test/backtest.js` (run date, mode, slot, offered items, player pick, engine preference, point gap, and full reasons for both items, plus an overrated/underrated summary). Audited all 36 Warframe misses and 65 weapon misses against the Warframe Wiki and listed 9 suggestions with exact backtest deltas in the pull request without changing `engine.js`, `data/rules.js`, or any scores.

- **1.75** · [#75](https://github.com/NotReliance/archimedia-advisor/pull/75)
  Split the Result page below `1000 px` into two tabs at the top — **Play** (loadout, How to play, Incarnon form, Missions and tips, Tips mods and arcanes, How did it go?) and **Why & Compare** (Why ...?, What skipping gains you, Compare all options, Similar runs) — with the contact card at the end of both, Play always open first (including after a new week, mode switch, or opening Result from the bottom bar), automatic tab switching for cross-tab links, and full desktop layout unchanged from `1000 px` up. Also made **How to play** and **Incarnon form** foldable via their headings (open by default, remembered independently per card in optional `folded` inside `archimedea-advisor-1`, sanitized on load, never sent or exported with a run). Both work with keyboard and screen readers (`ArrowLeft`/`ArrowRight`/`Home`/`End`, `aria-selected`, `aria-expanded`, `>= 44 px` targets, no focus or scroll jumps). Added `test/browser_result_tabs.py` and verified across Chromium, Firefox, and WebKit.

- **1.74** · [#74](https://github.com/NotReliance/archimedia-advisor/pull/74)
  Fairer scores for melee weapons: until now a restriction took the same points from every melee weapon. Glaives and gunblades now lose less under Dull Blades and nothing under Entanglement, Postmortal Surges and Corrupted Flesh, because they fight from a distance. Glaive explosions count as bad at hitting weak points, and wide ones lose a little under Low Yield.

## 2027-01-01

- **1.73** · [#60](https://github.com/NotReliance/archimedia-advisor/pull/60)
  Docs only: `AGENTS.md` now covers the server, the runs that players send in, and the new tests.

- **1.72** · [#73](https://github.com/NotReliance/archimedia-advisor/pull/73)
  Checked all 166 melee weapon families in `data/items.js` against the Warframe Wiki (`Module:Weapons/data/melee` and weapon pages) and added `MELEE_CLASS`, `MELEE_FAR`, `MELEE_INC_FAR` and `MELEE_BOOM` to `update.py`, then regenerated `data/items.js`: 164 melee families now carry their exact Wiki weapon class in `c` (`Dark Split-Sword` and `Zaw` omitted because they have no single fixed class), 31 carry `far = 1` (normal use hits from a distance), 6 carry `far = 2` (only Incarnon form hits from a distance), and 15 carry `boom = 1` with their normal/heavy explosion radius in meters (`rad`). Documented in `data/README.md`. No changes to `engine.js` or scores yet.

- **1.71** · [#71](https://github.com/NotReliance/archimedia-advisor/pull/71)
  Tested the whole app in Firefox (`159.0`) and WebKit/Safari (`27.2`) alongside Chromium (`159.0`) on phone (`390 × 844`, touch) and PC (`1440 × 900`), in both modes and both themes. Added `viewport-fit=cover` in `index.html`, safe-area top/left/right/bottom paddings on `.skip-link`, `#header`, `main` (narrow and `>= 1000 px` wide layouts), `#bottom-bar`, and mobile `scroll-padding-bottom` in `styles.css` so iPhone portrait and landscape notches/home bars stay clear; styled `<select>` with `appearance: none` and a clean chevron so Safari/WebKit uses the app theme background instead of a gray native button; added `test/browser_safe_area.py` (Chromium CDP `Emulation.setSafeAreaInsetsOverride` for portrait, landscape phone, and wide landscape); and added `test/browser_helper.py` so every `test/browser_*.py` test accepts `BROWSER=chromium|firefox|webkit` (defaulting to Chromium). All browser tests pass in Chromium, Firefox, and WebKit.

- **1.70** · [#72](https://github.com/NotReliance/archimedia-advisor/pull/72)
  Fairer scores for guns: guns that need no ammo (Shedu, Cycron, Plinx and ten more) no longer lose points under Undersupplied and Ammo Deficit, they gain some. Low Yield now counts by the real explosion radius and only above 3 m, so Ignis or Laetum lose nothing and Kuva Bramma loses a lot. Guns that explode only in their alt-fire or Incarnon form are no longer treated like launchers.

- **1.69** · [#70](https://github.com/NotReliance/archimedia-advisor/pull/70)
  Checked all 211 primary and secondary weapons in `data/items.js` against the Warframe Wiki (`Module:Weapons/data` and weapon pages) and added `BATTERY`, `ALT_AOE` and `AOE_RADIUS` to `update.py`, then regenerated `data/items.js`: 13 guns now carry `b = 1` (main fire recharges or needs no ammo pickups), 31 of the 79 AoE guns now carry `a = 2` (only alt-fire, reload throw, zoom toggle or Incarnon form explodes), and all 48 main-fire AoE guns (`a = 1`) carry their main-fire explosion radius in meters (`rad`). Documented in `data/README.md`. No changes to `engine.js` or scores yet.

## 2026-12-31

- **1.68** · [#68](https://github.com/NotReliance/archimedia-advisor/pull/68)
  Shortened and reordered the Result page for phones (`390 × 844`) without changing the look, functions or saved data: folded each mission in "Missions and tips" into a tappable row showing its number, name, twist and risks (shrinking the card from ~1,460 px to 332 px), folded "Similar runs by other players (N)" like "Compare all options" (shrinking it from ~848 px to 82 px), and placed "Missions and tips", "Tips, mods and arcanes", and "How did it go?" ahead of the scoring breakdown ("Why ...?" and "What skipping gains you"). Total phone length drops from 7.1–7.8 screens to 4.7–5.5 screens and "How did it go?" moves from 6.5 screens to 2.9 screens. Also fixed "Copy Discord name" so the button label resets back after 2 seconds.

- **1.67** · [#69](https://github.com/NotReliance/archimedia-advisor/pull/69)
  Stress-tested the screenshot reader (`scan.js`) across 30 synthetic EDA and ETA screens built from public item pictures (16:9, 16:10, 21:9, 32:9, 4:3, 720p to 4K, 75%–125% UI scale, UI themes, bright/dark/washed-out HDR, strong JPG compression, cropped views, black bars, and phone photos). Added 2D grid refinement (`fitGrid`) in `scan.js` so scaled menus, cropped views, and slightly tilted phone photos keep outer rows and warning triangles aligned; added black-bar trimming (`trimBars`) and 32:9/4:3 fast paths (cutting 32:9 centered, 4:3 width-scaled, and black-bar reads by 70–85%); added clear one-sentence error messages in `app.js` for tilted or unreadable photos; extended `test/scan.js` and `test/browser_screenshot_ui.py`; and fixed `test/browser_scan.py` for lazy-loaded `scan.js`. Zero wrong-but-sure items across all found screens.

- **1.66** · [#67](https://github.com/NotReliance/archimedia-advisor/pull/67)
  Faster taps and smaller startup on slower phones without changing the look, offline support, or saved data: lazy-loaded `weekly.js`, `scan.js`, and `data/prompt.js` on demand (cutting startup transfer from 437.4 KB / 12 files to 398.7 KB / 9 files), skipped rebuilding unchanged DOM panels and hidden mobile Result DOM on input taps, updated item state buttons in place (cutting median item-state tap latency from 397 ms to 87 ms and restriction tap latency from 415 ms to 163 ms at 4x CPU), added explicit `width`/`height` on item pictures to prevent layout jumps, and bumped `sw.js` cache to `v2`.

- **1.65** · [#66](https://github.com/NotReliance/archimedia-advisor/pull/66)
  Fairer scores for Warframes under 12 restrictions, twists and risks, from suggestions of Antigravity's audit. Examples: Hildryn no longer loses points for missing energy she never uses, Fractured Armor only hurts Warframes that rely on armor, and Warframes that rarely get hit are better under Hypersensitive. New in the rules: letters after a `!` must be missing.

- **1.64** · [#65](https://github.com/NotReliance/archimedia-advisor/pull/65)
  Audited all 25 restrictions (`mods`), 35 twists (`deviations`), 33 risks (`risks`) and all `tips` in `data/rules.js` against the Warframe Wiki (`Deep_Archimedea` and `Temporal_Archimedea`). Fixed three factual details without changing any weights or trait letters: `Low Yield` (effect text and tip now say explosion radius is set to 3 m rather than capped/shrunk), `Fissure Cascade` (enemy level rises by 1 every 10 s), and `Sealed Armor` (split into `EDA`/`*` and `ETA`/`Exterminate` to match mission compatibility in both modes). Listed suggested `w`/`wf` trait-letter adjustments separately in the pull request for backtesting.

- **1.63** · [#64](https://github.com/NotReliance/archimedia-advisor/pull/64)
  Two Incarnon tips no longer name a number on which the Wiki pages disagree: the explosion radius of Despair, and the punch through of Lato, which differs between its variants. Antigravity compared the other 38 tips with the Wiki, all other numbers are right.

- **1.62** · [#63](https://github.com/NotReliance/archimedia-advisor/pull/63)
  Docs and screenshots only: updated `README.md` with the Warframe Survive/Damage tips, Incarnon form activation tips, and keyboard/screen-reader support, refreshed all five screenshots on the current app, and added a new phone screenshot (`phone-guides.png`) showing "How to play" and "Incarnon forms" (Latron and Lex).

- **1.61** · [#61](https://github.com/NotReliance/archimedia-advisor/pull/61)
  Added `weaponTips` in `data/rules.js` for all 53 Incarnon weapons (`i = 1` in `data/items.js`): one plain-English sentence (at most 110 characters) from the Warframe Wiki explaining how to charge and activate the Incarnon form and what it does, plus its Wiki link. Shown directly below the Warframe tip card for recommended Incarnon weapons (with a `?` link to the Incarnon glossary term, 16 px text) and inside each offered Incarnon weapon's row in "Compare all options". No scores changed.

- **1.60** · [#62](https://github.com/NotReliance/archimedia-advisor/pull/62)
  Checked all weapon flags `i` (Incarnon form) and `a` (area damage) in `data/items.js` against the Warframe Wiki. All 53 Incarnon weapons matched in both directions. Fixed `update.py` to check all weapon attacks (not only the first three) and added `EXTRA_AOE` for `Komorex`, `Ignis` and `Embolist`, then regenerated `data/items.js` with `python3 update.py --items`: `Alternox`, `Ignis`, `Komorex`, `Miter`, `Embolist` and `Onos` now have `a: 1`. Backtest accuracy stays unchanged (48% Warframes, 66% weapons).

- **1.59** · [#59](https://github.com/NotReliance/archimedia-advisor/pull/59)
  Three mistakes in the recommendation are fixed, found by Antigravity with thousands of random weeks. (1) The Warframe is now chosen by the value of the whole loadout. Before, one that deals the damage itself could win although it wasted a very good weapon. This changes about 3 of 100 weeks, and the reason is shown under "Compare all options". (2) The order in which you type your items never changes the result. (3) Unknown names in old saved data can no longer stop the app. New test: `test/fuzz.js` checks 2,000 random weeks against a simple calculation of all combinations.

- **1.58** · [#58](https://github.com/NotReliance/archimedia-advisor/pull/58)
  Keyboard and screen-reader pass across the whole app without changing the look or saved data: added a skip link ("Skip to content"), region landmarks on Input and Result, item-specific button labels in the screenshot preview and "Your runs", `Escape` key closing for inline forms, help boxes, suggestions, the guide and the screenshot preview, live-region confirmation for "Copy Discord name", reduced-motion-safe scroll + focus for "Backup Warframes", bottom-bar `scroll-padding-bottom` on phones, and reliable focus retention after every redraw (`New week`/`Undo`, `Close` guide, build-link forms, deleting items/links/runs, mobile theme toggle and bottom-bar tab switches). Added `test/browser_keyboard.py`.

- **1.57** · [#57](https://github.com/NotReliance/archimedia-advisor/pull/57)
  "Send anonymously" is harder to break, after a stress test by Antigravity. In the app: a run you delete while it is being sent is always withdrawn, even if the answer gets lost, and without the Warframes you were offered the app says what is missing instead of failing. On the server: if the item lists cannot be read as expected, it says so instead of refusing good runs for an hour. In `update.py --sent`: whatever the server answers, nothing hangs, crashes or puts free text into the data.

- **1.56** · [#56](https://github.com/NotReliance/archimedia-advisor/pull/56)
  Split every Warframe tip in `data/rules.js` into two plain-English sentences (`Survive` and `Damage`, each at most 110 characters) that start with what to do and name each ability with its keyboard number (`1`–`4`) from the Warframe Wiki, shown as two labeled lines in "How to play" (16 px) and "Compare all options".

- **1.55** · [#55](https://github.com/NotReliance/archimedia-advisor/pull/55)
  New button "Send anonymously" below "How did it go?": a saved run can be sent in, so that the advice gets better for everyone. Nothing leaves your device before you press it, the app lists exactly what is sent, and you can change or withdraw it later. No name, no account, no free text, no saved IP address. Sent runs are checked by hand before they count. For this the project has its first small server (`server/`). Also fixed: the points of a saved run now follow every change in "How did it go?" at once.

- **1.54** · [#54](https://github.com/NotReliance/archimedia-advisor/pull/54)
  "How did it go?" now asks what you really took. The recommendation is filled in, and you can change the Warframe, the weapons and the restrictions before or after you save. Until now the app always saved its own recommendation, even if you played something else, and so it learned from itself. Also fixed: changing the answer in EDA could delete the run you saved in ETA, and a failed run no longer claims to have reached its points.

- **1.53** · [#53](https://github.com/NotReliance/archimedia-advisor/pull/53)
  Two new tips under "Good to know every week": which companions players rate highest, and which Helminth favorites fit EDA and ETA and which do not. Compared the community rankings of Overframe with the known runs. They do not make the recommendation better, so the scores stay as they are.

- **1.52** — 04:57 CET · [#52](https://github.com/NotReliance/archimedia-advisor/pull/52)
  Added a "How to play <Warframe>" card (16 px text and Wiki link) directly below the hero card for both rolled and backup Warframes, showed each offered Warframe's tip inside its opened row in "Compare all options", and applied the 11 clearer newcomer wordings from PR #47 to `data/rules.js`.

- **1.51** — 04:48 CET · [#50](https://github.com/NotReliance/archimedia-advisor/pull/50)
  Docs and screenshots only: added `CHANGELOG.md`, rewrote `README.md` as the project info page with live app link, features and backtest accuracy, and added sample-week screenshots via `test/screenshots.py`.

- **1.50** — 04:44 CET · [#51](https://github.com/NotReliance/archimedia-advisor/pull/51)
  Tests and docs only: fixed offline request blocking in six browser tests for newer Playwright versions and documented the updated Warframe traits, tips and backtest numbers in `data/README.md`.

- **1.49** — 04:39 CET · [#49](https://github.com/NotReliance/archimedia-advisor/pull/49)
  Folded the general "Every week" tips in "Tips, mods and arcanes" under "Good to know every week (7)" so this week's restriction tips come first, fixed `Kitgun (Secondary)` splitting its closing bracket onto its own line at 360 px, and updated the empty-week notice to point straight to adding equipment.

- **1.48** — 04:38 CET · [#48](https://github.com/NotReliance/archimedia-advisor/pull/48)
  Checked all 67 Warframes against the Warframe Wiki, corrected 14 trait entries (raising Warframe backtest accuracy from 44% to 48%), and added a short wiki-backed tip for every Warframe in `data/rules.js` (to be shown in the interface later).

- **1.47** — 04:30 CET · [#47](https://github.com/NotReliance/archimedia-advisor/pull/47)
  Checked every restriction, tip, mission, deviation and risk text against the Warframe Wiki and corrected 9 factual mistakes — the biggest one being boss hints from 1.45 that described the Fragmented One, who only appears on the Steel Path and not in EDA.

- **1.46** — 04:23 CET · [#46](https://github.com/NotReliance/archimedia-advisor/pull/46)
  Made the first visit on a phone easier: Quick entry and "Read a screenshot" now sit right below Missions, adding items shows a short confirmation of how many items were added, and the bottom bar visibly says "Result" or "Input". In the "Why ...?" card, only the top item starts open and the rest fold below it.

- **1.45** — 04:17 CET · [#45](https://github.com/NotReliance/archimedia-advisor/pull/45)
  Filled every remaining gap in mission, deviation and risk tips, including new boss hints for the H-09 Efervon Tank, the Fragmented and Disruption. General mission tips now fold cleanly inside "Missions and tips" so the card stays shorter on phones.

- **1.44** — 04:09 CET · [#44](https://github.com/NotReliance/archimedia-advisor/pull/44)
  Shortened the equipment list on phones by replacing each item's "Add build link" row with a compact link button next to the state buttons; saved links stay one tap away. Added Digital Extremes' annual play-time statistics as a linked source under "Data and method".

- **1.43** — 03:57 CET · [#43](https://github.com/NotReliance/archimedia-advisor/pull/43)
  Weapon scores now include Digital Extremes' 2025 play-time statistics of players with Mastery Rank 20 to 30, raising weapon accuracy in the backtest from 61% to 66%. Hildryn, Dante and Valkyr also receive a small bonus as the top EDA/ETA Warframes from Digital Extremes' July 2026 chart.

- **1.42** — 00:30 CET · [#42](https://github.com/NotReliance/archimedia-advisor/pull/42)
  The "Take this loadout" card now shows when a second Warframe ("Nearly as good: ...") or weapon ("or ...") is nearly as good as the top pick, so you can pick the one you have built better.

- **1.41** — 00:25 CET · [#41](https://github.com/NotReliance/archimedia-advisor/pull/41)
  Scoring engine update behind close-second recommendations: `recommend()` now reports a close second Warframe or weapon when two owned choices are nearly tied. Visible in the app since 1.42.

- **1.40** — 00:24 CET · [#40](https://github.com/NotReliance/archimedia-advisor/pull/40)
  Task list update only: added the idea of letting players send in anonymous runs later.

- **1.39** — 00:13 CET · [#39](https://github.com/NotReliance/archimedia-advisor/pull/39)
  Added an accessible `aria-label="Screenshot"` name to the hidden screenshot file input for screen readers.

- **1.38** — 00:11 CET · [#38](https://github.com/NotReliance/archimedia-advisor/pull/38)
  Added 33 more player runs from the forum thread (218 total), completed missing offered items on 22 runs, and added four tips. Corrected a data mistake where 14 runs listed the player's own Warframe pick among the offered Warframes, which had made the Warframe backtest look higher than it really was (41% instead of 56%).

- **1.37** — 00:09 CET · [#37](https://github.com/NotReliance/archimedia-advisor/pull/37)
  After a second wiki check, made one hint more exact (Brief Respite restores shields before Framecurse Syndrome takes 150 away, making it weaker there) and added one new hint for Stage Defense (healing over time pauses for a few seconds whenever Flare is hit).

## 2026-12-30

- **1.36** — 23:59 CET · [#36](https://github.com/NotReliance/archimedia-advisor/pull/36)
  Added four wiki-backed mission hints covering healing defense targets like Flare, Vazarin's Protective Sling on Flare, Legacyte damage limits, and the conflict between Vamp Rock and Vampyric Liminus when both are active at once.

- **1.35** — 23:39 CET · [#35](https://github.com/NotReliance/archimedia-advisor/pull/35)
  Fixed screenshot scanning missing the "not in arsenal" warning triangle behind large Warframes like Inaros.

- **1.34** — 23:30 CET · [#34](https://github.com/NotReliance/archimedia-advisor/pull/34)
  Improved screenshot scanning so warning triangles are detected reliably even behind large items (such as Rhino or Staticor) and on cropped screenshots with different menu themes.

- **1.33** — 23:24 CET · [#33](https://github.com/NotReliance/archimedia-advisor/pull/33)
  Added a "Questions or feedback?" card at the bottom of the app with a button that copies the owner's Discord name (`reliance`).

- **1.32** — 23:16 CET · [#32](https://github.com/NotReliance/archimedia-advisor/pull/32)
  Added 33 wiki-checked mods, auras, companions and Focus school tips that counter active restrictions, placed in a folded "Mods and arcanes that help" list under each restriction so the card stays manageable on phones.

- **1.31** — 23:09 CET · [#31](https://github.com/NotReliance/archimedia-advisor/pull/31)
  Added 21 arcane tips that help against active restrictions and filtered them by Warframe traits so frames like Hildryn or Inaros do not see energy or shield arcanes that cannot work for them.

- **1.30** — 22:58 CET · [#27](https://github.com/NotReliance/archimedia-advisor/pull/27)
  Added the "Read a screenshot" button, paste support and preview card: you can pick or paste a screenshot of your weekly offering, review all 12 detected items (including "not owned" warning triangles), fix anything unsure, and apply them with Undo support — all locally on your device.

- **1.29** — 22:53 CET · [#30](https://github.com/NotReliance/archimedia-advisor/pull/30)
  Added new or more exact hints for 16 mission twists and 5 risks (11 twists and 2 risks were completely new), plus 5 hints for missions and a weekly tip on Murmur, Scaldra and Techrot damage weaknesses.

- **1.28** — 22:52 CET · [#29](https://github.com/NotReliance/archimedia-advisor/pull/29)
  Developer tool and docs only: added `test/backtest.js` to measure how often the scoring engine matches what players actually picked in the forum thread. First result: Warframes 56% (which turned out too high and was corrected in 1.38) and weapons 58%.

- **1.27** — 22:51 CET · [#28](https://github.com/NotReliance/archimedia-advisor/pull/28)
  Checked every restriction, mission twist, risk and Warframe trait against the Warframe Wiki and corrected several mistakes — for example, Channeled Greed only drains shields while a channeled ability is active rather than permanently.

- **1.26** — 21:26 CET · [#26](https://github.com/NotReliance/archimedia-advisor/pull/26)
  Added the local screenshot recognition engine (`scan.js`) and outline fingerprints (`data/prints.js`) for 441 Warframes and weapons so the app can read offered items directly in the browser without uploading images. The button for it came with 1.30.

- **1.25** — 20:53 CET · [#25](https://github.com/NotReliance/archimedia-advisor/pull/25)
  Fixed a bug where deleting items from the sample week and entering your own left the sample missions and restrictions mixed into your week. Your first own entry now clears the entire sample week cleanly.

- **1.24** — 18:47 CET · [#24](https://github.com/NotReliance/archimedia-advisor/pull/24)
  Task list update only: marked finished tasks and recorded work starting on screenshot recognition.

- **1.23** — 18:45 CET · [#23](https://github.com/NotReliance/archimedia-advisor/pull/23)
  Code comments only: added plain-English explanations throughout `components.js`, `styles.css` and `index.html`, with no behavior changes.

- **1.22** — 18:37 CET · [#22](https://github.com/NotReliance/archimedia-advisor/pull/22)
  Code comments only: added plain-English explanations throughout `app.js`, `weekly.js` and `sw.js`, with no behavior changes.

- **1.21** — 18:35 CET · [#21](https://github.com/NotReliance/archimedia-advisor/pull/21)
  Added 21 more player tips covering 15 additional restrictions (bringing coverage to 21 of 25 restrictions) and added a newcomer note for players missing many offered items.

- **1.20** — 18:24 CET · [#20](https://github.com/NotReliance/archimedia-advisor/pull/20)
  Added the newcomer help interface: a collapsible 3-step "Getting started" guide on first visit, "Before you start" unlock requirements, a 12-term glossary, and inline "?" help buttons next to key concepts.

- **1.19** — 17:36 CET · [#19](https://github.com/NotReliance/archimedia-advisor/pull/19)
  Data and tests only: wrote and wiki-checked the newcomer guide, unlock checklist and glossary texts in `data/help.js` ahead of the interface in 1.20.

- **1.18** — 17:35 CET · [#18](https://github.com/NotReliance/archimedia-advisor/pull/18)
  Added backup weapons: entering a fourth weapon in a slot saves it as a persistent backup weapon from week to week, and the recommendation names your best backup weapon whenever a weapon slot is skipped.

- **1.17** — 09:01 CET · [#17](https://github.com/NotReliance/archimedia-advisor/pull/17)
  Added the "Tips from players" card showing restriction-specific and general weekly tips with source links, automatically hiding any tip that an active restriction blocks (such as on-call crew under Gear Embargo).

- **1.16** — 08:32 CET · [#15](https://github.com/NotReliance/archimedia-advisor/pull/15)
  Task list and docs only: added newcomer help to the plan and fixed two small wording details in `data/README.md`.

- **1.15** — 08:31 CET · [#16](https://github.com/NotReliance/archimedia-advisor/pull/16)
  Linked 174 of the 185 forum runs directly to their exact post instead of just the thread page, showing run dates in the Sources line.

- **1.14** — 08:30 CET · [#14](https://github.com/NotReliance/archimedia-advisor/pull/14)
  Added the "Load this week" button to fetch the current EDA and ETA missions, deviations and risks automatically from `api.warframestat.us`, with a compact summary and expandable manual editor.

- **1.13** — 08:22 CET · [#13](https://github.com/NotReliance/archimedia-advisor/pull/13)
  Code comments and docs only: added plain-English explanations to `engine.js` and `update.py` and documented every data field in `data/README.md`, with no behavior changes.

- **1.12** — 08:22 CET · [#12](https://github.com/NotReliance/archimedia-advisor/pull/12)
  Made saved build links appear in the "Why ...?" card even for items that have no forum runs or conflicts yet, and improved automatic labels for untitled build links.

- **1.11** — 08:14 CET · [#11](https://github.com/NotReliance/archimedia-advisor/pull/11)
  Task list update only: planned plain-English code comments for non-programmers.

- **1.10** — 08:12 CET · [#9](https://github.com/NotReliance/archimedia-advisor/pull/9)
  Added personal `https://` build links per Warframe and weapon, saved in your browser and shown alongside the item and in the recommendation.

- **1.9** — 08:07 CET · [#8](https://github.com/NotReliance/archimedia-advisor/pull/8)
  Cached shown Warframe and weapon images in the browser's service worker (up to 100 images) so they stay available offline without storing game images in the repository.

- **1.8** — 08:00 CET · [#10](https://github.com/NotReliance/archimedia-advisor/pull/10)
  Fixed two bugs found after 1.6: the delete button under "Your runs" had been squeezed to 0 px width by the new picture column, and the Warframe Brysko had been skipped during item updates.

- **1.7** — 07:57 CET · [#7](https://github.com/NotReliance/archimedia-advisor/pull/7)
  Added weekly buff dropdowns for the Warframe, primary, secondary and melee slots so you can enter this week's slot buffs in the app.

- **1.6** — 07:42 CET · [#5](https://github.com/NotReliance/archimedia-advisor/pull/5)
  Added Warframe and weapon images (loaded from `cdn.warframestat.us`) and source links to the Warframe Wiki and forum thread pages behind every score, restriction and mission twist.

- **1.5** — 07:38 CET · [#2](https://github.com/NotReliance/archimedia-advisor/pull/2)
  Scoring engine update: added the 11 weekly slot buffs so buffed slots are less likely to be skipped and interact with active restrictions (such as +200% Ability Duration with Abbreviated Abilities). The fields for it came with 1.7.

- **1.4** — 07:35 CET · [#6](https://github.com/NotReliance/archimedia-advisor/pull/6)
  Made the app installable as a Progressive Web App (PWA) on phones and desktops with icons and an offline service worker, while still working when opening `index.html` directly from disk.

- **1.3** — 07:28 CET · [#3](https://github.com/NotReliance/archimedia-advisor/pull/3)
  Workflow rules only: updated `AGENTS.md` with pull request review and merge rules.

- **1.2** — 07:26 CET · [#4](https://github.com/NotReliance/archimedia-advisor/pull/4)
  Fixed layout wrapping, text truncation and spacing across phone, tablet and desktop screens in both EDA/ETA modes and dark/light themes.

- **1.1** — 07:09 CET · [#1](https://github.com/NotReliance/archimedia-advisor/pull/1)
  Added the `darkreader-lock` meta tag so the Dark Reader browser extension stops recoloring the app's built-in dark theme.

- **1.0** — 06:08 CET · initial release (`10ecb90`, `a0a26ef`)
  First version of Archimedea Advisor: static web app for EDA and ETA with quick entry, equipment ownership states, backup Warframes, mission/restriction inputs, loadout scoring from player runs and hand-set rules, skip-impact chart, dark and light themes, and local run tracking.
