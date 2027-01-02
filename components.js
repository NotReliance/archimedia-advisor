/*
  WHAT THIS FILE IS FOR
  This file builds every piece of HTML that you see on the screen: the header, the newcomer guide, the
  equipment cards, the mission and restriction panels, the recommended loadout card, the skip chart, the
  reasons ("Why ...?"), similar player runs, and the mobile bottom bar.
  Every function here is "pure": it only takes data in and returns an HTML string out. It never touches
  the page directly and never changes your saved state.

  WHEN IT RUNS
  In the browser, whenever app.js calls render() after you load the page or click something.

  WHAT GOES IN
  - st (state): everything you have entered and saved (mode, theme, goal, owned items, backup items, links)
  - e (result): the recommendation calculated by engine.recommend()
  - h (helpers): lookups bundled by app.js (engine, rules, help texts, current week, open panels)

  WHAT COMES OUT
  An object called window.UI containing all screen-builder functions plus small formatting helpers (esc,
  names, date, siteOf, parseHttps, SLOT) that app.js also uses.
*/
(function (root) {
  // ---------------------------------------------------------------------------------------------------------
  // SECTION 1: Safety, icons, labels and formatting helpers.
  // Small tools shared by the screen builders below: escaping text so item names or notes can never break
  // the HTML, drawing crisp SVG icons, formatting scores/dates, and checking allowed source links.
  // ---------------------------------------------------------------------------------------------------------

  // Escapes special HTML characters (&, <, >, ", ') so text from notes, links or titles is always shown as
  // plain text and can never turn into unintended HTML tags.
  const esc = text => String(text ?? "").replace(
    /[&<>"']/g,
    ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])
  );

  // Simple line drawings (SVG paths on a 24x24 grid) for small icons: checkmark, dash, X, trash bin,
  // sun/moon theme icons, squad/solo icons, skip sign, arrows, and the four slot icons (F, P, S, M).
  const PATH = {
    built: "M5 12.5l4.5 4.5L19 7",
    none: "M8 12h8",
    missing: "M7 7l10 10M17 7L7 17",
    trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
    sun: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2"
      + "M5 5l1.500 1.500M17.500 17.500L19 19M5 19l1.500-1.500M17.500 6.500L19 5",
    moon: "M20 14A8.500 8.500 0 0110 4a8.500 8.500 0 1010 10z",
    squad: "M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-4 2.500-6 6-6s6 2 6 6"
      + "M16 5.500a3 3 0 010 5M17.500 14.500c2.300.7 3.500 2.500 3.500 5.500",
    solo: "M12 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM5 20c0-4 3-6 7-6s7 2 7 6",
    skip: "M12 3a9 9 0 100 18 9 9 0 000-18zM6 6l12 12",
    next: "M9 5l7 7-7 7",
    back: "M15 5l-7 7 7 7",
    F: "M12 2l8 4v6c0 5-3.500 8-8 10-4.500-2-8-5-8-10V6zM8 11l4 2 4-2M12 13v5",
    P: "M2 13h13l1-2h6v3h-5l-1 2h-5l-1 4H7l1-4H4l-2 2z",
    S: "M3 7h18v5h-9l-1 2H9l-1 6H4l1-8H3z",
    M: "M4 20L15 7l6-4-3 7L6 21zM5 15l5 5",
    link: "M10 14a4 4 0 005.6 0l2.8-2.8a4 4 0 00-5.6-5.6L11.2 7.2M14 10a4 4 0 00-5.6 0l-2.8 2.8a4 4 0 005.6 5.6l1.6-1.6"
  };

  // Wraps one path from PATH into a decorative <svg> icon (aria-hidden so screen readers skip it).
  const icon = name => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATH[name]}"/></svg>`;

  // Larger weapon silhouettes (48x38 grid) shown on the Result card when no game picture is available.
  const ART = {
    P: "M2 17h24l3-4h17v4H33l-3 4H21l-2 8h-7l2-8H8l-4 5H2zM24 13v-3h8v3",
    S: "M5 9h38v10H26l-2 4h-6l-3 11H7l3-15H5zM37 9V6",
    M: "M5 32L29 9l14-6-6 14L13 36zM9 25l9 9M29 9l8 8"
  };

  // Human-readable names for the four slot letters, the four point goals, and the three run outcomes.
  const SLOT = { F: "Warframe", P: "Primary", S: "Secondary", M: "Melee" };
  const REWARD = {
    37: "everything",
    34: "Legendary reward",
    31: "second Rare reward",
    28: "first Elite reward"
  };
  const OUTCOME = { g: "Went well", h: "Rough", f: "Failed" };

  // Formats a score with a leading + or true minus sign (e.g. "+1.5", "−2.5", "0.0").
  const signed = value => (value >= 0.05 ? "+" : value <= -0.05 ? "−" : "") + Math.abs(value).toFixed(1);

  // Formats "2026-12-30" as "30 Dec 2026" (using noon so timezone offsets never shift the day).
  const date = iso => new Date(iso + "T12:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });

  // Shorter date ("30 Dec" with a non-breaking space) used for compact forum-run source links.
  const shortDate = iso => new Date(iso + "T12:00")
    .toLocaleDateString("en-GB", { day: "numeric", month: "short" })
    .replace(" ", "\u00a0");

  // Turns a skipped requirement ({ m: "Dropped Guard" } or { s: "M" }) into a plain label ("Rolled melee").
  const requirement = req => req.m || "Rolled " + (req.s === "F" ? "Warframe" : SLOT[req.s].toLowerCase());

  // Builds a Google search link for Overframe builds of one item (we never scrape Overframe directly).
  const overframe = name => "https://www.google.com/search?q="
    + encodeURIComponent(`site:overframe.gg ${name} build`);

  // Allowed external websites for source links in runs and tips, paired with the label shown to the user.
  // An exact post link (u) beats the thread page number (p). Only these sites are accepted (see update.py).
  const SITES = [
    [/^https:\/\/forums\.warframe\.com\/\S+$/, "Forum post"],
    [/^https:\/\/(www\.|old\.)?reddit\.com\/r\/\w+\/comments\/\w+\/[^/\s]*\/\w+\S*$/, "Reddit comment"],
    [/^https:\/\/(www\.|old\.)?reddit\.com\/\S+$/, "Reddit post"],
    [/^https:\/\/wiki\.warframe\.com\/\S+$/, "Wiki"],
    [/^https:\/\/overframe\.gg\/build\/\d+\/\S*$/, "Overframe guide"],
    [/^https:\/\/overframe\.gg\/tier-list\/\S*$/, "Overframe ranking"],
    [/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}(&t=\d+s)?$/, "Video"]
  ];

  // Returns the site label ("Forum post", "Wiki", ...) if a URL matches SITES, or undefined otherwise.
  const siteOf = url => (SITES.find(entry => entry[0].test(url)) || [])[1];

  // Checks that a user-entered build link is a valid https:// URL, returning the normalized URL or null.
  const parseHttps = raw => {
    try {
      const parsed = new URL(String(raw || "").trim());
      return parsed.protocol === "https:" && parsed.hostname ? parsed.href : null;
    } catch (e) {
      return null;
    }
  };

  // Picks a readable label for a user-saved build link: uses the optional title if given, otherwise builds
  // a short label from the website host and the last part of the address (e.g. "overframe.gg: brysko").
  function linkLabel(entry) {
    if (entry.t && entry.t.trim()) return entry.t.trim();
    try {
      const parsed = new URL(entry.u);
      const host = parsed.hostname.replace(/^www\./, "");
      const seg = parsed.pathname.split("/").filter(Boolean).pop();
      if (!seg) return host;
      let name = seg;
      try { name = decodeURIComponent(seg); } catch (e) { /* keep raw segment */ }
      name = name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[-_]+/g, " ").trim().slice(0, 60);
      return name ? `${host}: ${name}` : host;
    } catch (e) {
      return "Build";
    }
  }

  // Returns all valid https:// build links saved by the user for one item key (like "FSaryn").
  const itemLinks = (st, key) => ((st.links || {})[key] || []).filter(entry => entry && parseHttps(entry.u));

  // Builds a safe HTML <a> link.
  const link = (url, label) => `<a href="${esc(url)}">${esc(label)}</a>`;

  // Builds a Warframe Wiki URL, replacing spaces with underscores and optionally jumping to a section (#part).
  const wikiPage = (page, part) => "https://wiki.warframe.com/w/"
    + encodeURIComponent(page.replace(/ /g, "_"))
    + (part ? "#" + part : "");

  // Links to a section of the Deep or Temporal Archimedea wiki page (for example Personal_Modifiers).
  const wikiMode = (mode, part) => link(
    wikiPage(mode === "ETA" ? "Temporal Archimedea" : "Deep Archimedea", part),
    "Wiki"
  );

  // Links to an item's Warframe Wiki page (using its custom "wiki" field if it differs from its family name).
  const wikiItem = (h, slot, name) => link(
    wikiPage((h.engine.info.get(slot + name) || {}).wiki || name),
    "Wiki"
  );

  // Builds the source link for a run or mission tip: prefers an exact allowed URL (u), else the thread page (p).
  const source = (item, h, label) => (
    item.u && siteOf(item.u)
      ? link(item.u, siteOf(item.u))
      : +item.p
        ? link(`${h.source}page/${+item.p}/`, label || `Thread,\u00a0page\u00a0${+item.p}`)
        : ""
  );

  // Draws an item's picture from the WFCD image server, layered on top of a fallback SVG icon.
  // If the image fails to load offline, app.js removes the <img> so the fallback drawing shows automatically.
  const art = (h, slot, name, fallback) => {
    const info = name && h.engine.info.get(slot + name);
    const img = info && info.img
      ? `<img src="https://cdn.warframestat.us/img/${encodeURIComponent(info.img)}" alt="" width="48" height="48" decoding="async">`
      : "";
    return `<span class="art">${fallback}${img}</span>`;
  };

  // Builds a pressable toggle button wired to app.js via data-act and data-arg.
  const toggle = (act, arg, on, label, cls = "") => (
    `<button type="button" data-act="${act}" data-arg="${esc(arg)}" aria-pressed="${Boolean(on)}"`
    + `${cls ? ` class="${cls}"` : ""}>${label}</button>`
  );

  // Renders a list of score reasons from engine.score(), each showing its signed number and explanation.
  const reasons = list => list.map(item => (
    `<div class="reason"><span class="num ${item.v > 0 ? "plus" : "minus"}">${signed(item.v)}</span>`
    + `<span>${item.q ? esc(item.q) + ": " : ""}${esc(item.t)}</span></div>`
  )).join("");

  // Extracts the chosen item names (Warframe + weapons) from a recommendation for the bottom bar and live text.
  const names = e => [e.frame && e.frame.n, ...[..."PSM"].map(s => e.weapons[s] && e.weapons[s].n)]
    .filter(Boolean);

  // Looks up one glossary term or newcomer note from data/help.js by its short key (like "goal" or "backup").
  const term = (h, key) => ((h && h.help && h.help.terms) || []).find(t => t.k === key);
  const note = (h, key) => (((h && h.help && h.help.notes) || []).find(x => x.k === key) || {}).t || "";

  // Renders the Wiki links at the end of a newcomer help paragraph, labeling them "ETA Wiki" / "EDA Wiki"
  // when a term links to both modes.
  const helpLinks = urls => {
    const valid = (urls || []).filter(siteOf);
    if (!valid.length) return "";
    return " " + valid.map(url => link(
      url,
      valid.length > 1
        ? (/Temporal/.test(url) ? "ETA Wiki" : /Deep/.test(url) ? "EDA Wiki" : "Wiki")
        : "Wiki"
    )).join(", ");
  };

  // Renders a small circular "?" button next to a heading that opens/closes one or more inline help terms.
  const termBtn = (h, ...keys) => {
    const list = keys.map(k => term(h, k)).filter(Boolean);
    if (!list.length) return "";
    const arg = list.map(t => t.k).join(",");
    return `<button type="button" class="info-btn" data-act="toggleTerm" data-arg="${esc(arg)}" `
      + `aria-expanded="${h.isOpen("term:" + arg)}" `
      + `aria-label="Explain ${esc(list.map(t => t.n).join(" and "))}"><i>?</i></button>`;
  };

  // Renders the inline explanation box below a heading when its "?" button has been toggled open.
  const termBox = (h, ...keys) => {
    const list = keys.map(k => term(h, k)).filter(Boolean);
    if (!list.length || !h.isOpen("term:" + list.map(t => t.k).join(","))) return "";
    return `<div class="help-box" role="note">`
      + list.map(t => `<p><strong>${esc(t.n)}:</strong> ${esc(t.t)}${helpLinks(t.u)}</p>`).join("")
      + `</div>`;
  };

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 2: Header (app logo, EDA/ETA mode switch, "?" guide toggle and dark/light theme switch).
  // ---------------------------------------------------------------------------------------------------------

  // Segmented switch to pick between EDA (Deep Archimedea) and ETA (Temporal Archimedea).
  const ModeSwitcher = st => (
    `<div class="switch mode" role="group" aria-label="Mode">`
    + ["EDA", "ETA"].map(mode => toggle("setMode", mode, st.mode === mode, mode)).join("")
    + `</div>`
  );

  // "?" button in the top bar that opens or closes the newcomer "Getting started" guide.
  const HelpButton = st => (
    `<button type="button" class="help-toggle" data-act="toggleGuide" `
    + `aria-pressed="${!st.guideClosed}" aria-label="Guide and help">?</button>`
  );

  // Sun/moon switch for light and dark theme (on narrow phones, styles.css hides the active one to save space).
  const ThemeSwitcher = st => (
    `<div class="switch icons" role="group" aria-label="Theme">`
    + [["light", "sun"], ["dark", "moon"]]
      .map(([theme, ico]) => toggle("setTheme", theme, st.theme === theme, icon(ico) + `<span class="sr">${theme} theme</span>`))
      .join("")
    + `</div>`
  );

  // Complete top bar with geometric logo, title, mode switch, guide button and theme switch.
  const Header = st => (
    `<svg class="ico logo" viewBox="0 0 24 24" aria-hidden="true">`
    + `<path d="M12 2l9 5v10l-9 5-9-5V7zM8 17l4-10 4 10M9.500 13.500h5"/></svg>`
    + `<h1>Archimedea Advisor</h1>${ModeSwitcher(st)}`
    + `<div class="header-actions">${HelpButton(st)}${ThemeSwitcher(st)}</div>`
  );

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 3: Newcomer guide ("Getting started", unlock checklist, and full glossary of game terms).
  // Shown automatically on a first visit and reopenable anytime from the "?" button in the header.
  // ---------------------------------------------------------------------------------------------------------
  function GuidePanel(st, h) {
    if (st.guideClosed || !h.help) return "";
    const steps = (h.help.guide || []).map((step, index) => (
      `<li><span class="step-num num">${index + 1}</span>`
      + `<div><strong>${esc(step.h)}</strong><p>${esc(step.t)}</p></div></li>`
    )).join("");
    const ready = (h.help.ready || []).map(item => (
      `<li><strong>${esc(item.h)}</strong><p>${esc(item.t)}${helpLinks(item.u)}</p></li>`
    )).join("");
    const terms = (h.help.terms || []).map(item => (
      `<li><strong>${esc(item.n)}</strong><p>${esc(item.t)}${helpLinks(item.u)}</p></li>`
    )).join("");
    return `<section class="card guide" aria-label="Getting started">
      <div class="head"><h2>Getting started</h2><button type="button" class="btn" data-act="closeGuide">Close</button></div>
      <ol class="steps">${steps}</ol>
      <details data-open="ready"${h.isOpen("ready") ? " open" : ""}><summary>Before you start (quests, ranks, unlock)</summary><ul class="list help-list">${ready}</ul></details>
      <details data-open="glossary"${h.isOpen("glossary") ? " open" : ""}><summary>Terms explained (${(h.help.terms || []).length})</summary><ul class="list help-list">${terms}</ul></details>
    </section>`;
  }

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 4: Input cards (goal & solo selector, quick-entry suggestions, week notice, equipment,
  // backup items, missions and restrictions).
  // ---------------------------------------------------------------------------------------------------------

  // Points goal picker (37 / 34 / 31 / 28) and Squad/Solo toggle, with inline "?" help for goal and Elite.
  const TargetSelector = (st, h) => (
    `<section class="card goal"><div class="line">`
    + `<span class="title-with-help"><span>Points goal: <b>${REWARD[st.goal]}</b></span>${termBtn(h, "goal", "elite")}</span>`
    + `<div class="switch points" role="group" aria-label="Points goal">`
    + [37, 34, 31, 28].map(goal => toggle("setGoal", goal, st.goal === goal, goal)).join("")
    + `</div>\n    <div class="switch squad" role="group" aria-label="Squad or solo">`
    + toggle("setSolo", 0, !st.solo, icon("squad") + "Squad")
    + toggle("setSolo", 1, st.solo, icon("solo") + "Solo")
    + `</div></div>${termBox(h, "goal", "elite")}</section>`
  );

  // Clickable chips shown below the quick-entry box while typing (e.g. "Saryn Warframe").
  const Suggestions = list => (
    !list.length
      ? ""
      : `<p class="muted">Tap to add</p><div class="chips">`
        + list.map(item => (
          `<button type="button" class="chip" data-act="addTerm" data-arg="${esc(item.k)}" data-name="${esc(item.n)}">`
          + `${esc(item.n)}<span class="muted">${esc(item.label)}</span></button>`
        )).join("")
        + `</div>`
  );

  // Banner reminding whether you are viewing the starter sample week or your own week, with New week / Undo.
  // When no equipment is entered yet on your own week, point straight to adding items instead of build states.
  const WeekNotice = (st, h) => {
    const hasItems = [..."FPSM"].some(slot => h.week[slot].length);
    const text = h.week.sample
      ? "Sample week from the forum thread. Start a new week to enter your own."
      : hasItems
        ? "This is your week. States like “Built” are remembered for next time."
        : "This is your week. Add your offered equipment above, or read a screenshot.";
    return `<section class="card notice"><p>${text}</p>`
      + `<button type="button" class="btn" data-act="${h.canUndo ? "undo" : "newWeek"}">`
      + `${h.canUndo ? "Undo" : "New week"}</button></section>`;
  };

  // Renders one Warframe or weapon row: picture, name, Incarnon/variant subtitle, the three ownership state
  // buttons (Built / No build / Don't own), delete button, saved https:// build links, and "Add build link" form.
  function EquipmentItem(st, h, slot, group, name) {
    const key = slot + name;
    const info = h.engine.info.get(key) || { v: [], i: 0 };
    const ownedState = st.owned[key];
    const variants = info.v.filter(v => v !== name);
    const extra = slot === "F" ? "" : [info.i ? "Incarnon" : "", variants.join(", ")].filter(Boolean).join(" · ");
    const stateBtn = (code, ico, label) => (
      `<button type="button" class="${code}" data-act="setState" data-arg="${esc(key)}" data-state="${code}" `
      + `aria-pressed="${ownedState === code}" aria-label="${esc(name)}: ${label}" title="${label}">`
      + `<i>${icon(ico)}</i></button>`
    );
    const links = itemLinks(st, key);
    const openKey = "link:" + group + name;
    const formOpen = h.isOpen(openKey);
    const hasLinks = links.length > 0;
    // Saved links stay visible right beneath the item so every saved build is one tap away.
    const savedList = !hasLinks
      ? ""
      : `<ul class="build-list">`
        + links.map((entry, idx) => (
          `<li class="build-item"><a href="${esc(entry.u)}">${esc(linkLabel(entry))}</a>`
          + `<button type="button" class="del-link" data-act="removeLink" data-arg="${esc(key)}" `
          + `data-index="${idx}" aria-label="Remove link ${esc(linkLabel(entry))}">${icon("missing")}</button></li>`
        )).join("")
        + `</ul>`;
    // The "Add build link" form only renders when the item's link button is tapped, keeping the list short.
    const addForm = !formOpen
      ? ""
      : `<form class="link-form" data-link-key="${esc(key)}" data-open-key="${esc(openKey)}" novalidate>`
        + `<label>Link (https://)<input type="url" name="u" placeholder="https://overframe.gg/..." autocomplete="off"></label>`
        + `<label>Title (optional)<input type="text" name="t" placeholder="e.g. Steel Path EDA" maxlength="120" autocomplete="off"></label>`
        + `<button type="submit" class="btn">Save link</button>`
        + `<p class="link-error" role="status"></p></form>`;
    const linkLabelText = hasLinks
      ? `${links.length} saved build ${links.length === 1 ? "link" : "links"}, add another`
      : "Add build link";
    const linkBtn = `<button type="button" class="link-btn${hasLinks ? " has-links" : ""}" `
      + `data-act="toggleLink" data-arg="${esc(openKey)}" aria-expanded="${formOpen}" `
      + `aria-label="${esc(name)}: ${linkLabelText}" title="Add build link"><i>${icon("link")}</i></button>`;
    const linksBlock = hasLinks || formOpen ? `<div class="item-links">${savedList}${addForm}</div>` : "";
    return `<div class="item${ownedState === "x" ? " missing" : ""}">`
      + `${art(h, slot, name, icon(slot))}`
      + `<div class="item-title"><strong>${esc(name)}</strong>${extra ? `<span class="muted">${esc(extra)}</span>` : ""}</div>`
      + `<div class="states">${stateBtn("g", "built", "Built")}${stateBtn("o", "none", "No build")}`
      + `${stateBtn("x", "missing", "Don't own")}${linkBtn}`
      + `<button type="button" class="del" data-act="removeItem" data-arg="${group}" data-name="${esc(name)}" `
      + `aria-label="Remove ${esc(name)}">${icon("trash")}</button></div>`
      + `${linksBlock}</div>`;
  }

  // Dropdown for choosing the weekly buff (for example "+300% Damage") on one equipment slot.
  const BuffSelect = (h, slot) => {
    const current = (h.week.buffs || {})[slot] || "";
    const opts = `<option value="">Not set</option>`
      + (h.rules.buffs || [])
        .filter(b => b.s.includes(slot))
        .map(b => `<option value="${esc(b.k)}"${b.k === current ? " selected" : ""}>${esc(b.n)}</option>`)
        .join("");
    return `<label class="buff">Weekly buff<select id="buff-${slot}">${opts}</select></label>`;
  };

  // One card for an offered slot (Warframe, Primary, Secondary or Melee), showing its count (e.g. 3/3),
  // weekly buff select, and item rows.
  const EquipmentGroup = (st, h, slot) => {
    const list = h.week[slot];
    return `<section class="card group" id="group-${slot}" tabindex="-1"><h3>${icon(slot)}${SLOT[slot]}<span class="muted">${list.length}/3</span></h3>`
      + `${BuffSelect(h, slot)}`
      + (list.map(name => EquipmentItem(st, h, slot, slot, name)).join("")
        || '<p class="muted" style="margin:0 0 6px">Nothing entered yet.</p>')
      + `</section>`;
  };

  // Persistent list of Backup Warframes used when skipping the rolled Warframe slot pays off.
  const BackupFrames = (st, h) => (
    `<section class="card group" id="backup-frames" tabindex="-1"><h3>${icon("F")}Backup Warframes${termBtn(h, "backup")}</h3>`
    + `${termBox(h, "backup")}`
    + `<p class="muted" style="margin:0 0 6px">Used when giving up the Warframe points pays off. `
    + `A fourth Warframe you add lands here.</p>`
    + st.backup.map(name => EquipmentItem(st, h, "F", "X", name)).join("")
    + `</section>`
  );

  // Persistent list of Backup weapons used when skipping a rolled weapon slot pays off.
  const BackupWeapons = (st, h) => (
    `<section class="card group" id="backup-weapons" tabindex="-1"><h3>${icon("M")}Backup weapons</h3>`
    + `<p class="muted" style="margin:0 0 6px">Used when giving up the points of a weapon slot pays off. `
    + `A fourth weapon you add to a slot lands here.</p>`
    + [..."PSM"].flatMap(s => st.spare[s].map(name => EquipmentItem(st, h, s, "X" + s, name))).join("")
    + `</section>`
  );

  // Complete Equipment section: heading, state legend, newcomer note with jump link, 4 slot cards, backups.
  const Equipment = (st, h) => {
    const missNote = note(h, "missing");
    return `<div><div class="title-with-help"><h2>Equipment</h2>${termBtn(h, "rolled", "buff")}</div>`
      + `${termBox(h, "rolled", "buff")}`
      + `<div class="legend muted"><span class="g">${icon("built")}Built</span>`
      + `<span class="o">${icon("none")}No build</span>`
      + `<span class="x">${icon("missing")}Don't own</span></div>`
      + (missNote
        ? `<p class="muted newcomer-note">${esc(missNote)}</p>`
          + `<p class="jump-row"><button type="button" class="jump-link" data-act="jumpBackup">`
          + `Backup Warframes</button></p>`
        : "")
      + `</div><div class="groups">${[..."FPSM"].map(s => EquipmentGroup(st, h, s)).join("")}</div>`
      + `${BackupFrames(st, h)}${BackupWeapons(st, h)}`;
  };

  // Builds <option> tags for a mission, deviation or risk dropdown.
  const options = (list, selected) => `<option value="">Not set</option>`
    + list.map(name => `<option${name === selected ? " selected" : ""}>${esc(name)}</option>`).join("");

  // Four dropdowns for one mission (Mission type, Deviation, Risk 1, Risk 2).
  const MissionCard = (h, mission, index) => `<div class="mission">
    <label>Mission ${index + 1}<select id="m${index}-n">${options(h.missionNames, mission.n)}</select></label>
    <label>Deviation<select id="m${index}-dev">${options(h.deviationsFor(mission.n), mission.dev)}</select></label>
    ${[0, 1].map(j => `<label>Risk ${j + 1}<select id="m${index}-risk${j}">${options(h.riskNames, mission.risks[j])}</select></label>`).join("")}</div>`;

  // Missions card: "Load this week" button, compact 3-line summary, and a collapsible editor for manual tweaks.
  function MissionPanel(st, h) {
    const hasMissions = h.week.missions.some(m => m.n || m.dev || m.risks.some(Boolean));
    const summary = !hasMissions
      ? ""
      : `<ol class="mission-summary">`
        + h.week.missions.map((m, index) => {
          const extra = [m.dev, ...m.risks].filter(Boolean).join(" · ");
          return `<li><strong>${index + 1}. ${esc(m.n || "Not set")}</strong>`
            + `${extra ? `<span class="muted"> — ${esc(extra)}</span>` : ""}</li>`;
        }).join("")
        + `</ol>`;
    return `<section class="card missions"><div class="head">`
      + `<div class="title-with-help"><h2>Missions</h2>${termBtn(h, "deviation", "risk")}</div>`
      + `<button class="btn primary" data-act="loadWeek"${h.weeklyBusy ? " disabled" : ""}>`
      + `${h.weeklyBusy ? "Loading…" : "Load this week"}</button></div>`
      + `${termBox(h, "deviation", "risk")}`
      + `${h.weeklyNote ? `<p class="muted weekly-note" role="status">${esc(h.weeklyNote)}</p>` : ""}`
      + `${summary}`
      + `<details class="missions-edit" data-open="missions-edit"${h.isOpen("missions-edit") ? " open" : ""}>`
      + `<summary>${hasMissions ? "Edit missions, deviations and risks" : "Enter missions manually"}</summary>`
      + h.week.missions.map((m, index) => MissionCard(h, m, index)).join("")
      + `</details></section>`;
  }

  // One clickable restriction chip (shows an X icon when active).
  const RestrictionChip = (mod, active) => (
    `<button class="chip" data-act="toggleMod" data-arg="${esc(mod.n)}" `
    + `aria-pressed="${active}" title="${esc(mod.t)}">${esc(mod.n)}${active ? icon("missing") : ""}</button>`
  );

  // Restrictions card: active restriction chips with descriptions + Wiki links, and the full 4-group picker.
  const RestrictionPanel = (st, h) => {
    const active = h.week.mods.map(name => h.rules.mods.find(m => m.n === name)).filter(Boolean);
    return `<section class="card mods"><div class="head"><div class="title-with-help"><h2>Restrictions</h2>${termBtn(h, "restriction")}</div><span class="muted num">${active.length}/4 active</span></div>${termBox(h, "restriction")}<div class="chips">${active.map(m => RestrictionChip(m, true)).join("")}</div>
      ${active.map(m => `<p class="muted"><b>${esc(m.n)}:</b> ${esc(m.t)}. ${wikiMode(st.mode, "Personal_Modifiers")}</p>`).join("")}
      <details data-open="mods"${h.isOpen("mods") || active.length < 4 ? " open" : ""}><summary>All restrictions</summary>${[1, 2, 3, 4].map(group => `<div class="chips">${h.rules.mods.filter(m => m.g === group && !active.includes(m)).map(m => RestrictionChip(m, false)).join("")}</div>`).join("")}</details></section>`;
  };

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 5: Result cards (recommended loadout, skip impact chart, "Why ...?" reasons, mission hints,
  // player tips, full option comparison, similar community runs, feedback buttons and mobile bottom bar).
  // ---------------------------------------------------------------------------------------------------------

  // 8-segment progress bar showing how many of the 8 weekly requirements (4 slots + 4 restrictions) are met,
  // alongside the research point total (e.g. "34 of 37").
  const ScoreSegments = (e, h) => (
    `<div class="score"><div class="segments" role="img" `
    + `aria-label="${8 - e.skip.length} of 8 requirements met">`
    + Array.from({ length: 8 }, (_, i) => `<i${i >= 8 - e.skip.length ? ' class="off"' : ""}></i>`).join("")
    + `</div><span class="num">${e.points} of 37</span>${termBtn(h, "points")}</div>`
  );

  // Top "Take this loadout" hero card: winning Warframe, 3 weapon boxes (highlighting the main weapon),
  // close second choices (when the engine returns them in e.near), what to skip, the point bar, and warnings
  // if the goal is out of reach or inputs are still missing.
  function RecommendationCard(st, e, h) {
    const frame = e.frame;
    const skipped = e.skip.map(requirement);
    const usingBackupFrame = frame && e.skip.some(x => x.s === "F");
    // Only show a close second on a rolled slot — never on a backup Warframe or a free/backup weapon choice.
    const nearFrame = frame && !usingBackupFrame && e.near && e.near.F;
    const weaponBox = slot => {
      const w = e.weapons[slot];
      const isMain = w && !e.own && w === e.main;
      const nearWeapon = w && !w.free && !w.spare && e.near && e.near[slot];
      return `<div class="weapon${isMain ? " main" : ""}">`
        + art(h, slot, w && !w.free && w.n, `<svg viewBox="0 0 48 38" aria-hidden="true"><path d="${ART[slot]}"/></svg>`)
        + `<div class="weapon-name"><strong>${w ? esc(w.n) : "Open"}</strong>`
        + `${nearWeapon ? `<span class="near-alt">or ${esc(nearWeapon)}</span>` : ""}</div>`
        + `<span class="muted">${isMain ? "Main weapon" : SLOT[slot]}</span></div>`;
    };
    const backupWeaponNotes = [..."PSM"]
      .filter(s => e.weapons[s] && e.weapons[s].spare)
      .map(s => `<p class="muted">Backup ${SLOT[s].toLowerCase()} weapon instead of your rolled selection</p>`)
      .join("");
    return `<section class="card hero"><h2 class="ribbon">Take this loadout</h2>${frame ? art(h, "F", frame.n, "") : ""}<p class="frame">${frame ? esc(frame.n) : "No Warframe yet"}</p>
      ${nearFrame ? `<p class="muted near-frame">Nearly as good: <strong>${esc(nearFrame)}</strong>. Take the one you have built better or like more.</p>` : ""}
      ${usingBackupFrame ? '<p class="muted">Backup Warframe instead of your rolled selection</p>' : ""}${backupWeaponNotes}${e.own ? `<p class="muted">Main damage from ${esc(frame.n)}'s abilities</p>` : ""}
      <div class="loadout">${[..."PSM"].map(weaponBox).join("")}</div>
      <div class="skip${skipped.length ? "" : " none"}">${icon(skipped.length ? "skip" : "built")}<span>${skipped.length ? "Skip: " + esc(skipped.join(", ")) : "Skip nothing"}</span>${termBtn(h, "skip")}</div>
      ${ScoreSegments(e, h)}${termBox(h, "skip")}${termBox(h, "points")}
      ${e.missed ? `<p>${st.goal} points are out of reach with what you own. This is the best you can get.</p>` : ""}
      ${h.todo.length ? `<p class="muted">Preliminary, still missing: ${esc(h.todo.join(", "))}.</p>` : ""}</section>`;
  }

  // Two-line Warframe play tip (Survive + Damage), shared by "How to play" and "Compare all options".
  const frameTipLines = (tip, cls) => (
    `<dl class="${cls}">`
    + `<div class="tip-row"><dt>Survive</dt><dd>${esc(tip.s)}</dd></div>`
    + `<div class="tip-row"><dt>Damage</dt><dd>${esc(tip.d)}</dd></div>`
    + `</dl>`
  );

  // "How to play ..." card directly below the hero card so newcomers immediately see how to survive
  // and deal damage with the recommended Warframe (also shown when a backup Warframe is picked).
  // Open by default; tapping the heading folds it and remembers the choice on this device.
  function FrameTipCard(e, h) {
    const name = e.frame && e.frame.n;
    const tip = name && h.rules.frameTips && h.rules.frameTips[name];
    if (!tip || !tip.s || !tip.d) return "";
    const folded = Boolean(h.isFolded && h.isFolded("frame"));
    const wiki = tip.u && siteOf(tip.u)
      ? `<p class="muted sources">${link(tip.u, "Wiki")}</p>`
      : "";
    return `<section class="card frame-tip">`
      + `<h2 class="fold-heading"><button type="button" class="fold-toggle" data-act="toggleFold" data-arg="frame" `
      + `aria-expanded="${!folded}" aria-controls="frame-tip-body"><span>How to play ${esc(name)}</span></button></h2>`
      + `<div id="frame-tip-body" class="fold-body"${folded ? " hidden" : ""}>`
      + frameTipLines(tip, "frame-tip-list")
      + wiki + `</div></section>`;
  }

  // Incarnon form tip card directly below the Warframe tip when one or more recommended weapons have an
  // Incarnon form (putting the main weapon first). Hidden when none of the recommended weapons is an Incarnon.
  // Open by default; tapping the heading folds it and remembers the choice on this device.
  function WeaponTipsCard(e, h) {
    const map = h.rules.weaponTips || {};
    const list = [..."PSM"]
      .map(s => e.weapons[s])
      .filter((w, idx, arr) => w && !w.free && map[w.n] && map[w.n].t && arr.indexOf(w) === idx);
    if (!list.length) return "";
    if (e.main && list.includes(e.main)) list.sort((a, b) => (b === e.main) - (a === e.main));
    const folded = Boolean(h.isFolded && h.isFolded("weapon"));
    const heading = list.length === 1 ? `Incarnon form: ${esc(list[0].n)}` : "Incarnon forms";
    const body = list.length === 1
      ? `<p class="weapon-tip-text">${esc(map[list[0].n].t)}</p>`
        + (map[list[0].n].u && siteOf(map[list[0].n].u) ? `<p class="muted sources">${link(map[list[0].n].u, "Wiki")}</p>` : "")
      : `<dl class="frame-tip-list">${list.map(w => {
          const tip = map[w.n];
          const wiki = tip.u && siteOf(tip.u) ? ` <span class="muted sources">${link(tip.u, "Wiki")}</span>` : "";
          return `<div class="tip-row weapon-tip-row"><dt>${esc(w.n)}</dt><dd>${esc(tip.t)}${wiki}</dd></div>`;
        }).join("")}</dl>`;
    return `<section class="card frame-tip weapon-tip">`
      + `<div class="fold-head"><h2 class="fold-heading">`
      + `<button type="button" class="fold-toggle" data-act="toggleFold" data-arg="weapon" `
      + `aria-expanded="${!folded}" aria-controls="weapon-tip-body"><span>${heading}</span></button>`
      + `</h2>${termBtn(h, "incarnon")}</div>`
      + `${termBox(h, "incarnon")}`
      + `<div id="weapon-tip-body" class="fold-body"${folded ? " hidden" : ""}>${body}</div></section>`;
  }

  // Horizontal bar chart showing the top 5 single skips and how much each one improves the loadout relative
  // to the best single skip. Hidden when the goal is 37 (no skips allowed).
  function ImpactChart(st, e) {
    if (!e.gains.length || st.goal === 37) return "";
    const top = e.gains.slice(0, 5);
    const maxGain = Math.max(0.01, top[0].gain);
    return `<section class="card"><h2>What skipping gains you</h2><div class="bars">`
      + top.map(item => {
        const pct = Math.max(0, Math.round(item.gain / maxGain * 100));
        const active = e.skip.some(y => y.m === item.m && y.s === item.s);
        return `<div class="bar${active ? " on" : ""}">`
          + `<span>${esc(requirement(item))}${item.backup ? ` (${esc(item.backup)} instead)` : ""}</span>`
          + `<i><b style="width:${pct}%"></b></i><span class="num">${pct}%</span></div>`;
      }).join("")
      + `</div><p class="muted">Relative to the best single skip.</p></section>`;
  }

  // Builds the "Sources: ..." line for one item: Wiki link, your saved build links, up to 6 exact forum/Reddit
  // post links, and thread page numbers for older runs without exact post URLs.
  function Sources(st, h, slot, name) {
    const runs = h.engine.evidence(slot, name).filter(c => !c.own);
    const posts = [...new Map(runs.filter(c => c.u && siteOf(c.u)).map(c => [c.u, c])).values()].slice(-6);
    const pages = [...new Set(runs.filter(c => !(c.u && siteOf(c.u)) && +c.p).map(c => +c.p))]
      .sort((a, b) => a - b);
    const own = itemLinks(st, slot + name).map(entry => link(entry.u, linkLabel(entry)));
    const parts = [
      wikiItem(h, slot, name),
      ...own,
      ...(posts.length
        ? ["runs from " + posts.map(c => link(
          c.u,
          shortDate(c.d) + (siteOf(c.u) === "Forum post" ? "" : ` (${siteOf(c.u)})`)
        )).join(", ")]
        : []),
      ...(pages.length
        ? ["thread page " + pages.map(p => source({ p }, h, String(p))).join(" ")]
        : [])
    ];
    return `<p class="muted sources">Sources: ${parts.join(", ")}</p>`;
  }

  // "Why ...?" card listing the exact score reasons and sources for the chosen Warframe and weapons.
  // If the Warframe supplies the main damage (e.own), the Warframe's explanation is put first.
  // Only the top item starts open so the Result page stays short on phones; the other items fold cleanly below.
  function ReasoningPanel(st, e, h) {
    const parts = [e.main, e.frame, ...Object.values(e.weapons)].filter(
      (x, idx, arr) => x && !x.free && (x.r.length || itemLinks(st, x.s + x.n).length) && arr.indexOf(x) === idx
    );
    if (e.own) parts.sort((a, b) => (b === e.frame) - (a === e.frame));
    if (!parts.length) return "";
    const block = (item, heading) => (
      `<${heading}>Why ${esc(item.n)}?</${heading}>`
      + (item.r.length
        ? `<div style="margin-top:6px">${reasons(item.r)}</div>`
        : '<p class="muted">No runs in the thread and no conflicts.</p>')
      + Sources(st, h, item.s, item.n)
    );
    const [first, ...rest] = parts;
    const more = !rest.length
      ? ""
      : `<details class="why-more" data-open="why-more"${h.isOpen("why-more") ? " open" : ""}>`
        + `<summary>Why the other ${rest.length} ${rest.length === 1 ? "item" : "items"}?</summary>`
        + rest.map(item => block(item, "h3")).join("")
        + `</details>`;
    return `<section class="card">${block(first, "h2")}${more}</section>`;
  }

  // "Missions and tips" card: each mission starts folded with its name, twist and risks in the summary line so
  // the Result page stays short on phones. Opening a mission shows the twist/risk explanations and matching tips.
  function MissionHints(st, e, h) {
    const rows = h.week.missions.filter(m => m.n).map((m, i) => {
      const conditions = [m.dev, ...m.risks]
        .filter(Boolean)
        .map(name => [...h.rules.deviations, ...h.rules.risks].find(x => x.n === name))
        .filter(Boolean);
      const tips = h.rules.missions.filter(
        x => x.m === st.mode && x.n === m.n && x.tip && h.engine.tips.fits(x, [...e.mods, m.dev, ...m.risks])
      );
      const subtitle = conditions.map(x => x.n).join(" · ");
      const key = "mission-" + i;
      return `<li><details class="mission-row" data-open="${key}"${h.isOpen(key) ? " open" : ""}>`
        + `<summary><span><strong>${i + 1}. ${esc(m.n)}</strong>`
        + `${subtitle ? `<span class="muted">${esc(subtitle)}</span>` : ""}</span></summary>`
        + conditions.map(x => (
          `<p><b>${esc(x.n)}:</b> ${esc(x.t)}. `
          + `${wikiMode(st.mode, h.rules.risks.includes(x) ? "Risk_Variable" : "Deviation")}`
          + `${x.tip ? "<br>" + esc(x.tip) + (x.u ? " " + source(x, h) : "") : ""}</p>`
        )).join("")
        + tips.map(x => `<p>${esc(x.tip)} ${source(x, h)}</p>`).join("")
        + `</details></li>`;
    });
    return rows.length ? `<section class="card"><h2>Missions and tips</h2><ul class="list">${rows.join("")}</ul></section>` : "";
  }

  // "Tips, mods and arcanes" card: for each restriction you keep it shows the tips, and below them a folded list of
  // mods, arcanes and companions that help. General tips that apply every week come last inside a folded list
  // ("Good to know every week (N)") so this week's restriction tips stay first and the card stays short on phones.
  // engine.tips hides what does not work with your restrictions or your Warframe. An entry in the folded list
  // starts with its name in bold, for example "Molt Reconstruct: Heals you by ...".
  function PlayerTips(st, e, h) {
    const tipSources = tip => tip.u.filter(siteOf).map(url => link(url, siteOf(url))).join(", ");
    const line = t => `<p>${t.a ? `<b>${esc(t.a)}:</b> ` : ""}${esc(t.t)} <span class="muted sources">${tipSources(t)}</span></p>`;
    const frame = e.frame && e.frame.n;
    // The same mod or arcane can help against two restrictions of the week. It is only shown once, at the first one.
    const shown = new Set();
    const pick = name => h.engine.tips.of(name, e.mods, frame).filter(t => !t.a || (!shown.has(t.a) && shown.add(t.a)));
    const groupRow = name => {
      const list = pick(name);
      const items = list.filter(t => t.a);
      const key = "tips-" + name;
      return list.length
        ? `<li><strong>${esc(name)}</strong>`
          + list.filter(t => !items.includes(t)).map(line).join("")
          + (items.length
            ? `<details data-open="${esc(key)}"${h.isOpen(key) ? " open" : ""}>`
              + `<summary>Mods and arcanes that help (${items.length})</summary>${items.map(line).join("")}</details>`
            : "")
          + `</li>`
        : "";
    };
    const always = pick("");
    const alwaysRow = always.length
      ? `<li><details class="tips-always" data-open="tips-always"${h.isOpen("tips-always") ? " open" : ""}>`
        + `<summary>Good to know every week (${always.length})</summary>${always.map(line).join("")}</details></li>`
      : "";
    const rows = e.mods.map(groupRow).join("") + alwaysRow;
    return rows ? `<section class="card"><h2>Tips, mods and arcanes</h2><ul class="list tips">${rows}</ul></section>` : "";
  }

  // Collapsible "Compare all options" card: lists every offered item per slot with its score, expandable
  // score breakdown, sources and an Overframe build search link.
  function OptionComparison(st, e, h) {
    const itemRow = (slot, item) => {
      const tip = slot === "F" && h.rules.frameTips && h.rules.frameTips[item.n];
      const wtip = slot !== "F" && h.rules.weaponTips && h.rules.weaponTips[item.n];
      return `<details data-open="${esc(slot + item.n)}"${h.isOpen(slot + item.n) ? " open" : ""}>`
        + `<summary><span>${esc(item.n)}</span>`
        + `<span class="num ${item.missing ? "muted" : item.v < 0 ? "minus" : "plus"}">`
        + `${item.missing ? "not owned" : signed(item.v)}</span></summary>`
        + (tip && tip.s && tip.d ? frameTipLines(tip, "compare-tip") : "")
        + (wtip && wtip.t
          ? `<dl class="compare-tip"><div class="tip-row"><dt>Incarnon</dt><dd>${esc(wtip.t)}</dd></div></dl>`
          : "")
        + (reasons(item.r) || '<p class="muted">No runs in the thread and no conflicts.</p>')
        + Sources(st, h, slot, item.n)
        + `<p class="build-link"><a href="${esc(overframe(item.n))}">Find builds on Overframe</a></p></details>`;
    };
    const totalCount = Object.values(e.ranking).flat().length;
    return `<section class="card compare"><details class="outer" data-open="compare"${h.isOpen("compare") ? " open" : ""}>`
      + `<summary><h2>Compare all options (${totalCount})</h2></summary>`
      + [..."FPSM"]
        .filter(s => e.ranking[s])
        .map(s => `<h3>${SLOT[s]}</h3>` + e.ranking[s].map(x => itemRow(s, x)).join(""))
        .join("")
      + `</details></section>`;
  }

  // Collapsible "Similar runs by other players" card: shows up to 5 past runs from engine.similar() with outcome
  // badges, notes, shared restrictions and links to the original forum/Reddit posts.
  function CommunityRuns(st, e, h) {
    const list = h.engine.similar(e, st.mode);
    const srcNote = note(h, "source");
    const runRow = ({ c, r }) => (
      `<li><span class="badge ${esc(c.e)}">${OUTCOME[c.e]}</span>`
      + `<strong>${esc([c.f, c.P, c.S, c.M].filter(Boolean).join(", "))}</strong>`
      + `${c.note ? `<p>${esc(c.note)}.</p>` : ""}`
      + `<p class="muted">${esc(c.m)}, ${esc(date(c.d))}${c.pt ? `, ${+c.pt} points` : ""}`
      + `${c.solo ? ", solo" : ""}${r.length ? `. Same restrictions: ${esc(r.join(", "))}` : ""}. `
      + `${c.own ? "Your own run" : c.a ? "Sent in by a player of this app" : source(c, h)}</p></li>`
    );
    return `<section class="card"><details class="outer" data-open="similar"${h.isOpen("similar") ? " open" : ""}>`
      + `<summary><h2>Similar runs by other players${list.length ? ` (${list.length})` : ""}</h2></summary>`
      + `${srcNote ? `<p class="muted source-note">${esc(srcNote)}</p>` : ""}`
      + (list.length
        ? `<ul class="list">${list.map(runRow).join("")}</ul>`
        : '<p class="muted">Nobody in the thread used these items.</p>')
      + `</details></section>`;
  }

  // One dropdown "what did you take" for a slot: this week's offer, your backups, and everything else. For a weapon
  // that is one entry "Something else", because the full list would be too long.
  function TakenSelect(st, h, slot) {
    const now = h.taken[slot];
    const offered = h.week[slot];
    const saved = (slot === "F" ? st.backup : (st.spare || {})[slot]) || [];
    const backups = saved.filter(name => !offered.includes(name));
    const option = name => `<option value="${esc(name)}"${name === now ? " selected" : ""}>${esc(name)}</option>`;
    const group = (label, list) => (
      list.length ? `<optgroup label="${label}">${list.map(option).join("")}</optgroup>` : ""
    );
    // A backup weapon you have removed from the list since then must still be shown.
    if (slot !== "F" && now && ![...offered, ...backups].includes(now)) backups.push(now);
    const others = slot === "F"
      ? h.frameNames.filter(name => ![...offered, ...backups].includes(name))
      : [];
    return `<label>${SLOT[slot]}<select id="took-${slot}">`
      + group("Offered this week", offered)
      + group("Your backups", backups)
      + (slot === "F"
        ? group("Other Warframes", others)
        : `<option value=""${now ? "" : " selected"}>Something else</option>`)
      + `</select></label>`;
  }

  // "How did it go?" card: first what you really took (the recommendation is filled in), then three buttons
  // ("Went well", "Rough", "Failed") that save it as your own run (counts twice).
  function FeedbackButtons(st, h) {
    const w = h.week;
    const buttons = `<div class="feedback">`
      + ["g", "h", "f"]
        .map(code => toggle("setFeedback", code, w.feedback === code, `<span>${OUTCOME[code]}</span>`, "btn " + code))
        .join("")
      + `</div>`;
    if (w.sample) {
      return `<section class="card"><h2>How did it go?</h2>${buttons}`
        + `<p class="muted">This is the sample week, so nothing is saved.</p></section>`;
    }
    const mods = w.mods.map(name => {
      const on = h.taken.mods.includes(name);
      return toggle("toggleTaken", name, on, esc(name) + (on ? icon("built") : ""), "chip");
    });
    return `<section class="card"><h2>How did it go?</h2>`
      + `<p class="muted">What did you really take? The recommendation is filled in, change what was different.</p>`
      + `<div class="taken">${[..."FPSM"].filter(slot => w[slot].length).map(slot => TakenSelect(st, h, slot)).join("")}</div>`
      + (mods.length
        ? `<p class="muted">Restrictions you played with</p><div class="chips">${mods.join("")}</div>`
        : "")
      + `<p class="num taken-points">Up to ${h.taken.points} of 37 points</p>`
      + buttons
      + `<p class="muted" role="status">`
      + (w.feedback
        ? "Saved as your own run on this device. You can still change it here."
        : "Tap one to save it as your own run on this device. Own runs count twice.")
      + `</p>${SharePanel(h)}</section>`;
  }

  // Below the outcome buttons, once a run is saved: send it without a name, send a change, or withdraw it.
  // The folded list shows exactly the data that leaves the device.
  function SharePanel(h) {
    const s = h.share;
    if (!s) return "";
    const d = s.data;
    const both = (used, offered) => esc(used || "something else")
      + (offered ? ` <span class="muted">(offered: ${esc(offered.join(", "))})</span>` : "");
    const rows = [
      ["Mode", esc(d.m) + (d.solo ? ", solo" : ", squad")],
      ["Warframe", both(d.f, d.of)],
      ...["P", "S", "M"].filter(slot => d["o" + slot]).map(slot => [SLOT[slot], both(d[slot], d["o" + slot])]),
      ...(d.r ? [["Restrictions", esc(d.r.join(", "))]] : []),
      ...(d.skip ? [["Switched off", esc(d.skip)]] : []),
      ["How it went", OUTCOME[d.e]]
    ];
    const button = (act, label, cls) => {
      const off = s.busy || !s.online || (act === "sendRun" && !s.complete);
      return `<button type="button" class="btn ${cls}" data-act="${act}"${off ? " disabled" : ""}>${label}</button>`;
    };
    const buttons = !s.sent
      ? button("sendRun", s.busy ? "Sending ..." : "Send anonymously", "primary wide")
      : `<div class="row">${s.changed ? button("sendRun", s.busy ? "Sending ..." : "Send the change", "primary") : ""}`
        + button("withdrawRun", "Withdraw", "") + `</div>`;
    const message = s.note
      || (!s.online ? "Sending only works on the website of the app."
        : !s.complete ? "To send this run, enter the Warframes you were offered this week."
        : s.sent && s.changed ? "You changed something after sending."
          : s.sent ? "Sent. Thank you, this helps other players!" : "");
    return `<div class="share"><h3>${s.sent ? "Shared with the app" : "Help other players?"}</h3>`
      + (s.sent
        ? ""
        : `<p>Send this run, so that the advice gets better for everyone. No name, no account, no free text.</p>`)
      + buttons
      + `<p role="status" class="share-note">${esc(message)}</p>`
      + `<details data-open="share"${h.isOpen("share") ? " open" : ""}><summary>What is sent?</summary>`
      + `<dl>${rows.map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`).join("")}</dl>`
      + `<p class="muted">The day is added on arrival. Your IP address reaches the server (Cloudflare), as on every `
      + `website, but it is not saved with the run. Runs are checked and then become part of the public data of this `
      + `app. Until then you can withdraw yours.</p></details></div>`;
  }

  // Full right-hand Result panel: shows an empty-state prompt when no loadout is possible, otherwise stacks
  // all eight result cards in order.
  // "Contact" card: who to write to with questions, ideas or mistakes. Discord has no link for a user name, so the
  // button copies the name instead (see copyName in app.js).
  const CONTACT = "reliance";
  function Contact() {
    return `<section class="card contact"><h2>Questions or feedback?</h2>`
      + `<p>Something wrong, missing or unclear? Tell me on Discord, my name there is <strong>${CONTACT}</strong>.</p>`
      + `<div class="row"><button type="button" class="btn" data-act="copyName" data-arg="${CONTACT}">Copy Discord name</button></div></section>`;
  }

  function ResultPanel(st, e, h) {
    if (e.empty) {
      const msg = e.forced && e.forced.includes("F")
        ? "You own none of the rolled Warframes. Add a backup Warframe."
        : "Enter your weekly selection and the result shows up here right away.";
      return `<section class="card hero"><h2 class="ribbon">No loadout yet</h2>`
        + `<p style="margin-top:16px">${msg}</p></section>` + Contact();
    }
    const tab = h.resultTab === "why" ? "why" : "play";
    const narrow = Boolean(h.narrow);
    const panelAttrs = (id, labelId) => (
      narrow ? ` id="${id}" role="tabpanel" aria-labelledby="${labelId}"` : ` id="${id}"`
    );
    const tabs = `<div class="switch result-tabs" role="tablist" aria-label="Result sections">`
      + `<button type="button" id="tab-play" role="tab" data-act="setResultTab" data-arg="play" `
      + `aria-selected="${tab === "play"}" aria-controls="result-play" tabindex="${tab === "play" ? "0" : "-1"}">Play</button>`
      + `<button type="button" id="tab-why" role="tab" data-act="setResultTab" data-arg="why" `
      + `aria-selected="${tab === "why"}" aria-controls="result-why" tabindex="${tab === "why" ? "0" : "-1"}">Why &amp; Compare</button>`
      + `</div>`;
    const playCards = RecommendationCard(st, e, h)
      + FrameTipCard(e, h)
      + WeaponTipsCard(e, h)
      + MissionHints(st, e, h)
      + PlayerTips(st, e, h)
      + FeedbackButtons(st, h);
    const whyCards = ReasoningPanel(st, e, h)
      + ImpactChart(st, e)
      + OptionComparison(st, e, h)
      + CommunityRuns(st, e, h);
    return tabs
      + `<div class="result-group"${panelAttrs("result-play", "tab-play")}>${playCards}</div>`
      + `<div class="result-group"${panelAttrs("result-why", "tab-why")}>${whyCards}</div>`
      + Contact();
  }

  // Sticky bottom bar shown on phones/tablets: previews the current loadout and toggles #input <-> #result.
  function MobileBottomBar(e, view) {
    const body = `<span class="names">${esc(e.empty ? "No loadout yet" : names(e).join(" · "))}</span>`
      + `<span class="num">${e.empty ? "" : e.points + "/37"}</span>`;
    return view === "result"
      ? `<a href="#input">${icon("back")}<span class="bar-action">Input</span>${body}</a>`
      : `<a href="#result">${body}<span class="bar-action">Result</span>${icon("next")}</a>`;
  }

  // List of runs you recorded yourself (shown inside "Data and method") with a delete button on each row.
  const OwnRuns = st => (
    !st.ownRuns.length
      ? ""
      : `<h3>Your runs</h3><ul class="list">`
        + st.ownRuns.map((run, idx) => (
          `<li class="item"><span>${esc(date(run.d))}, ${esc(run.m)}: `
          + `${esc([run.f, run.P, run.S, run.M].filter(Boolean).join(", "))} (${OUTCOME[run.e]})</span>`
          + `<span class="states"><button type="button" data-act="deleteRun" data-arg="${idx}" `
          + `aria-label="Delete ${esc(run.m)} run from ${esc(date(run.d))}">`
          + `${icon("trash")}</button></span></li>`
        )).join("")
        + `</ul>`
  );

  // Search result chips shown while fixing one tile in the screenshot preview.
  const ScanMatches = (slot, index, list) => (
    list.map(name => (
      `<button type="button" class="chip" data-act="scanPick" `
      + `data-arg="${slot}${index}" data-name="${esc(name)}">${esc(name)}</button>`
    )).join("")
  );

  // Screenshot reader status and 12-item preview. Nothing changes in the week until "Use these items" is pressed.
  // Unsure tiles (sure: false) show "Please check", tappable alternatives from "others", and a search box.
  function ScanPreview(st, scan, h) {
    if (!scan) return "";
    if (scan.busy) {
      return `<div class="scan-panel" role="status"><p class="muted">Reading the screenshot...</p></div>`;
    }
    if (scan.error) {
      return `<div class="scan-panel scan-error" role="status">`
        + `<p>${esc(scan.error)}</p>`
        + `<div class="row"><button type="button" class="btn" data-act="scanCancel">Close</button></div>`
        + `</div>`;
    }
    const unsureCount = [..."FPSM"].flatMap(s => scan.items[s]).filter(tile => !tile.sure).length;
    const tileRow = (slot, tile, index) => {
      const key = slot + index;
      const isEditing = scan.editing === key;
      const alts = (tile.others || []).filter(name => name && name !== tile.n);
      const altChips = (!tile.sure || isEditing) && alts.length
        ? `<div class="scan-alts"><span class="muted">Or:</span>`
          + `<div class="chips">${ScanMatches(slot, index, alts)}</div></div>`
        : "";
      const searchBox = isEditing
        ? `<div class="scan-search-wrap">`
          + `<label for="scan-search" class="sr">Search ${esc(SLOT[slot])}</label>`
          + `<input type="text" id="scan-search" data-slot="${slot}" data-index="${index}" `
          + `value="${esc(scan.query || "")}" placeholder="Search ${esc(SLOT[slot].toLowerCase())}..." `
          + `autocomplete="off" spellcheck="false">`
          + `<div id="scan-matches" class="chips">${ScanMatches(slot, index, h.scanMatches(slot, scan.query || ""))}</div>`
          + `</div>`
        : "";
      const signRow = tile.sign || tile.hadSign
        ? `<div class="scan-sign-row">`
          + `<button type="button" class="chip scan-sign" data-act="scanSign" data-arg="${key}" `
          + `aria-pressed="${Boolean(tile.sign)}" aria-label="${esc(tile.n)}: not in your arsenal">`
          + `Not in your arsenal${tile.sign ? icon("missing") : ""}</button>`
          + `</div>`
        : "";
      const btnLabel = isEditing ? "Done" : tile.sure ? "Change" : "Search";
      const btnAria = `${isEditing ? "Done editing" : btnLabel} ${tile.n}`;
      return `<div class="scan-tile${tile.sure ? "" : " unsure"}">`
        + `${art(h, slot, tile.n, icon(slot))}`
        + `<div class="scan-name"><strong>${esc(tile.n)}</strong>`
        + `${tile.sure ? "" : `<span class="badge h">Please check</span>`}</div>`
        + `<button type="button" class="btn scan-edit-btn" data-act="scanEdit" data-arg="${key}" `
        + `aria-expanded="${isEditing}" aria-label="${esc(btnAria)}">${btnLabel}</button>`
        + `${signRow}${altChips}${searchBox}</div>`;
    };
    const groups = [..."FPSM"].map(slot => (
      `<div class="scan-group"><h4>${icon(slot)}${SLOT[slot]}</h4>`
      + scan.items[slot].map((tile, index) => tileRow(slot, tile, index)).join("")
      + `</div>`
    )).join("");
    return `<div class="scan-panel" aria-label="Screenshot preview">`
      + `<h3>Screenshot preview for ${esc(st.mode)}</h3>`
      + `<p class="muted">These items will be used for <b>${esc(st.mode)}</b>. `
      + `Switch between EDA and ETA at the top if needed. Kitguns and Zaws cannot be recognized `
      + `automatically — use Search or Change to pick one.</p>`
      + (unsureCount
        ? `<p class="scan-warn">${unsureCount} ${unsureCount === 1 ? "item needs" : "items need"} a quick check.</p>`
        : "")
      + `<div class="scan-groups">${groups}</div>`
      + `<div class="row">`
      + `<button type="button" class="btn primary" data-act="scanApply">Use these items</button>`
      + `<button type="button" class="btn" data-act="scanCancel">Cancel</button>`
      + `</div></div>`;
  }

  // Expose the screen builders and shared helpers as window.UI for app.js.
  root.UI = {
    esc,
    names,
    date,
    siteOf,
    parseHttps,
    SLOT,
    Header,
    GuidePanel,
    TargetSelector,
    Suggestions,
    WeekNotice,
    Equipment,
    MissionPanel,
    RestrictionPanel,
    ResultPanel,
    Contact,
    MobileBottomBar,
    OwnRuns,
    ScanMatches,
    ScanPreview
  };
})(window);
