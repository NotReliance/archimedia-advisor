// State, persistence and events. All changes go through update(); components only read the state.
{
  const { RULES, ITEMS, RUNS, PROMPT, HELP, Engine, Weekly, UI } = window;
  const $ = id => document.getElementById(id);
  const KEY = "archimedea-advisor-1", OLD_KEY = "archimedea-berater-1";

  const emptyBuffs = () => ({ F: "", P: "", S: "", M: "" });
  const emptySpare = () => ({ P: [], S: [], M: [] }); // backup weapons, kept from week to week like the backup Warframes
  const emptyWeek = () => ({ F: [], P: [], S: [], M: [], buffs: emptyBuffs(), mods: [], missions: [0, 1, 2].map(() => ({ n: "", dev: "", risks: ["", ""] })) });
  const sampleWeek = () => ({
    F: ["Saryn", "Koumei", "Excalibur"], P: ["Cernos", "Latron", "Grinlok"], S: ["Nukor", "Afuris", "Zakti"], M: ["Galatine", "Tekko", "Sydon"],
    buffs: emptyBuffs(),
    mods: ["Hypersensitive", "Framecurse Syndrome", "Dropped Guard", "Untreatable"],
    missions: [{ n: "Mirror Defense", dev: "Glyph Trap", risks: ["Hostile Regeneration", "Vampyric Liminus"] }, { n: "Disruption", dev: "Double Demolishers", risks: ["Eximus Reinforcements", "Bold Venture"] }, { n: "Assassination (Fragmented)", dev: "Angelic Cohort", risks: ["Postmortal Surges", "Fortified Foes"] }],
    sample: 1
  });
  const initial = () => ({ mode: "EDA", theme: "dark", goal: 34, solo: 0, guideClosed: false, backup: [], spare: emptySpare(), owned: {}, links: {}, ownRuns: [], addedRuns: [], EDA: sampleWeek(), ETA: emptyWeek() });

  let state = initial(), engine, result, undo = null, weeklyBusy = false, weeklyNote = "", weeklyReq = 0;
  const open = new Set();
  const week = () => state[state.mode];

  // ---------- Persistence ----------
  function migrate(o) { // data saved by the earlier German version
    const name = n => n.replace("(Primär)", "(Primary)").replace("(Sekundär)", "(Secondary)"), list = l => (l || []).map(name);
    const run = c => { const { weg, x, eigen, e, ...r } = c, n = { ...r, e: e === "z" ? "h" : e }; for (const k of ["P", "S", "M"]) if (n[k]) n[k] = name(n[k]); for (const k of ["oP", "oS", "oM"]) if (n[k]) n[k] = list(n[k]); if (weg) n.skip = weg; if (x) n.note = x; if (eigen) n.own = 1; return n; };
    const wk = w => ({ F: w.F, P: list(w.P), S: list(w.S), M: w.M, buffs: emptyBuffs(), mods: w.mods, missions: w.mis.map(m => ({ n: m.n, dev: m.a, risks: m.r })) });
    return { ...initial(), mode: o.modus, goal: o.ziel, solo: o.solo, backup: o.X || [], owned: Object.fromEntries(Object.entries(o.bestand || {}).map(([k, v]) => [name(k), v])), ownRuns: (o.eigene || []).map(run), addedRuns: (o.extra || []).map(run), EDA: o.EDA.bsp ? sampleWeek() : wk(o.EDA), ETA: wk(o.ETA) };
  }
  function load() {
    try {
      const now = JSON.parse(localStorage.getItem(KEY)); if (now) return now;
      const old = JSON.parse(localStorage.getItem(OLD_KEY)); if (old) return migrate(old);
    } catch (e) { /* storage blocked or unreadable: start with the sample */ }
    return null;
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* works without storage */ } };
  const rebuildEngine = () => { engine = Engine(ITEMS, RULES, [...RUNS.runs, ...state.addedRuns, ...state.ownRuns]); };

  // ---------- Lookups ----------
  const inMode = x => !x.m || x.m === "*" || x.m === state.mode;
  const helpers = () => ({
    engine, rules: RULES, help: HELP, source: RUNS.source, week: week(), canUndo: Boolean(undo), weeklyBusy, weeklyNote, isOpen: k => open.has(k),
    missionNames: [...new Set(RULES.missions.filter(inMode).map(m => m.n))],
    deviationsFor: n => RULES.deviations.filter(d => inMode(d) && (d.z === "*" || !n || d.z === n)).map(d => d.n),
    riskNames: RULES.risks.filter(inMode).map(r => r.n),
    todo: [...(result.open || []).map(s => UI.SLOT[s]), ...(week().mods.length < 4 ? [`${4 - week().mods.length} ${week().mods.length === 3 ? "restriction" : "restrictions"}`] : [])]
  });

  // ---------- Update and render ----------
  function compute() {
    const w = week();
    result = engine.recommend({ F: w.F, P: w.P, S: w.S, M: w.M, X: state.backup, spare: state.spare, buffs: w.buffs, mods: w.mods, conditions: w.missions.flatMap(m => [m.dev, ...m.risks]).filter(Boolean), owned: state.owned, goal: state.goal, solo: state.solo });
  }
  function update(change) { change && change(); compute(); save(); render(); }
  const view = () => location.hash === "#result" ? "result" : "input";
  function render() {
    const a = document.activeElement, back = !a || a === document.body ? null : a.id ? "#" + a.id : a.dataset.act ? `[data-act="${a.dataset.act}"][data-arg="${CSS.escape(a.dataset.arg || "")}"]` + (a.dataset.state ? `[data-state="${a.dataset.state}"]` : "") + (a.dataset.name ? `[data-name="${CSS.escape(a.dataset.name)}"]` : "") : null;
    const h = helpers();
    Object.assign(document.body.dataset, { mode: state.mode, theme: state.theme, view: view() });
    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.content = getComputedStyle(document.body).getPropertyValue("--bg").trim() || "#07151b";
    $("header").innerHTML = UI.Header(state);
    $("run-settings").innerHTML = UI.GuidePanel(state, h) + UI.MissionPanel(state, h) + UI.TargetSelector(state, h) + UI.WeekNotice(state, h);
    $("selection").innerHTML = UI.Equipment(state, h) + UI.RestrictionPanel(state, h);
    $("result-panel").innerHTML = UI.ResultPanel(state, result, h);
    $("bottom-bar").innerHTML = UI.MobileBottomBar(result, view());
    $("own-runs").innerHTML = UI.OwnRuns(state);
    $("method").innerHTML = `Based on ${RUNS.runs.length + state.addedRuns.length} runs from the <a href="${UI.esc(RUNS.source)}">forum thread “Your EDA/ETA Experience this week?”</a> (updated ${UI.esc(UI.date(RUNS.updated))}). The score counts how often an item was picked when it was offered and how the run went. A few regular posters supply many of the runs, which is why Ivara and Frost rank high. Which Warframes fit which restrictions is derived from ability texts. The weights are set by hand, not measured, and live in data/rules.js. Damage is not calculated. Restrictions and missions: <a href="https://wiki.warframe.com/w/Temporal_Archimedea">Warframe Wiki</a>. Items and images: <a href="https://github.com/WFCD/warframe-items">WFCD</a>. Game images © Digital Extremes. Fan project, not affiliated with Digital Extremes.`;
    $("live").textContent = result.empty ? "" : `${UI.names(result).join(", ")}, ${result.points} of 37`;
    if (back) { const el = document.querySelector(back); if (el && el !== document.activeElement) el.focus({ preventScroll: true }); }
  }

  // ---------- Quick entry ----------
  const LABEL = { ...UI.SLOT, mod: "Restriction", mis: "Mission", dev: "Deviation", risk: "Risk" };
  const TERMS = [
    ...ITEMS.frames.flatMap(f => [...new Set([f.n, ...f.v])].map(v => ({ v, n: f.n, k: "F" }))),
    ...ITEMS.weapons.flatMap(w => [...new Set([w.n, ...w.v])].map(v => ({ v, n: w.n, k: w.s }))),
    ...RULES.mods.map(m => ({ v: m.n, n: m.n, k: "mod" })),
    ...[...new Map(RULES.missions.map(m => [m.m + m.n, { v: m.n, n: m.n, k: "mis", m: m.m }])).values()],
    ...RULES.deviations.map(d => ({ v: d.n, n: d.n, k: "dev", m: d.m, z: d.z })),
    ...RULES.risks.map(r => ({ v: r.n, n: r.n, k: "risk", m: r.m }))
  ];
  function distance(a, b) {
    let v = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const w = [i]; for (let j = 1; j <= b.length; j++) w[j] = Math.min(v[j] + 1, w[j - 1] + 1, v[j - 1] + (a[i - 1] !== b[j - 1])); v = w; }
    return v[b.length];
  }
  const unique = l => [...new Map(l.map(x => [x.k + x.n, x])).values()];
  function recognize(text) {
    const q = engine.norm(text), all = TERMS.filter(inMode); if (!q) return null;
    const exact = all.find(x => engine.norm(x.v) === q); if (exact) return exact;
    const start = unique(all.filter(x => engine.norm(x.v).startsWith(q)));
    if (q.length > 3 && start.length === 1) return start[0];
    if (q.length < 4) return null;
    const near = all.map(x => ({ x, d: distance(q, engine.norm(x.v)) })).sort((a, b) => a.d - b.d)[0];
    return near.d <= (q.length > 7 ? 2 : 1) ? near.x : null;
  }
  function addTerm(x) { // returns a message, or "" if it went in quietly
    if (week().sample) state[state.mode] = emptyWeek();
    const w = week(); delete w.feedback;
    if (UI.SLOT[x.k]) {
      if (w[x.k].includes(x.n)) return `${x.n} is already in.`;
      if (w[x.k].length < 3) { w[x.k].push(x.n); return ""; }
      const backup = x.k === "F" ? state.backup : state.spare[x.k];
      if (!backup.includes(x.n)) backup.push(x.n);
      return `${x.n} added as a backup ${x.k === "F" ? "Warframe" : "weapon"}.`;
    }
    if (x.k === "mod") { if (w.mods.includes(x.n)) return ""; if (w.mods.length > 3) return `Four restrictions are active already, ${x.n} was not added.`; w.mods.push(x.n); return ""; }
    if (x.k === "mis") { const m = w.missions.find(m => !m.n); if (!m) return `All three missions are set, ${x.n} was not added.`; m.n = x.n; return ""; }
    const last = [...w.missions].reverse().find(m => m.n);
    if (x.k === "dev") { const m = w.missions.find(m => m.n === x.z && !m.dev) || (x.z === "*" && last); if (!m) return `${x.n}: add the mission${x.z === "*" ? "" : " " + x.z} first.`; m.dev = x.n; return ""; }
    if (!last) return `${x.n}: add the mission first.`;
    if (last.risks.includes(x.n)) return "";
    const i = last.risks.indexOf(""); if (i < 0) return `${last.n} already has two risks.`; last.risks[i] = x.n; return "";
  }
  function renderSuggestions() {
    const q = engine.norm($("quick").value.split(/[,;\n]/).pop());
    let l = q.length < 2 ? [] : unique(TERMS.filter(x => inMode(x) && engine.norm(x.v).includes(q)).sort((a, b) => engine.norm(b.n).startsWith(q) - engine.norm(a.n).startsWith(q) || a.n.length - b.n.length)).slice(0, 6);
    $("suggestions").innerHTML = UI.Suggestions(l.map(x => ({ ...x, label: LABEL[x.k] })));
  }

  // ---------- Runs in and out ----------
  function importRuns(text) {
    const l = (() => { const j = JSON.parse(text.slice(text.search(/[[{]/), Math.max(text.lastIndexOf("]"), text.lastIndexOf("}")) + 1)); return Array.isArray(j) ? j : j.runs; })();
    if (!Array.isArray(l)) throw Error("no list");
    const id = c => [c.m, c.d, c.f, c.P, c.S, c.M].map(x => x || "").join("|"), seen = new Set([...RUNS.runs, ...state.addedRuns].map(id)), unknown = new Set(); let n = 0;
    for (const c of l) {
      if (!c || !/^E[TD]A$/.test(c.m) || !/^\d{4}-\d\d-\d\d$/.test(c.d)) continue;
      const s = { m: c.m, d: c.d, p: Math.abs(parseInt(c.p)) || 0, e: /^[ghf]$/.test(c.e) ? c.e : "g" };
      for (const [k, slot] of [["f", "F"], ["P", "P"], ["S", "S"], ["M", "M"]]) if (c[k]) engine.family(c[k], slot) ? s[k] = String(c[k]) : unknown.add(String(c[k]));
      for (const [k, slot] of [["of", "F"], ["oP", "P"], ["oS", "S"], ["oM", "M"]]) if (Array.isArray(c[k])) { const g = c[k].filter(x => engine.family(x, slot) || (unknown.add(String(x)), false)).map(String); if (g.length) s[k] = g; }
      if (Array.isArray(c.r)) s.r = c.r.filter(x => RULES.mods.some(m => m.n === x));
      if (c.flex) s.flex = 1; if (c.solo) s.solo = 1; if (Number.isInteger(c.pt) && c.pt > 0 && c.pt < 38) s.pt = c.pt;
      for (const k of ["skip", "note"]) if (c[k]) s[k] = String(c[k]).slice(0, 160);
      if (c.u && UI.siteOf(String(c.u))) s.u = String(c.u);
      if ((s.f || s.P || s.S || s.M || s.of) && !seen.has(id(s))) { state.addedRuns.push(s); seen.add(id(s)); n++; }
    }
    return `${n} new ${n === 1 ? "run" : "runs"} imported.` + (unknown.size ? ` Unknown names left out: ${[...unknown].join(", ")}` : "");
  }
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, "0")).join("-"); };
  function ownRun(e) { // the interface for saving feedback, a backend could hook in here
    const w = week(), c = { m: state.mode, d: today(), p: 0, of: w.F, oP: w.P, oS: w.S, oM: w.M, r: result.mods, pt: result.points, e, own: 1 };
    if (result.frame) c.f = result.frame.n; if (result.skip.some(x => x.s === "F")) c.flex = 1; if (state.solo) c.solo = 1;
    for (const s of "PSM") if (result.weapons[s] && !result.weapons[s].free) c[s] = result.weapons[s].n;
    const skipped = result.skip.filter(x => x.m).map(x => x.m).join(", "); if (skipped) c.skip = skipped;
    return c;
  }
  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); $("data-message").textContent = done; }
    catch (e) { $("json").value = text; $("json").select(); $("data-message").textContent = "Copying did not work automatically. The text is selected in the field."; }
  }

  // ---------- Actions ----------
  const edited = () => { const w = week(); delete w.sample; delete w.feedback; };
  const actions = {
    setMode: d => { undo = null; weeklyReq++; weeklyBusy = false; weeklyNote = ""; $("message").textContent = ""; update(() => { state.mode = d.arg; }); renderSuggestions(); },
    setTheme: d => update(() => { state.theme = d.arg; }),
    setGoal: d => update(() => { state.goal = +d.arg; }),
    setSolo: d => update(() => { state.solo = +d.arg; }),
    toggleGuide: () => {
      const opening = state.guideClosed;
      if (opening && view() === "result") location.hash = "#input";
      update(() => { state.guideClosed = !state.guideClosed; });
      if (opening) { $("input-panel").scrollTop = 0; scrollTo(0, 0); }
    },
    closeGuide: () => update(() => { state.guideClosed = true; }),
    toggleTerm: d => { const k = "term:" + d.arg; open.has(k) ? open.delete(k) : open.add(k); render(); },
    jumpBackup: () => { const el = $("backup-frames"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); },
    newWeek: () => { undo = week(); weeklyNote = ""; $("message").textContent = ""; update(() => { state[state.mode] = emptyWeek(); }); },
    undo: () => { weeklyNote = ""; update(() => { state[state.mode] = undo; undo = null; }); },
    loadWeek: async () => {
      if (weeklyBusy || !Weekly) return;
      const mode = state.mode, req = ++weeklyReq;
      weeklyBusy = true; weeklyNote = ""; render();
      try {
        const res = await fetch(Weekly.URL, { cache: "no-cache", credentials: "omit" });
        if (!res.ok) throw new Error();
        const parsed = Weekly.parse(await res.json(), RULES), entry = parsed[mode], now = Date.now();
        if (req !== weeklyReq || state.mode !== mode) return;
        if (!Weekly.valid(entry, now)) {
          weeklyBusy = false;
          weeklyNote = entry && entry.expiry && Date.parse(entry.expiry) <= now
            ? `This week’s ${mode} data has expired. Nothing changed.`
            : `No current ${mode} week available. Nothing changed.`;
          render();
          return;
        }
        const prev = week(), fromSample = Boolean(prev.sample);
        undo = prev;
        weeklyBusy = false;
        open.delete("missions-edit");
        const mCount = entry.missions.filter(m => m.n).length, rCount = entry.mods.length;
        weeklyNote = `Loaded ${mCount} ${mCount === 1 ? "mission" : "missions"} and ${rCount} ${rCount === 1 ? "restriction" : "restrictions"} for ${mode}, valid until ${UI.date(entry.expiry.slice(0, 10))}.`
          + (fromSample ? " Now add the Warframes and weapons the game offers." : "")
          + (entry.unknown.length ? ` Not recognized: ${entry.unknown.join(", ")}.` : "");
        update(() => {
          state[mode] = fromSample
            ? { ...emptyWeek(), missions: entry.missions, mods: entry.mods }
            : {
                F: [...prev.F], P: [...prev.P], S: [...prev.S], M: [...prev.M],
                buffs: { ...emptyBuffs(), ...(prev.buffs || {}) },
                missions: entry.missions, mods: entry.mods
              };
        });
      } catch (e) {
        if (req !== weeklyReq) return;
        weeklyBusy = false;
        weeklyNote = "Could not reach warframestat.us. Nothing changed.";
        render();
      }
    },
    quickAdd: () => {
      const messages = [], unknown = []; undo = null;
      update(() => {
        for (const part of $("quick").value.split(/[,;\n]+/).map(s => s.replace(/^\s*(warframes?|frames?|primary|primaries|secondary|secondaries|melee|missions?|restrictions?)\s*:\s*/i, "").trim()).filter(Boolean)) {
          const x = recognize(part); x ? messages.push(addTerm(x)) : unknown.push(part);
        }
      });
      $("quick").value = unknown.join(", ");
      if (unknown.length) messages.push("Not recognized: " + unknown.join(", "));
      $("message").textContent = messages.filter(Boolean).join(" "); renderSuggestions();
    },
    addTerm: d => {
      const x = TERMS.find(x => x.k === d.arg && x.n === d.name && inMode(x)), t = $("quick").value; undo = null;
      $("quick").value = t.slice(0, Math.max(t.lastIndexOf(","), t.lastIndexOf(";"), t.lastIndexOf("\n")) + 1);
      update(() => { $("message").textContent = addTerm(x) || `${x.n} added.`; }); renderSuggestions(); $("quick").focus();
    },
    setState: d => update(() => { if (state.owned[d.arg] === d.state) delete state.owned[d.arg]; else state.owned[d.arg] = d.state; delete week().feedback; }),
    removeItem: d => update(() => { const l = d.arg === "X" ? state.backup : d.arg[0] === "X" ? state.spare[d.arg[1]] : week()[d.arg]; l.splice(l.indexOf(d.name), 1); if (d.arg[0] !== "X") edited(); }),
    removeLink: d => update(() => {
      const l = state.links && state.links[d.arg]; if (!Array.isArray(l)) return;
      l.splice(+d.index, 1); if (!l.length) delete state.links[d.arg];
    }),
    toggleMod: d => {
      const l = week().mods;
      if (!l.includes(d.arg) && l.length > 3) { $("message").textContent = "Four restrictions are active already. Remove one first."; return; }
      update(() => { l.includes(d.arg) ? l.splice(l.indexOf(d.arg), 1) : l.push(d.arg); edited(); });
    },
    setFeedback: d => update(() => {
      const w = week(), off = w.feedback === d.arg;
      if (!w.sample) { if (w.feedback) state.ownRuns.pop(); if (!off) state.ownRuns.push(ownRun(d.arg)); rebuildEngine(); }
      if (off) delete w.feedback; else w.feedback = d.arg;
    }),
    deleteRun: d => update(() => { state.ownRuns.splice(+d.arg, 1); for (const m of ["EDA", "ETA"]) delete state[m].feedback; rebuildEngine(); }),
    copyPrompt: () => copy(PROMPT, "Prompt copied."),
    exportRuns: () => { const l = [...state.addedRuns, ...state.ownRuns].map(({ own, ...c }) => c); copy(JSON.stringify({ runs: l }), `${l.length} ${l.length === 1 ? "run" : "runs"} copied.`); },
    importRuns: () => {
      try { const text = importRuns($("json").value); $("json").value = ""; rebuildEngine(); update(); $("data-message").textContent = text; }
      catch (e) { $("data-message").textContent = "This is not valid JSON with a list called “runs”."; }
    }
  };

  // ---------- Events ----------
  document.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b) actions[b.dataset.act](b.dataset); });
  document.addEventListener("submit", e => {
    const f = e.target.closest("form.link-form"); if (!f) return;
    e.preventDefault();
    const u = UI.parseHttps(f.elements.u.value), err = f.querySelector(".link-error");
    if (!u) { if (err) err.textContent = "Enter a link starting with https://."; f.elements.u.focus(); return; }
    const key = f.dataset.linkKey, t = f.elements.t.value.trim().slice(0, 120);
    open.delete(f.dataset.openKey);
    update(() => {
      if (!state.links) state.links = {};
      (state.links[key] = state.links[key] || []).push(t ? { u, t } : { u });
    });
  });
  document.addEventListener("change", e => {
    const b = e.target.id.match(/^buff-([FPSM])$/);
    if (b) {
      update(() => {
        const w = week();
        if (!w.buffs) w.buffs = emptyBuffs();
        w.buffs[b[1]] = e.target.value;
        edited();
      });
      return;
    }
    const t = e.target.id.match(/^m(\d)-(n|dev|risk)(\d?)$/); if (!t) return;
    update(() => {
      const m = week().missions[t[1]], v = e.target.value;
      if (t[2] === "risk") m.risks[t[3]] = v; else m[t[2]] = v;
      if (t[2] === "n" && m.dev && !helpers().deviationsFor(m.n).includes(m.dev)) m.dev = "";
      edited();
    });
  });
  document.addEventListener("toggle", e => { const k = e.target.dataset && e.target.dataset.open; if (k) e.target.open ? open.add(k) : open.delete(k); }, true);
  document.addEventListener("error", e => {
    if (!e.target.matches || !e.target.matches(".art img")) return;
    const src = e.target.currentSrc || e.target.src;
    if (src && "caches" in window) caches.open("archimedea-advisor-img-v1").then(c => c.delete(src)).catch(() => {});
    e.target.remove();
  }, true);
  $("quick").addEventListener("input", renderSuggestions);
  $("quick").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); actions.quickAdd(); } });
  addEventListener("hashchange", () => { render(); scrollTo(0, 0); });

  function start(d) {
    const saved = (d && d.state) || load();
    if (saved) {
      state = { ...initial(), ...saved };
      if (saved.guideClosed === undefined) state.guideClosed = true;
    }
    for (const m of ["EDA", "ETA"]) if (state[m]) state[m].buffs = { ...emptyBuffs(), ...(state[m].buffs || {}) };
    state.spare = { ...emptySpare(), ...(state.spare || {}) };
    const cleanLinks = {};
    if (state.links && typeof state.links === "object") {
      for (const [k, list] of Object.entries(state.links)) {
        if (!Array.isArray(list)) continue;
        const ok = list.map(l => { const u = l && UI.parseHttps(l.u); if (!u) return null; const t = typeof l.t === "string" ? l.t.trim().slice(0, 120) : ""; return t ? { u, t } : { u }; }).filter(Boolean);
        if (ok.length) cleanLinks[k] = ok;
      }
    }
    state.links = cleanLinks;
    rebuildEngine(); update();
  }
  const hot = window.claude && window.claude.hot; // keeps the state when the artifact reloads with a new version
  if (hot && hot.snapshot) hot.snapshot(() => ({ state }));
  if (hot && hot.ready) hot.ready(start); else start();
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
}
