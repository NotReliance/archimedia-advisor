# Tasks

Status: open, in progress (who, branch), review, done.

| # | Task | Lead | Status | Handover |
|---|---|---|---|---|
| 1 | English app with the new design | Claude | done | Sample week, phone, tablet and desktop checked |
| 2 | Turn on GitHub Pages (`main`, `/ (root)`) | Owner | done | Live at https://notreliance.github.io/archimedia-advisor/ |
| 3 | Score the weekly buffs, e.g. +300% damage | Claude, then Antigravity for the input field | review, then open for Antigravity | Scoring is done in `claude/slot-buffs`. The buff belongs to the slot, not the item (wiki, update 44.0). Left: one select per slot in `EquipmentGroup` with `RULES.buffs.filter(b => b.s.includes(slot))`, saved as `week.buffs = {F, P, S, M}` holding the key `k`, and passed as `buffs: w.buffs` to `engine.recommend()`. Weeks saved without `buffs` must still load |
| 4 | Store Overframe builds per item | Antigravity | review | `antigravity/overframe-links`: stopped before scraping. M.O.B.A. Network's Terms of Service (`https://wearemoba.com/terms-of-service/`, covering `overframe.gg`) Section 12 ("Prohibited Conduct") forbid accessing the site by any robot, spider, scraper, crawler or other automated means; `overframe.gg/robots.txt` disallows `/api/`, `/search/` and AI crawlers; `https://overframe.gg/` also returns HTTP 403 (`cf-mitigated: challenge`). Keeping the existing search link unless links are entered manually by the user |
| 5 | Load missions and restrictions of the week automatically | Claude | open | Check whether a community API provides them |
| 6 | Read the weekly selection from a screenshot | open | open | |
| 7 | Sync item states between PC and phone | open | open | Needs a small database |
| 8 | Stop the Dark Reader extension from recoloring the app | Claude | done | One meta tag in `index.html`, checked on the live page |
| 9 | Check and fix UI across viewports, modes, themes and long names | Antigravity | done | `antigravity/ui-check`: fixed mission select truncation, narrow weapon card wrapping/alignment, bar label width, item/chevron overflow, bottom bar clearance and safe lookups in `styles.css` and `components.js` |
| 10 | Make the app installable on Android and usable offline (PWA) | Antigravity | done | `antigravity/pwa`: `manifest.webmanifest`, own geometric icons under `icons/`, network-first `sw.js`, relative paths and `file://` safe |
| 11 | Show sources (wiki, forum, Reddit) and game images | Claude | review | `claude/sources-and-images`. Left: the runs so far only know their thread page. Exact post links (`u`) need a new pass over the thread, `update.py --pages` reads them, not yet tested on the real forum |
