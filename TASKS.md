# Tasks

Status: open, in progress (who, branch), review, done.

| # | Task | Lead | Status | Handover |
|---|---|---|---|---|
| 1 | English app with the new design | Claude | done | Sample week, phone, tablet and desktop checked |
| 2 | Turn on GitHub Pages (`main`, `/ (root)`) | Owner | done | Live at https://notreliance.github.io/archimedia-advisor/ |
| 3 | Score the weekly buffs, e.g. +300% damage | Claude, then Antigravity for the input field | done | Scoring merged (`claude/slot-buffs`); input selects done in `antigravity/buff-input` (`EquipmentGroup` select per slot, saved in `week.buffs`, passed to `engine.recommend()`, clears on New week, loads old saved weeks without `buffs`, no select on Backup Warframes) |
| 4 | Own build links per item | Antigravity | open | Collecting builds automatically is out: the terms of service that cover Overframe (section 12) and its `robots.txt` do not allow it. The owner enters links by hand, for example https://overframe.gg/items/arsenal/8095/brysko/ . Wanted: for every Warframe and weapon, one or more `https` links with an optional title, to add and delete at the item. Show them there and under "Why ...?", next to the wiki link. Save them as `links` in the browser, `{"FBrysko":[{"u":"https://...","t":"..."}]}`; data saved without `links` must still load. Never fetch the linked page, never put links in the repo. Build it in `antigravity/overframe-links` |
| 5 | Load missions and restrictions of the week automatically | Claude | open | Check whether a community API provides them |
| 6 | Read the weekly selection from a screenshot | open | open | |
| 7 | Sync item states between PC and phone | open | open | Needs a small database |
| 8 | Stop the Dark Reader extension from recoloring the app | Claude | done | One meta tag in `index.html`, checked on the live page |
| 9 | Check and fix UI across viewports, modes, themes and long names | Antigravity | done | `antigravity/ui-check`: fixed mission select truncation, narrow weapon card wrapping/alignment, bar label width, item/chevron overflow, bottom bar clearance and safe lookups in `styles.css` and `components.js` |
| 10 | Make the app installable on Android and usable offline (PWA) | Antigravity | done | `antigravity/pwa`: `manifest.webmanifest`, own geometric icons under `icons/`, network-first `sw.js`, relative paths and `file://` safe |
| 11 | Show sources (wiki, forum, Reddit) and game images | Claude | review | `claude/sources-and-images`. Left: the runs so far only know their thread page. Exact post links (`u`) need a new pass over the thread, `update.py --pages` reads them, not yet tested on the real forum |
| 12 | Keep shown game pictures available offline | Antigravity | review | `antigravity/offline-pictures`: `archimedea-advisor-img-v1` cache in `sw.js` for `https://cdn.warframestat.us/img/` (cache-first with background refresh for opaque responses, 40-image cap, no preloading, no repo image files) + cache deletion on `.art img` error in `app.js` |
