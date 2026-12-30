# Tasks

Status: open, in progress (who, branch), review, done.

| # | Task | Lead | Status | Handover |
|---|---|---|---|---|
| 1 | English app with the new design | Claude | done | Sample week, phone, tablet and desktop checked |
| 2 | Turn on GitHub Pages (`main`, `/ (root)`) | Owner | done | Live at https://notreliance.github.io/archimedia-advisor/ |
| 3 | Score the weekly buffs, e.g. +300% damage | Claude, then Antigravity for the input field | done | Scoring merged (`claude/slot-buffs`); input selects done in `antigravity/buff-input` (`EquipmentGroup` select per slot, saved in `week.buffs`, passed to `engine.recommend()`, clears on New week, loads old saved weeks without `buffs`, no select on Backup Warframes) |
| 4 | Own build links per item | Antigravity | review | `antigravity/overframe-links`: manual `https://` build links with optional title per Warframe/weapon, saved under `links` (`{"FBrysko":[{"u":"https://...","t":"..."}]}`) in `localStorage`, add/delete at each item and shown next to Wiki under "Why ...?" (and "Compare all options"). Never fetches linked pages, escapes titles, loads saved data without `links`, no links in repo |
| 5 | Load missions and restrictions of the week automatically | Claude | open | Check whether a community API provides them |
| 6 | Read the weekly selection from a screenshot | open | open | |
| 7 | Sync item states between PC and phone | open | open | Needs a small database |
| 8 | Stop the Dark Reader extension from recoloring the app | Claude | done | One meta tag in `index.html`, checked on the live page |
| 9 | Check and fix UI across viewports, modes, themes and long names | Antigravity | done | `antigravity/ui-check`: fixed mission select truncation, narrow weapon card wrapping/alignment, bar label width, item/chevron overflow, bottom bar clearance and safe lookups in `styles.css` and `components.js` |
| 10 | Make the app installable on Android and usable offline (PWA) | Antigravity | done | `antigravity/pwa`: `manifest.webmanifest`, own geometric icons under `icons/`, network-first `sw.js`, relative paths and `file://` safe |
| 11 | Show sources (wiki, forum, Reddit) and game images | Claude | review | `claude/sources-and-images`. Left: the runs so far only know their thread page. Exact post links (`u`) need a new pass over the thread, `update.py --pages` reads them, not yet tested on the real forum |
| 12 | Keep shown game pictures available offline | Antigravity | done | `antigravity/offline-pictures`: `archimedea-advisor-img-v1` cache in `sw.js` for `https://cdn.warframestat.us/img/` (cache-first with background refresh for opaque responses, 40-image cap, no preloading, no repo image files) + cache deletion on `.art img` error in `app.js` |
| 13 | Explain the code for people who do not program | Claude: `engine.js`, `update.py`, `data/`. Antigravity: `app.js`, `components.js`, `styles.css`, `index.html`, `sw.js` | open | Wanted by the owner: comments in plain English that say "this code does ..., so that ...". Every file starts with what it is for and when it runs. Every section and every function gets one or two sentences, with a small example where it helps. No jargon, or explain the word. Split long lines so that the comments stand next to what they explain (`app.js` has lines of over 800 characters). Nothing may change in how the app behaves. The files in `data/` hold pure JSON and cannot carry comments, their fields are explained in a new `data/README.md`. Start with `app.js`, `components.js` and `styles.css` only after #9 is merged, because nearly every line is touched. One pull request per agent |
