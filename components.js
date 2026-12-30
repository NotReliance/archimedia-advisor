// Pure components: (state, result, helpers) -> HTML. No component touches the DOM or another component.
(function (root) {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PATH = {
    built: "M5 12.5l4.5 4.5L19 7", none: "M8 12h8", missing: "M7 7l10 10M17 7L7 17", trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
    sun: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M5 19l1.500-1.500M17.500 6.500L19 5", moon: "M20 14A8.500 8.500 0 0110 4a8.500 8.500 0 1010 10z",
    squad: "M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-4 2.500-6 6-6s6 2 6 6M16 5.500a3 3 0 010 5M17.500 14.500c2.300.7 3.500 2.500 3.500 5.500", solo: "M12 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM5 20c0-4 3-6 7-6s7 2 7 6",
    skip: "M12 3a9 9 0 100 18 9 9 0 000-18zM6 6l12 12", next: "M9 5l7 7-7 7", back: "M15 5l-7 7 7 7",
    F: "M12 2l8 4v6c0 5-3.500 8-8 10-4.500-2-8-5-8-10V6zM8 11l4 2 4-2M12 13v5", P: "M2 13h13l1-2h6v3h-5l-1 2h-5l-1 4H7l1-4H4l-2 2z", S: "M3 7h18v5h-9l-1 2H9l-1 6H4l1-8H3z", M: "M4 20L15 7l6-4-3 7L6 21zM5 15l5 5"
  };
  const icon = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATH[n]}"/></svg>`;
  const ART = { P: "M2 17h24l3-4h17v4H33l-3 4H21l-2 8h-7l2-8H8l-4 5H2zM24 13v-3h8v3", S: "M5 9h38v10H26l-2 4h-6l-3 11H7l3-15H5zM37 9V6", M: "M5 32L29 9l14-6-6 14L13 36zM9 25l9 9M29 9l8 8" };
  const SLOT = { F: "Warframe", P: "Primary", S: "Secondary", M: "Melee" };
  const REWARD = { 37: "everything", 34: "Legendary reward", 31: "second Rare reward", 28: "first Elite reward" };
  const OUTCOME = { g: "Went well", h: "Rough", f: "Failed" };
  const signed = v => (v >= .05 ? "+" : v <= -.05 ? "−" : "") + Math.abs(v).toFixed(1);
  const date = d => new Date(d + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const shortDate = d => new Date(d + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }).replace(" ", "\u00a0");
  const requirement = x => x.m || "Rolled " + (x.s === "F" ? "Warframe" : SLOT[x.s].toLowerCase());
  const overframe = n => "https://www.google.com/search?q=" + encodeURIComponent(`site:overframe.gg ${n} build`);
  // Sources: an exact link (u) beats the page of the forum thread (p). Only these sites are linked, see SOURCE in update.py.
  const SITES = [[/^https:\/\/forums\.warframe\.com\/\S+$/, "Forum post"], [/^https:\/\/(www\.|old\.)?reddit\.com\/r\/\w+\/comments\/\w+\/[^/\s]*\/\w+\S*$/, "Reddit comment"], [/^https:\/\/(www\.|old\.)?reddit\.com\/\S+$/, "Reddit post"], [/^https:\/\/wiki\.warframe\.com\/\S+$/, "Wiki"], [/^https:\/\/overframe\.gg\/build\/\d+\/\S*$/, "Overframe guide"], [/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}(&t=\d+s)?$/, "Video"]];
  const siteOf = u => (SITES.find(x => x[0].test(u)) || [])[1];
  const parseHttps = raw => { try { const u = new URL(String(raw || "").trim()); return u.protocol === "https:" && u.hostname ? u.href : null; } catch (e) { return null; } };
  function linkLabel(l) {
    if (l.t && l.t.trim()) return l.t.trim();
    try {
      const u = new URL(l.u), host = u.hostname.replace(/^www\./, ""), seg = u.pathname.split("/").filter(Boolean).pop();
      if (!seg) return host;
      let name = seg;
      try { name = decodeURIComponent(seg); } catch (e) { /* keep raw segment */ }
      name = name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[-_]+/g, " ").trim().slice(0, 60);
      return name ? `${host}: ${name}` : host;
    } catch (e) { return "Build"; }
  }
  const itemLinks = (st, key) => ((st.links || {})[key] || []).filter(l => l && parseHttps(l.u));
  const link = (url, label) => `<a href="${esc(url)}">${esc(label)}</a>`;
  const wikiPage = (page, part) => "https://wiki.warframe.com/w/" + encodeURIComponent(page.replace(/ /g, "_")) + (part ? "#" + part : "");
  const wikiMode = (mode, part) => link(wikiPage(mode === "ETA" ? "Temporal Archimedea" : "Deep Archimedea", part), "Wiki");
  const wikiItem = (h, s, n) => link(wikiPage((h.engine.info.get(s + n) || {}).wiki || n), "Wiki");
  const source = (x, h, label) => x.u && siteOf(x.u) ? link(x.u, siteOf(x.u)) : +x.p ? link(`${h.source}page/${+x.p}/`, label || `Thread,\u00a0page\u00a0${+x.p}`) : "";
  // Game images come from the WFCD image server. app.js removes an image that fails to load, then the drawing shows.
  const art = (h, s, n, fallback) => { const i = n && h.engine.info.get(s + n); return `<span class="art">${fallback}${i && i.img ? `<img src="https://cdn.warframestat.us/img/${encodeURIComponent(i.img)}" alt="" decoding="sync">` : ""}</span>`; };
  const toggle = (act, arg, on, label, cls = "") => `<button data-act="${act}" data-arg="${esc(arg)}" aria-pressed="${Boolean(on)}"${cls ? ` class="${cls}"` : ""}>${label}</button>`;
  const reasons = r => r.map(x => `<div class="reason"><span class="num ${x.v > 0 ? "plus" : "minus"}">${signed(x.v)}</span><span>${x.q ? esc(x.q) + ": " : ""}${esc(x.t)}</span></div>`).join("");
  const names = e => [e.frame && e.frame.n, ...[..."PSM"].map(s => e.weapons[s] && e.weapons[s].n)].filter(Boolean);
  const term = (h, k) => ((h && h.help && h.help.terms) || []).find(t => t.k === k);
  const note = (h, k) => (((h && h.help && h.help.notes) || []).find(x => x.k === k) || {}).t || "";
  const helpLinks = u => {
    const l = (u || []).filter(siteOf);
    if (!l.length) return "";
    return " " + l.map(x => link(x, l.length > 1 ? (/Temporal/.test(x) ? "ETA Wiki" : /Deep/.test(x) ? "EDA Wiki" : "Wiki") : "Wiki")).join(", ");
  };
  const termBtn = (h, ...keys) => {
    const ts = keys.map(k => term(h, k)).filter(Boolean);
    if (!ts.length) return "";
    const arg = ts.map(t => t.k).join(",");
    return `<button type="button" class="info-btn" data-act="toggleTerm" data-arg="${esc(arg)}" aria-expanded="${h.isOpen("term:" + arg)}" aria-label="Explain ${esc(ts.map(t => t.n).join(" and "))}"><i>?</i></button>`;
  };
  const termBox = (h, ...keys) => {
    const ts = keys.map(k => term(h, k)).filter(Boolean);
    if (!ts.length || !h.isOpen("term:" + ts.map(t => t.k).join(","))) return "";
    return `<div class="help-box" role="note">${ts.map(t => `<p><strong>${esc(t.n)}:</strong> ${esc(t.t)}${helpLinks(t.u)}</p>`).join("")}</div>`;
  };

  // ---------- Header ----------
  const ModeSwitcher = st => `<div class="switch mode" role="group" aria-label="Mode">${["EDA", "ETA"].map(m => toggle("setMode", m, st.mode === m, m)).join("")}</div>`;
  const HelpButton = st => `<button type="button" class="help-toggle" data-act="toggleGuide" aria-pressed="${!st.guideClosed}" aria-label="Guide and help">?</button>`;
  const ThemeSwitcher = st => `<div class="switch icons" role="group" aria-label="Theme">${[["light", "sun"], ["dark", "moon"]].map(([t, i]) => toggle("setTheme", t, st.theme === t, icon(i) + `<span class="sr">${t} theme</span>`)).join("")}</div>`;
  const Header = st => `<svg class="ico logo" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l9 5v10l-9 5-9-5V7zM8 17l4-10 4 10M9.500 13.500h5"/></svg><h1>Archimedea Advisor</h1>${ModeSwitcher(st)}<div class="header-actions">${HelpButton(st)}${ThemeSwitcher(st)}</div>`;

  // ---------- Guide ----------
  function GuidePanel(st, h) {
    if (st.guideClosed || !h.help) return "";
    const steps = (h.help.guide || []).map((g, i) => `<li><span class="step-num num">${i + 1}</span><div><strong>${esc(g.h)}</strong><p>${esc(g.t)}</p></div></li>`).join("");
    const ready = (h.help.ready || []).map(x => `<li><strong>${esc(x.h)}</strong><p>${esc(x.t)}${helpLinks(x.u)}</p></li>`).join("");
    const terms = (h.help.terms || []).map(x => `<li><strong>${esc(x.n)}</strong><p>${esc(x.t)}${helpLinks(x.u)}</p></li>`).join("");
    return `<section class="card guide" aria-label="Getting started">
      <div class="head"><h2>Getting started</h2><button type="button" class="btn" data-act="closeGuide">Close</button></div>
      <ol class="steps">${steps}</ol>
      <details data-open="ready"${h.isOpen("ready") ? " open" : ""}><summary>Before you start (quests, ranks, unlock)</summary><ul class="list help-list">${ready}</ul></details>
      <details data-open="glossary"${h.isOpen("glossary") ? " open" : ""}><summary>Terms explained (${(h.help.terms || []).length})</summary><ul class="list help-list">${terms}</ul></details>
    </section>`;
  }

  // ---------- Input ----------
  const TargetSelector = (st, h) => `<section class="card goal"><div class="line"><span class="title-with-help"><span>Points goal: <b>${REWARD[st.goal]}</b></span>${termBtn(h, "goal", "elite")}</span><div class="switch points" role="group" aria-label="Points goal">${[37, 34, 31, 28].map(g => toggle("setGoal", g, st.goal === g, g)).join("")}</div>
    <div class="switch squad" role="group" aria-label="Squad or solo">${toggle("setSolo", 0, !st.solo, icon("squad") + "Squad")}${toggle("setSolo", 1, st.solo, icon("solo") + "Solo")}</div></div>${termBox(h, "goal", "elite")}</section>`;
  const Suggestions = list => !list.length ? "" : `<p class="muted">Tap to add</p><div class="chips">${list.map(x => `<button class="chip" data-act="addTerm" data-arg="${esc(x.k)}" data-name="${esc(x.n)}">${esc(x.n)}<span class="muted">${esc(x.label)}</span></button>`).join("")}</div>`;
  const WeekNotice = (st, h) => `<section class="card notice"><p>${h.week.sample ? "Sample week from the forum thread. Start a new week to enter your own." : "This is your week. States like “Built” are remembered for next time."}</p><button class="btn" data-act="${h.canUndo ? "undo" : "newWeek"}">${h.canUndo ? "Undo" : "New week"}</button></section>`;

  function EquipmentItem(st, h, slot, group, n) {
    const key = slot + n, i = h.engine.info.get(key) || { v: [], i: 0 }, s = st.owned[key], variants = i.v.filter(v => v !== n);
    const extra = slot === "F" ? "" : [i.i ? "Incarnon" : "", variants.join(", ")].filter(Boolean).join(" · ");
    const state = (c, ic, label) => `<button class="${c}" data-act="setState" data-arg="${esc(key)}" data-state="${c}" aria-pressed="${s === c}" aria-label="${esc(n)}: ${label}" title="${label}"><i>${icon(ic)}</i></button>`;
    const links = itemLinks(st, key), openKey = "link:" + group + n;
    const savedList = !links.length ? "" : `<ul class="build-list">${links.map((l, idx) => `<li class="build-item"><a href="${esc(l.u)}">${esc(linkLabel(l))}</a><button type="button" class="del-link" data-act="removeLink" data-arg="${esc(key)}" data-index="${idx}" aria-label="Remove link ${esc(linkLabel(l))}">${icon("missing")}</button></li>`).join("")}</ul>`;
    const addForm = `<details class="add-link" data-open="${esc(openKey)}"${h.isOpen(openKey) ? " open" : ""}><summary>Add build link</summary><form class="link-form" data-link-key="${esc(key)}" data-open-key="${esc(openKey)}" novalidate><label>Link (https://)<input type="url" name="u" placeholder="https://overframe.gg/..." autocomplete="off"></label><label>Title (optional)<input type="text" name="t" placeholder="e.g. Steel Path EDA" maxlength="120" autocomplete="off"></label><button type="submit" class="btn">Save link</button><p class="link-error" role="status"></p></form></details>`;
    return `<div class="item${s === "x" ? " missing" : ""}">${art(h, slot, n, icon(slot))}<div><strong>${esc(n)}</strong>${extra ? `<span class="muted">${esc(extra)}</span>` : ""}</div><div class="states">${state("g", "built", "Built")}${state("o", "none", "No build")}${state("x", "missing", "Don't own")}<button class="del" data-act="removeItem" data-arg="${group}" data-name="${esc(n)}" aria-label="Remove ${esc(n)}">${icon("trash")}</button></div><div class="item-links">${savedList}${addForm}</div></div>`;
  }
  const BuffSelect = (h, s) => {
    const cur = (h.week.buffs || {})[s] || "";
    const opts = `<option value="">Not set</option>` + (h.rules.buffs || []).filter(b => b.s.includes(s)).map(b => `<option value="${esc(b.k)}"${b.k === cur ? " selected" : ""}>${esc(b.n)}</option>`).join("");
    return `<label class="buff">Weekly buff<select id="buff-${s}">${opts}</select></label>`;
  };
  const EquipmentGroup = (st, h, s) => { const l = h.week[s]; return `<section class="card group"><h3>${icon(s)}${SLOT[s]}<span class="muted">${l.length}/3</span></h3>${BuffSelect(h, s)}${l.map(n => EquipmentItem(st, h, s, s, n)).join("") || '<p class="muted" style="margin:0 0 6px">Nothing entered yet.</p>'}</section>`; };
  const BackupFrames = (st, h) => `<section class="card group" id="backup-frames"><h3>${icon("F")}Backup Warframes${termBtn(h, "backup")}</h3>${termBox(h, "backup")}<p class="muted" style="margin:0 0 6px">Used when giving up the Warframe points pays off. A fourth Warframe you add lands here.</p>${st.backup.map(n => EquipmentItem(st, h, "F", "X", n)).join("")}</section>`;
  const BackupWeapons = (st, h) => `<section class="card group"><h3>${icon("M")}Backup weapons</h3><p class="muted" style="margin:0 0 6px">Used when giving up the points of a weapon slot pays off. A fourth weapon you add to a slot lands here.</p>${[..."PSM"].flatMap(s => st.spare[s].map(n => EquipmentItem(st, h, s, "X" + s, n))).join("")}</section>`;
  const Equipment = (st, h) => {
    const miss = note(h, "missing");
    return `<div><div class="title-with-help"><h2>Equipment</h2>${termBtn(h, "rolled", "buff")}</div>${termBox(h, "rolled", "buff")}<div class="legend muted"><span class="g">${icon("built")}Built</span><span class="o">${icon("none")}No build</span><span class="x">${icon("missing")}Don't own</span></div>${miss ? `<p class="muted newcomer-note">${esc(miss)}</p><p class="jump-row"><button type="button" class="jump-link" data-act="jumpBackup">Backup Warframes</button></p>` : ""}</div><div class="groups">${[..."FPSM"].map(s => EquipmentGroup(st, h, s)).join("")}</div>${BackupFrames(st, h)}${BackupWeapons(st, h)}`;
  };

  const options = (l, v) => `<option value="">Not set</option>` + l.map(n => `<option${n === v ? " selected" : ""}>${esc(n)}</option>`).join("");
  const MissionCard = (h, m, i) => `<div class="mission">
    <label>Mission ${i + 1}<select id="m${i}-n">${options(h.missionNames, m.n)}</select></label>
    <label>Deviation<select id="m${i}-dev">${options(h.deviationsFor(m.n), m.dev)}</select></label>
    ${[0, 1].map(j => `<label>Risk ${j + 1}<select id="m${i}-risk${j}">${options(h.riskNames, m.risks[j])}</select></label>`).join("")}</div>`;
  function MissionPanel(st, h) {
    const has = h.week.missions.some(m => m.n || m.dev || m.risks.some(Boolean));
    const summary = !has ? "" : `<ol class="mission-summary">${h.week.missions.map((m, i) => {
      const extra = [m.dev, ...m.risks].filter(Boolean).join(" · ");
      return `<li><strong>${i + 1}. ${esc(m.n || "Not set")}</strong>${extra ? `<span class="muted"> — ${esc(extra)}</span>` : ""}</li>`;
    }).join("")}</ol>`;
    return `<section class="card missions"><div class="head"><div class="title-with-help"><h2>Missions</h2>${termBtn(h, "deviation", "risk")}</div><button class="btn primary" data-act="loadWeek"${h.weeklyBusy ? " disabled" : ""}>${h.weeklyBusy ? "Loading…" : "Load this week"}</button></div>${termBox(h, "deviation", "risk")}${h.weeklyNote ? `<p class="muted weekly-note" role="status">${esc(h.weeklyNote)}</p>` : ""}${summary}<details class="missions-edit" data-open="missions-edit"${h.isOpen("missions-edit") ? " open" : ""}><summary>${has ? "Edit missions, deviations and risks" : "Enter missions manually"}</summary>${h.week.missions.map((m, i) => MissionCard(h, m, i)).join("")}</details></section>`;
  }

  const RestrictionChip = (m, on) => `<button class="chip" data-act="toggleMod" data-arg="${esc(m.n)}" aria-pressed="${on}" title="${esc(m.t)}">${esc(m.n)}${on ? icon("missing") : ""}</button>`;
  const RestrictionPanel = (st, h) => {
    const on = h.week.mods.map(n => h.rules.mods.find(m => m.n === n)).filter(Boolean);
    return `<section class="card mods"><div class="head"><div class="title-with-help"><h2>Restrictions</h2>${termBtn(h, "restriction")}</div><span class="muted num">${on.length}/4 active</span></div>${termBox(h, "restriction")}<div class="chips">${on.map(m => RestrictionChip(m, true)).join("")}</div>
      ${on.map(m => `<p class="muted"><b>${esc(m.n)}:</b> ${esc(m.t)}. ${wikiMode(st.mode, "Personal_Modifiers")}</p>`).join("")}
      <details data-open="mods"${h.isOpen("mods") || on.length < 4 ? " open" : ""}><summary>All restrictions</summary>${[1, 2, 3, 4].map(g => `<div class="chips">${h.rules.mods.filter(m => m.g === g && !on.includes(m)).map(m => RestrictionChip(m, false)).join("")}</div>`).join("")}</details></section>`;
  };

  // ---------- Result ----------
  const ScoreSegments = (e, h) => `<div class="score"><div class="segments" role="img" aria-label="${8 - e.skip.length} of 8 requirements met">${Array.from({ length: 8 }, (_, i) => `<i${i >= 8 - e.skip.length ? ' class="off"' : ""}></i>`).join("")}</div><span class="num">${e.points} of 37</span>${termBtn(h, "points")}</div>`;
  function RecommendationCard(st, e, h) {
    const f = e.frame, skip = e.skip.map(requirement), backup = f && e.skip.some(x => x.s === "F");
    const weapon = s => { const w = e.weapons[s], main = w && !e.own && w === e.main; return `<div class="weapon${main ? " main" : ""}">${art(h, s, w && !w.free && w.n, `<svg viewBox="0 0 48 38" aria-hidden="true"><path d="${ART[s]}"/></svg>`)}<strong>${w ? esc(w.n) : "Open"}</strong><span class="muted">${main ? "Main weapon" : SLOT[s]}</span></div>`; };
    return `<section class="card hero"><h2 class="ribbon">Take this loadout</h2>${f ? art(h, "F", f.n, "") : ""}<p class="frame">${f ? esc(f.n) : "No Warframe yet"}</p>
      ${backup ? '<p class="muted">Backup Warframe instead of your rolled selection</p>' : ""}${[..."PSM"].filter(s => e.weapons[s] && e.weapons[s].spare).map(s => `<p class="muted">Backup ${SLOT[s].toLowerCase()} weapon instead of your rolled selection</p>`).join("")}${e.own ? `<p class="muted">Main damage from ${esc(f.n)}'s abilities</p>` : ""}
      <div class="loadout">${[..."PSM"].map(weapon).join("")}</div>
      <div class="skip${skip.length ? "" : " none"}">${icon(skip.length ? "skip" : "built")}<span>${skip.length ? "Skip: " + esc(skip.join(", ")) : "Skip nothing"}</span>${termBtn(h, "skip")}</div>
      ${ScoreSegments(e, h)}${termBox(h, "skip")}${termBox(h, "points")}
      ${e.missed ? `<p>${st.goal} points are out of reach with what you own. This is the best you can get.</p>` : ""}
      ${h.todo.length ? `<p class="muted">Preliminary, still missing: ${esc(h.todo.join(", "))}.</p>` : ""}</section>`;
  }
  function ImpactChart(st, e) {
    if (!e.gains.length || st.goal === 37) return "";
    const top = e.gains.slice(0, 5), max = Math.max(.01, top[0].gain);
    return `<section class="card"><h2>What skipping gains you</h2><div class="bars">${top.map(x => {
      const p = Math.max(0, Math.round(x.gain / max * 100)), on = e.skip.some(y => y.m === x.m && y.s === x.s);
      return `<div class="bar${on ? " on" : ""}"><span>${esc(requirement(x))}${x.backup ? ` (${esc(x.backup)} instead)` : ""}</span><i><b style="width:${p}%"></b></i><span class="num">${p}%</span></div>`;
    }).join("")}</div><p class="muted">Relative to the best single skip.</p></section>`;
  }
  function Sources(st, h, s, n) {
    const runs = h.engine.evidence(s, n).filter(c => !c.own), posts = [...new Map(runs.filter(c => c.u && siteOf(c.u)).map(c => [c.u, c])).values()].slice(-6);
    const pages = [...new Set(runs.filter(c => !(c.u && siteOf(c.u)) && +c.p).map(c => +c.p))].sort((a, b) => a - b);
    const own = itemLinks(st, s + n).map(l => link(l.u, linkLabel(l)));
    return `<p class="muted sources">Sources: ${[wikiItem(h, s, n), ...own, ...(posts.length ? ["runs from " + posts.map(c => link(c.u, shortDate(c.d) + (siteOf(c.u) === "Forum post" ? "" : ` (${siteOf(c.u)})`))).join(", ")] : []), ...(pages.length ? ["thread page " + pages.map(p => source({ p }, h, String(p))).join(" ")] : [])].join(", ")}</p>`;
  }
  function ReasoningPanel(st, e, h) {
    const parts = [e.main, e.frame, ...Object.values(e.weapons)].filter((x, i, a) => x && !x.free && (x.r.length || itemLinks(st, x.s + x.n).length) && a.indexOf(x) === i);
    if (e.own) parts.sort((a, b) => (b === e.frame) - (a === e.frame));
    return !parts.length ? "" : `<section class="card">${parts.map((x, i) => `${i ? "<h3>" : "<h2>"}Why ${esc(x.n)}?${i ? "</h3>" : "</h2>"}${x.r.length ? `<div style="margin-top:6px">${reasons(x.r)}</div>` : '<p class="muted">No runs in the thread and no conflicts.</p>'}${Sources(st, h, x.s, x.n)}`).join("")}</section>`;
  }
  function MissionHints(st, e, h) {
    const rows = h.week.missions.filter(m => m.n).map(m => {
      const cond = [m.dev, ...m.risks].filter(Boolean).map(n => [...h.rules.deviations, ...h.rules.risks].find(x => x.n === n)).filter(Boolean);
      const tips = h.rules.missions.filter(x => x.m === st.mode && x.n === m.n && x.tip && h.engine.tips.fits(x, e.mods));
      return `<li><strong>${esc(m.n)}</strong>${cond.map(x => `<p><b>${esc(x.n)}:</b> ${esc(x.t)}. ${wikiMode(st.mode, h.rules.risks.includes(x) ? "Risk_Variable" : "Deviation")}${x.tip ? "<br>" + esc(x.tip) : ""}</p>`).join("")}${tips.map(x => `<p class="muted">${esc(x.tip)} ${source(x, h)}</p>`).join("")}</li>`;
    });
    return rows.length ? `<section class="card"><h2>Missions and tips</h2><ul class="list">${rows.join("")}</ul></section>` : "";
  }
  // Tips from players for the restrictions you keep, then the ones that are good every week.
  function PlayerTips(st, e, h) {
    const sources = t => t.u.filter(siteOf).map(u => link(u, siteOf(u))).join(", ");
    const row = (title, l) => l.length ? `<li><strong>${esc(title)}</strong>${l.map(t => `<p>${esc(t.t)} <span class="muted sources">${sources(t)}</span></p>`).join("")}</li>` : "";
    const rows = e.mods.map(n => row(n, h.engine.tips.of(n, e.mods))).join("") + row("Every week", h.engine.tips.of("", e.mods));
    return rows ? `<section class="card"><h2>Tips from players</h2><ul class="list tips">${rows}</ul></section>` : "";
  }
  function OptionComparison(st, e, h) {
    const row = (s, x) => `<details data-open="${esc(s + x.n)}"${h.isOpen(s + x.n) ? " open" : ""}><summary><span>${esc(x.n)}</span><span class="num ${x.missing ? "muted" : x.v < 0 ? "minus" : "plus"}">${x.missing ? "not owned" : signed(x.v)}</span></summary>${reasons(x.r) || '<p class="muted">No runs in the thread and no conflicts.</p>'}${Sources(st, h, s, x.n)}<p class="build-link"><a href="${esc(overframe(x.n))}">Find builds on Overframe</a></p></details>`;
    return `<section class="card compare"><details class="outer" data-open="compare"${h.isOpen("compare") ? " open" : ""}><summary><h2>Compare all options (${Object.values(e.ranking).flat().length})</h2></summary>${[..."FPSM"].filter(s => e.ranking[s]).map(s => `<h3>${SLOT[s]}</h3>` + e.ranking[s].map(x => row(s, x)).join("")).join("")}</details></section>`;
  }
  function CommunityRuns(st, e, h) {
    const l = h.engine.similar(e, st.mode), srcNote = note(h, "source");
    const run = ({ c, r }) => `<li><span class="badge ${esc(c.e)}">${OUTCOME[c.e]}</span><strong>${esc([c.f, c.P, c.S, c.M].filter(Boolean).join(", "))}</strong>${c.note ? `<p>${esc(c.note)}.</p>` : ""}<p class="muted">${esc(c.m)}, ${esc(date(c.d))}${c.pt ? `, ${+c.pt} points` : ""}${c.solo ? ", solo" : ""}${r.length ? `. Same restrictions: ${esc(r.join(", "))}` : ""}. ${c.own ? "Your own run" : source(c, h)}</p></li>`;
    return `<section class="card"><h2>Similar runs by other players</h2>${srcNote ? `<p class="muted source-note">${esc(srcNote)}</p>` : ""}${l.length ? `<ul class="list">${l.map(run).join("")}</ul>` : '<p class="muted">Nobody in the thread used these items.</p>'}</section>`;
  }
  const FeedbackButtons = (st, h) => `<section class="card"><h2>How did it go?</h2><div class="feedback">${["g", "h", "f"].map(c => toggle("setFeedback", c, h.week.feedback === c, `<span>${OUTCOME[c]}</span>`, "btn " + c)).join("")}</div><p class="muted">${h.week.sample ? "This is the sample week, so nothing is saved." : "Saves this loadout as your own run. Own runs count twice."}</p></section>`;
  function ResultPanel(st, e, h) {
    if (e.empty) return `<section class="card hero"><h2 class="ribbon">No loadout yet</h2><p style="margin-top:16px">${e.forced && e.forced.includes("F") ? "You own none of the rolled Warframes. Add a backup Warframe." : "Enter your weekly selection and the result shows up here right away."}</p></section>`;
    return RecommendationCard(st, e, h) + ImpactChart(st, e) + ReasoningPanel(st, e, h) + MissionHints(st, e, h) + PlayerTips(st, e, h) + OptionComparison(st, e, h) + CommunityRuns(st, e, h) + FeedbackButtons(st, h);
  }
  function MobileBottomBar(e, view) {
    const body = `<span class="names">${esc(e.empty ? "No loadout yet" : names(e).join(" · "))}</span><span class="num">${e.empty ? "" : e.points + "/37"}</span>`;
    return view === "result" ? `<a href="#input">${icon("back")}${body}<span class="sr">Back to input</span></a>` : `<a href="#result">${body}${icon("next")}<span class="sr">Show result</span></a>`;
  }
  const OwnRuns = st => !st.ownRuns.length ? "" : `<h3>Your runs</h3><ul class="list">${st.ownRuns.map((c, i) => `<li class="item"><span>${esc(date(c.d))}, ${esc(c.m)}: ${esc([c.f, c.P, c.S, c.M].filter(Boolean).join(", "))} (${OUTCOME[c.e]})</span><span class="states"><button data-act="deleteRun" data-arg="${i}" aria-label="Delete run">${icon("trash")}</button></span></li>`).join("")}</ul>`;

  root.UI = { esc, names, date, siteOf, parseHttps, SLOT, Header, GuidePanel, TargetSelector, Suggestions, WeekNotice, Equipment, MissionPanel, RestrictionPanel, ResultPanel, MobileBottomBar, OwnRuns };
})(window);
