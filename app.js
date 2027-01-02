/*
  WHAT THIS FILE IS FOR
  This file is the "controller" of the app. It holds everything you have entered (this week's items,
  missions, restrictions, buffs, what you own, your backup items, build links and your own past runs),
  saves it in your browser, reacts to every click or key press, asks engine.js for a new recommendation,
  and tells components.js to redraw the screen.

  WHEN IT RUNS
  In the browser, once when index.html finishes loading. After that it stays active and reacts whenever
  you click a button, type in the quick-entry box, change a dropdown, or switch between Input and Result.

  WHAT GOES IN
  - The data files in data/ (RULES, ITEMS, RUNS, PROMPT, HELP)
  - The scoring brain (Engine from engine.js), the weekly loader (Weekly from weekly.js), and the screen
    builders (UI from components.js)
  - Saved data from your browser's localStorage (if you visited before)
  - Your clicks, typing and selections

  WHAT COMES OUT
  - Updated HTML on the page (via UI.* functions in components.js)
  - Your saved data written back to localStorage under the key "archimedea-advisor-1"
  - Optional requests to warframestat.us when you click "Load this week"
*/
{
  const { RULES, ITEMS, RUNS, HELP, Engine, UI } = window;
  // Short helper to find one element on the page by its HTML id, for example $("quick").
  const $ = id => document.getElementById(id);
  // Loads optional scripts (weekly.js, scan.js, data/prompt.js) on demand so startup stays small and works on file:// too.
  const loadedScripts = new Map();
  function loadScript(src) {
    if (loadedScripts.has(src)) return loadedScripts.get(src);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => {
        loadedScripts.delete(src);
        reject(new Error(`Could not load ${src}`));
      };
      document.head.appendChild(script);
    });
    loadedScripts.set(src, promise);
    return promise;
  }
  // Storage keys in the browser. OLD_KEY is from the earlier German version so old saved data still loads.
  const KEY = "archimedea-advisor-1";
  const OLD_KEY = "archimedea-berater-1";
  // Where "Send anonymously" sends a run (see server/worker.js). The server only accepts the real page of the app.
  const RUNS_URL = "https://runs.archimedea.workers.dev/runs";
  const LIVE_SITE = "https://notreliance.github.io";

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 1: Empty templates and the starting state.
  // These small functions build fresh, blank data objects so that starting a new week or opening the app
  // for the first time always has the exact shape the rest of the code expects.
  // ---------------------------------------------------------------------------------------------------------

  // No weekly buffs chosen yet (one entry per slot: Frame, Primary, Secondary, Melee).
  const emptyBuffs = () => ({ F: "", P: "", S: "", M: "" });
  // Backup weapons kept from week to week, just like backup Warframes (state.backup).
  const emptySpare = () => ({ P: [], S: [], M: [] });
  // A blank week with no items, no buffs, no restrictions and three empty mission cards.
  const emptyWeek = () => ({
    F: [],
    P: [],
    S: [],
    M: [],
    buffs: emptyBuffs(),
    mods: [],
    missions: [0, 1, 2].map(() => ({ n: "", dev: "", risks: ["", ""] }))
  });

  // A ready-made example week for first-time visitors, so the app shows a working recommendation right away.
  // "sample: 1" marks it as an example. As soon as you enter something of your own, startOwn() clears it.
  const sampleWeek = () => ({
    F: ["Saryn", "Koumei", "Excalibur"],
    P: ["Cernos", "Latron", "Grinlok"],
    S: ["Nukor", "Afuris", "Zakti"],
    M: ["Galatine", "Tekko", "Sydon"],
    buffs: emptyBuffs(),
    mods: ["Hypersensitive", "Framecurse Syndrome", "Dropped Guard", "Untreatable"],
    missions: [
      { n: "Mirror Defense", dev: "Glyph Trap", risks: ["Hostile Regeneration", "Vampyric Liminus"] },
      { n: "Disruption", dev: "Double Demolishers", risks: ["Eximus Reinforcements", "Bold Venture"] },
      { n: "Assassination (Fragmented)", dev: "Angelic Cohort", risks: ["Postmortal Surges", "Fortified Foes"] }
    ],
    sample: 1
  });

  // The complete starting state for a brand-new user (EDA starts with the sample week, ETA starts blank).
  const initial = () => ({
    mode: "EDA",
    theme: "dark",
    goal: 34,
    solo: 0,
    guideClosed: false,
    backup: [],
    spare: emptySpare(),
    owned: {},
    links: {},
    ownRuns: [],
    addedRuns: [],
    withdraw: [],
    EDA: sampleWeek(),
    ETA: emptyWeek()
  });

  // Live working variables in memory (not all of them are saved to the browser):
  // - state: everything that IS saved (see initial() above)
  // - engine: the scoring tool built by Engine(...)
  // - result: the latest answer from engine.recommend(...)
  // - undo / undoOwned: snapshots right after "New week", "Load this week" or screenshot apply, so Undo restores them
  // - weeklyBusy / weeklyNote / weeklyReq: tracks the "Load this week" download so stale answers are ignored
  // - scan / scanReq: holds the temporary screenshot preview (never saved until "Use these items" is pressed)
  // - sending / sendNote: true while a run is on its way to the server, and the message if that did not work
  // - open: remembers which expandable <details> boxes and "?" help boxes are currently open
  let state = initial();
  let engine;
  let result;
  let undo = null;
  let copyNameTimer = 0;
  let undoOwned = null;
  let weeklyBusy = false;
  let weeklyNote = "";
  let weeklyReq = 0;
  let scan = null;
  let scanReq = 0;
  let sending = false;
  let sendNote = "";
  let resultTab = "play";
  const open = new Set();
  // Shortcut for the currently active mode's week (either state.EDA or state.ETA).
  const week = () => state[state.mode];
  const isNarrow = () => Boolean(window.matchMedia && !window.matchMedia("(min-width: 1000px)").matches);
  const isFolded = key => Boolean(state.folded && state.folded[key] === true);

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 2: Saving and loading in the browser (persistence).
  // This code stores your data in localStorage (the browser's built-in notebook for this site), so your
  // owned items, backup frames and current week are still there when you come back tomorrow.
  // ---------------------------------------------------------------------------------------------------------

  // Converts data saved by the earlier German version ("archimedea-berater-1") into the current English keys,
  // so longtime users do not lose their owned items or saved runs.
  function migrate(oldData) {
    const rename = name => name.replace("(Primär)", "(Primary)").replace("(Sekundär)", "(Secondary)");
    const renameList = list => (list || []).map(rename);
    const convertRun = raw => {
      const { weg, x, eigen, e, ...rest } = raw;
      const run = { ...rest, e: e === "z" ? "h" : e };
      for (const slot of ["P", "S", "M"]) if (run[slot]) run[slot] = rename(run[slot]);
      for (const key of ["oP", "oS", "oM"]) if (run[key]) run[key] = renameList(run[key]);
      if (weg) run.skip = weg;
      if (x) run.note = x;
      if (eigen) run.own = 1;
      return run;
    };
    const convertWeek = w => ({
      F: w.F,
      P: renameList(w.P),
      S: renameList(w.S),
      M: w.M,
      buffs: emptyBuffs(),
      mods: w.mods,
      missions: w.mis.map(m => ({ n: m.n, dev: m.a, risks: m.r }))
    });
    return {
      ...initial(),
      mode: oldData.modus,
      goal: oldData.ziel,
      solo: oldData.solo,
      backup: oldData.X || [],
      owned: Object.fromEntries(
        Object.entries(oldData.bestand || {}).map(([key, value]) => [rename(key), value])
      ),
      ownRuns: (oldData.eigene || []).map(convertRun),
      addedRuns: (oldData.extra || []).map(convertRun),
      EDA: oldData.EDA.bsp ? sampleWeek() : convertWeek(oldData.EDA),
      ETA: convertWeek(oldData.ETA)
    };
  }

  // Reads saved data from the browser. Checks the current key first, then falls back to the old German key.
  // If storage is blocked (for example in strict private browsing), returns null so the app starts cleanly.
  function load() {
    try {
      const current = JSON.parse(localStorage.getItem(KEY));
      if (current) return current;
      const old = JSON.parse(localStorage.getItem(OLD_KEY));
      if (old) return migrate(old);
    } catch (e) {
      /* storage blocked or unreadable: start with the sample */
    }
    return null;
  }

  // Writes the current state into the browser. Fails quietly if storage is blocked, so the app still works.
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      /* works without storage */
    }
  };

  // Builds a fresh scoring engine from the built-in forum runs plus any runs you imported or recorded yourself.
  // Called at startup and whenever you add or delete a run.
  const rebuildEngine = () => {
    engine = Engine(ITEMS, RULES, [...RUNS.runs, ...state.addedRuns, ...state.ownRuns]);
  };

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 3: Lookups passed to the screen builders.
  // components.js cannot read app.js variables directly. helpers() bundles everything it needs for this mode
  // (like the list of valid missions, deviations and risks) into one plain object.
  // ---------------------------------------------------------------------------------------------------------

  // Checks whether a rule applies to the currently selected mode ("*" means both EDA and ETA).
  const inMode = item => !item.m || item.m === "*" || item.m === state.mode;

  // Builds the helper bundle for components.js: current week, mode-specific mission/deviation/risk lists,
  // open panels, weekly loader status, and "todo" (what is still missing to finish entering the week).
  const helpers = () => ({
    engine,
    rules: RULES,
    help: HELP,
    source: RUNS.source,
    week: week(),
    taken: result.empty ? null : taken(),
    share: shareState(),
    canUndo: Boolean(undo),
    weeklyBusy,
    weeklyNote,
    resultTab,
    narrow: isNarrow(),
    isFolded,
    isOpen: key => open.has(key),
    missionNames: [...new Set(RULES.missions.filter(inMode).map(m => m.n))],
    deviationsFor: missionName => RULES.deviations
      .filter(d => inMode(d) && (d.z === "*" || !missionName || d.z === missionName))
      .map(d => d.n),
    riskNames: RULES.risks.filter(inMode).map(r => r.n),
    frameNames: ITEMS.frames.map(frame => frame.n).sort((a, b) => a.localeCompare(b)),
    scanMatches: (slot, query) => scanMatches(slot, query),
    todo: [
      ...(result.open || []).map(slot => UI.SLOT[slot]),
      ...(week().mods.length < 4
        ? [`${4 - week().mods.length} ${week().mods.length === 3 ? "restriction" : "restrictions"}`]
        : [])
    ]
  });

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 4: Recompute, save and redraw the screen.
  // Every change in the app goes through update(), so the score, the saved data and the screen never drift
  // out of sync.
  // ---------------------------------------------------------------------------------------------------------

  // Hands this week's items, backups, buffs, restrictions, mission conditions, owned states, goal and solo
  // setting to engine.recommend() and stores the new recommendation in "result".
  function compute() {
    const w = week();
    result = engine.recommend({
      F: w.F,
      P: w.P,
      S: w.S,
      M: w.M,
      X: state.backup,
      spare: state.spare,
      buffs: w.buffs,
      mods: w.mods,
      conditions: w.missions.flatMap(m => [m.dev, ...m.risks]).filter(Boolean),
      owned: state.owned,
      goal: state.goal,
      solo: state.solo
    });
  }

  // The single doorway for state changes: apply the change, recalculate, save to browser, redraw screen.
  function update(change, opts) {
    change && change();
    compute();
    save();
    render(opts);
  }

  // On phones, the URL hash (#result vs anything else) switches between the Input view and the Result view.
  const view = () => (location.hash === "#result" ? "result" : "input");

  // Helpers for moving keyboard focus cleanly after a redraw without scrolling the page unexpectedly.
  const isVisible = el => Boolean(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
  const focusEl = (el, scroll = false) => {
    if (el && el !== document.activeElement) el.focus({ preventScroll: !scroll });
  };
  const focusFirst = (selectors, scroll = false) => {
    for (const sel of selectors) {
      const match = [...document.querySelectorAll(sel)].find(isVisible);
      if (match) {
        focusEl(match, scroll);
        return true;
      }
    }
    return false;
  };

  // Cache of the last HTML written into each container, so unchanged parts of the page are not rebuilt on every tap.
  const lastHtml = Object.create(null);
  let lastThemeKey = "";
  function setHTML(id, html) {
    if (lastHtml[id] === html) return;
    const el = $(id);
    if (!el) return;
    lastHtml[id] = html;
    el.innerHTML = html;
  }

  // Switches the mobile Result tab ("play" or "why") in place without rebuilding the DOM or moving scroll position.
  function showResultTab(tab, moveFocus = false) {
    const next = tab === "why" ? "why" : "play";
    if (resultTab === next && !moveFocus) return;
    resultTab = next;
    document.body.dataset.resultTab = next;
    for (const name of ["play", "why"]) {
      const btn = $("tab-" + name);
      if (!btn) continue;
      const on = name === next;
      btn.setAttribute("aria-selected", String(on));
      btn.tabIndex = on ? 0 : -1;
      if (on && moveFocus) focusEl(btn);
    }
    lastHtml["result-panel"] = null;
  }

  // Ensures the tab containing a target element on the Result panel is active (for cross-tab jumps).
  function revealResultTarget(el) {
    if (!el || !el.closest) return;
    if (el.closest("#result-why")) showResultTab("why");
    else if (el.closest("#result-play")) showResultTab("play");
  }

  // Redraws every dynamic area of index.html from the current state and result.
  // Before replacing HTML, it remembers which button or input had keyboard focus and restores focus afterwards,
  // so keyboard users do not lose their place when clicking a toggle.
  function render(opts) {
    const active = document.activeElement;
    let restoreSelector = null;
    let activeAct = "";
    if (active && active !== document.body) {
      if (active.id) {
        restoreSelector = "#" + CSS.escape(active.id);
      } else if (active.dataset.act) {
        activeAct = active.dataset.act;
        restoreSelector = `[data-act="${CSS.escape(activeAct)}"]`
          + (active.dataset.arg !== undefined ? `[data-arg="${CSS.escape(active.dataset.arg)}"]` : "")
          + (active.dataset.state ? `[data-state="${CSS.escape(active.dataset.state)}"]` : "")
          + (active.dataset.name ? `[data-name="${CSS.escape(active.dataset.name)}"]` : "")
          + (active.dataset.index !== undefined ? `[data-index="${CSS.escape(active.dataset.index)}"]` : "");
      }
    }

    const h = helpers();
    // Set data attributes on <body> so styles.css applies the right colors (EDA/ETA, dark/light) and mobile view.
    Object.assign(document.body.dataset, { mode: state.mode, theme: state.theme, view: view(), resultTab });
    // Keep the mobile browser's top address-bar color matched to the current theme background (only when mode/theme changes).
    const themeKey = state.mode + ":" + state.theme;
    if (themeKey !== lastThemeKey) {
      lastThemeKey = themeKey;
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.content = getComputedStyle(document.body).getPropertyValue("--bg").trim() || "#07151b";
      }
    }

    setHTML("header", UI.Header(state));
    setHTML("run-settings", UI.GuidePanel(state, h) + UI.MissionPanel(state, h));
    setHTML("week-options", UI.TargetSelector(state, h) + UI.WeekNotice(state, h));
    const scanBtn = $("scan-btn");
    if (scanBtn) scanBtn.disabled = Boolean(scan && scan.busy);
    setHTML("scan-preview", UI.ScanPreview(state, scan, h));
    if (opts && opts.stateKey) {
      // Fast path for item state taps (Built / No build / Don't own): toggle buttons in place instead of rebuilding all equipment rows.
      const code = state.owned[opts.stateKey];
      for (const btn of document.querySelectorAll(`[data-act="setState"][data-arg="${CSS.escape(opts.stateKey)}"]`)) {
        btn.setAttribute("aria-pressed", String(btn.dataset.state === code));
        const item = btn.closest(".item");
        if (item) item.classList.toggle("missing", code === "x");
      }
      lastHtml.equipment = null;
    } else {
      setHTML("equipment", UI.Equipment(state, h));
    }
    setHTML("restrictions", UI.RestrictionPanel(state, h));
    const resultVisible = view() === "result" || !window.matchMedia || window.matchMedia("(min-width: 1000px)").matches;
    if (resultVisible || !lastHtml["result-panel"]) setHTML("result-panel", UI.ResultPanel(state, result, h));
    setHTML("contact", UI.Contact());
    setHTML("bottom-bar", UI.MobileBottomBar(result, view()));
    setHTML("own-runs", UI.OwnRuns(state));
    const sentIn = RUNS.runs.filter(run => run.a).length;
    setHTML("method", `Based on ${RUNS.runs.length - sentIn + state.addedRuns.length} runs from the `
      + `<a href="${UI.esc(RUNS.source)}">forum thread “Your EDA/ETA Experience this week?”</a> `
      + `${sentIn ? `and ${sentIn} sent in by players of this app ` : ""}(updated ${UI.esc(UI.date(RUNS.updated))}). The score counts how often an item was picked when it `
      + `was offered and how the run went. A few regular posters supply many of the runs, which is why Ivara `
      + `and Frost rank high. Which Warframes fit which restrictions is derived from ability texts. The weights `
      + `are set by hand, not measured, and live in data/rules.js. Damage is not calculated. `
      + `Weapon play time shares of Mastery Rank 20 to 30 players come from `
      + `<a href="https://www.warframe.com/en/community/stats">Digital Extremes’ annual statistics</a>. `
      + `Restrictions and missions: <a href="https://wiki.warframe.com/w/Temporal_Archimedea">Warframe Wiki</a>. `
      + `Items and images: <a href="https://github.com/WFCD/warframe-items">WFCD</a>. Game images © Digital Extremes. `
      + `Fan project, not affiliated with Digital Extremes.`);
    // Hidden live region for screen readers: announces the new recommended loadout and points total.
    const liveText = result.empty ? "" : `${UI.names(result).join(", ")}, ${result.points} of 37`;
    if ($("live").textContent !== liveText) $("live").textContent = liveText;

    if (restoreSelector && (!document.contains(active) || !isVisible(active))) {
      const target = [...document.querySelectorAll(restoreSelector)].find(isVisible);
      if (target) {
        focusEl(target);
      } else if (activeAct === "setTheme") {
        // On narrow phones the active theme button is hidden, so move focus to the newly visible theme button.
        focusFirst(['[data-act="setTheme"]']);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 5: Quick entry (typing names with typo tolerance and autocomplete).
  // Lets you paste or type a comma-separated list like "Saryn, Latron, Dropped Guard" into one box.
  // The app figures out whether each word is a Warframe, weapon, restriction, mission, deviation or risk,
  // even if you make a small typo (like "Droped Guard") or type a variant name (like "Kuva Nukor").
  // ---------------------------------------------------------------------------------------------------------

  // Human-readable category badges shown next to autocomplete suggestions.
  const LABEL = { ...UI.SLOT, mod: "Restriction", mis: "Mission", dev: "Deviation", risk: "Risk" };

  // Master search list combining every Warframe (and variant), weapon (and variant), restriction, mission,
  // deviation and risk. Each entry has: v (searchable spelling), n (family/canonical name), k (category).
  const TERMS = [
    ...ITEMS.frames.flatMap(f => [...new Set([f.n, ...f.v])].map(v => ({ v, n: f.n, k: "F" }))),
    ...ITEMS.weapons.flatMap(w => [...new Set([w.n, ...w.v])].map(v => ({ v, n: w.n, k: w.s }))),
    ...RULES.mods.map(m => ({ v: m.n, n: m.n, k: "mod" })),
    ...[...new Map(RULES.missions.map(m => [m.m + m.n, { v: m.n, n: m.n, k: "mis", m: m.m }])).values()],
    ...RULES.deviations.map(d => ({ v: d.n, n: d.n, k: "dev", m: d.m, z: d.z })),
    ...RULES.risks.map(r => ({ v: r.n, n: r.n, k: "risk", m: r.m }))
  ];

  // Counts how many single-letter edits (insert, delete or swap) turn word "a" into word "b"
  // (Levenshtein distance). Example: "saryn" -> "sarynn" has distance 1, so small typos are still recognized.
  function distance(a, b) {
    let prevRow = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) {
        row[j] = Math.min(
          prevRow[j] + 1,
          row[j - 1] + 1,
          prevRow[j - 1] + (a[i - 1] !== b[j - 1])
        );
      }
      prevRow = row;
    }
    return prevRow[b.length];
  }

  // Removes duplicate entries that point to the same category and canonical name (for example "Boltor" and
  // "Boltor Prime" both map to primary "Boltor").
  const unique = list => [...new Map(list.map(x => [x.k + x.n, x])).values()];

  // Matches one typed piece of text to a known term for the current mode:
  // 1. Exact match (ignoring case/spaces).
  // 2. Unique prefix match if at least 4 letters were typed (e.g. "kull" -> "Kullervo").
  // 3. Closest typo match (up to 1 typo for 4–7 letters, up to 2 typos for longer names).
  function recognize(text) {
    const query = engine.norm(text);
    const all = TERMS.filter(inMode);
    if (!query) return null;
    const exact = all.find(x => engine.norm(x.v) === query);
    if (exact) return exact;
    const starts = unique(all.filter(x => engine.norm(x.v).startsWith(query)));
    if (query.length > 3 && starts.length === 1) return starts[0];
    if (query.length < 4) return null;
    const nearest = all
      .map(x => ({ x, d: distance(query, engine.norm(x.v)) }))
      .sort((a, b) => a.d - b.d)[0];
    return nearest.d <= (query.length > 7 ? 2 : 1) ? nearest.x : null;
  }

  // Clears the starter example week before something of your own goes in, so that its missions and restrictions
  // can never end up in your week. Deleting single things from the example does not clear it: it stays marked
  // as an example until you enter something. Does nothing if this is already your own week.
  function startOwn() {
    if (!week().sample) return;
    state[state.mode] = emptyWeek();
    $("message").textContent = "The sample is cleared, this is your own week now.";
  }

  // Adds one recognized term into the right place in this week's data.
  // Returns "" if it went in quietly, or a short status message (for example when a 4th item goes into
  // Backup Warframes / Backup weapons, or when all 4 restrictions are already full).
  function addTerm(term) {
    startOwn();
    const w = week();
    delete w.feedback;
    if (UI.SLOT[term.k]) {
      if (w[term.k].includes(term.n)) return `${term.n} is already in.`;
      if (w[term.k].length < 3) {
        w[term.k].push(term.n);
        return "";
      }
      // Once a slot already has its 3 offered items, extra items go into your persistent backup list.
      const backup = term.k === "F" ? state.backup : state.spare[term.k];
      if (!backup.includes(term.n)) backup.push(term.n);
      return `${term.n} added as a backup ${term.k === "F" ? "Warframe" : "weapon"}.`;
    }
    if (term.k === "mod") {
      if (w.mods.includes(term.n)) return "";
      if (w.mods.length > 3) return `Four restrictions are active already, ${term.n} was not added.`;
      w.mods.push(term.n);
      return "";
    }
    if (term.k === "mis") {
      const slot = w.missions.find(m => !m.n);
      if (!slot) return `All three missions are set, ${term.n} was not added.`;
      slot.n = term.n;
      return "";
    }
    // Deviations and risks attach to the matching mission (or the last filled-in mission).
    const last = [...w.missions].reverse().find(m => m.n);
    if (term.k === "dev") {
      const mission = w.missions.find(m => m.n === term.z && !m.dev) || (term.z === "*" && last);
      if (!mission) return `${term.n}: add the mission${term.z === "*" ? "" : " " + term.z} first.`;
      mission.dev = term.n;
      return "";
    }
    if (!last) return `${term.n}: add the mission first.`;
    if (last.risks.includes(term.n)) return "";
    const emptyRisk = last.risks.indexOf("");
    if (emptyRisk < 0) return `${last.n} already has two risks.`;
    last.risks[emptyRisk] = term.n;
    return "";
  }

  // Updates the clickable suggestion chips below the quick-entry box based on the last word being typed.
  // Shows up to 6 matches (starting-with matches first, then shorter names) once at least 2 letters are typed.
  function renderSuggestions() {
    const query = engine.norm($("quick").value.split(/[,;\n]/).pop());
    const matches = query.length < 2
      ? []
      : unique(
        TERMS
          .filter(x => inMode(x) && engine.norm(x.v).includes(query))
          .sort((a, b) => (
            engine.norm(b.n).startsWith(query) - engine.norm(a.n).startsWith(query)
            || a.n.length - b.n.length
          ))
      ).slice(0, 6);
    $("suggestions").innerHTML = UI.Suggestions(matches.map(x => ({ ...x, label: LABEL[x.k] })));
  }

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 6: Importing, exporting and recording runs.
  // Lets you paste JSON runs produced by an AI using the prompt, export your own runs, or record how this
  // week's run went with one click ("Went well", "Rough", "Failed").
  // ---------------------------------------------------------------------------------------------------------

  // Reads pasted JSON text, validates every run against known items, restrictions and allowed link sites,
  // skips duplicates, and adds the valid new runs to state.addedRuns.
  function importRuns(text) {
    // Allow pasting text that has extra words before/after the JSON by slicing from the first { or [ to the last.
    const list = (() => {
      const startIdx = text.search(/[[{]/);
      const endIdx = Math.max(text.lastIndexOf("]"), text.lastIndexOf("}")) + 1;
      const parsed = JSON.parse(text.slice(startIdx, endIdx));
      return Array.isArray(parsed) ? parsed : parsed.runs;
    })();
    if (!Array.isArray(list)) throw Error("no list");

    const runId = r => [r.m, r.d, r.f, r.P, r.S, r.M].map(x => x || "").join("|");
    const seen = new Set([...RUNS.runs, ...state.addedRuns].map(runId));
    const unknown = new Set();
    let added = 0;

    for (const raw of list) {
      if (!raw || !/^E[TD]A$/.test(raw.m) || !/^\d{4}-\d\d-\d\d$/.test(raw.d)) continue;
      const clean = {
        m: raw.m,
        d: raw.d,
        p: Math.abs(parseInt(raw.p)) || 0,
        e: /^[ghf]$/.test(raw.e) ? raw.e : "g"
      };
      for (const [key, slot] of [["f", "F"], ["P", "P"], ["S", "S"], ["M", "M"]]) {
        if (raw[key]) {
          if (engine.family(raw[key], slot)) clean[key] = String(raw[key]);
          else unknown.add(String(raw[key]));
        }
      }
      for (const [key, slot] of [["of", "F"], ["oP", "P"], ["oS", "S"], ["oM", "M"]]) {
        if (Array.isArray(raw[key])) {
          const validItems = raw[key]
            .filter(item => engine.family(item, slot) || (unknown.add(String(item)), false))
            .map(String);
          if (validItems.length) clean[key] = validItems;
        }
      }
      if (Array.isArray(raw.r)) clean.r = raw.r.filter(x => RULES.mods.some(m => m.n === x));
      if (raw.flex) clean.flex = 1;
      if (raw.solo) clean.solo = 1;
      if (Number.isInteger(raw.pt) && raw.pt > 0 && raw.pt < 38) clean.pt = raw.pt;
      for (const key of ["skip", "note"]) if (raw[key]) clean[key] = String(raw[key]).slice(0, 160);
      if (raw.u && UI.siteOf(String(raw.u))) clean.u = String(raw.u);
      if ((clean.f || clean.P || clean.S || clean.M || clean.of) && !seen.has(runId(clean))) {
        state.addedRuns.push(clean);
        seen.add(runId(clean));
        added++;
      }
    }
    return `${added} new ${added === 1 ? "run" : "runs"} imported.`
      + (unknown.size ? ` Unknown names left out: ${[...unknown].join(", ")}` : "");
  }

  // Returns today's date as YYYY-MM-DD (for example "2026-12-30") using local time.
  const today = () => {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map(part => String(part).padStart(2, "0"))
      .join("-");
  };

  // The run you already saved for the current week, or undefined. Runs saved by an older version have no "id",
  // there the last run of this mode is the right one.
  function savedRun(mode = state.mode) {
    const w = state[mode];
    if (!w.feedback || w.sample) return undefined;
    if (w.run) return state.ownRuns.find(run => run.id === w.run);
    return [...state.ownRuns].reverse().find(run => run.m === mode);
  }

  // What you took this week: { F, P, S, M: item names, mods: restrictions you kept on, points }.
  // An empty name means "something else". Asked in this order: the run you saved, then what you picked in the card
  // "How did it go?", then the recommendation (that is only a guess until you save it).
  function taken() {
    const w = week();
    const run = savedRun();
    let choice;
    if (run) {
      const skipped = (run.skip || "").split(", ");
      choice = {
        F: run.f || "",
        P: run.P || "",
        S: run.S || "",
        M: run.M || "",
        mods: w.mods.filter(mod => (run.r || []).includes(mod) && !skipped.includes(mod))
      };
    } else if (w.taken) {
      choice = { ...w.taken, mods: [...w.taken.mods] };
    } else {
      choice = { F: result.frame ? result.frame.n : "", mods: [...(result.mods || [])] };
      for (const slot of "PSM") {
        const weapon = (result.weapons || {})[slot];
        choice[slot] = weapon && !weapon.free ? weapon.n : "";
      }
    }
    choice.points = pointsOf(choice);
    return choice;
  }

  // Everything that was not offered this week, and every restriction you switched off, costs 3 of the 37 points.
  function pointsOf(choice) {
    const w = week();
    const missed = [..."FPSM"].filter(slot => w[slot].length && !w[slot].includes(choice[slot])).length
      + w.mods.length - choice.mods.length;
    return 37 - 3 * missed;
  }

  // Packages what you took and your feedback ("g", "h" or "f") as a personal run (own: 1).
  // "old" is the run it replaces, if you change your mind: the number and the day stay the same.
  // This is the interface for saving feedback; a backend could hook in here.
  function ownRun(outcome, choice, old) {
    const w = week();
    const entry = {
      m: state.mode,
      d: old ? old.d : today(),
      p: 0,
      of: [...w.F],
      oP: [...w.P],
      oS: [...w.S],
      oM: [...w.M],
      r: [...w.mods],
      e: outcome,
      own: 1,
      id: (old && old.id) || Date.now()
    };
    for (const key of ["key", "sent"]) if (old && old[key]) entry[key] = old[key]; // see SECTION 6b
    if (outcome !== "f") entry.pt = pointsOf(choice); // a failed run did not get these points
    if (choice.F) entry.f = choice.F;
    if (choice.F && w.F.length && !w.F.includes(choice.F)) entry.flex = 1;
    if (state.solo) entry.solo = 1;
    for (const slot of "PSM") if (choice[slot]) entry[slot] = choice[slot];
    const skippedMods = w.mods.filter(mod => !choice.mods.includes(mod)).join(", ");
    if (skippedMods) entry.skip = skippedMods;
    return entry;
  }

  // Changes one thing in "what you took". Before you press an outcome button it is only remembered in the week,
  // afterwards the saved run is corrected.
  function changeTaken(change) {
    const w = week();
    const run = savedRun();
    const choice = taken();
    change(choice);
    if (run) {
      const entry = ownRun(w.feedback, choice, run);
      state.ownRuns[state.ownRuns.indexOf(run)] = entry;
      w.run = entry.id;
      rebuildEngine();
    } else {
      delete choice.points;
      w.taken = choice;
    }
  }

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 6b: Sending a run without a name.
  // Nothing leaves the device before you press "Send anonymously". Then exactly the fields below go to the server.
  // A sent run remembers two things: "key", a random code that lets only this browser change or withdraw the run,
  // and "sent", a copy of what was sent. If the two differ later, the card offers to send the change.
  // ---------------------------------------------------------------------------------------------------------
  const SENT_FIELDS = ["m", "of", "oP", "oS", "oM", "f", "P", "S", "M", "r", "skip", "solo", "e"];
  function outgoing(run) {
    const out = {};
    for (const field of SENT_FIELDS) {
      if (Array.isArray(run[field]) ? run[field].length : run[field]) out[field] = run[field];
    }
    // Runs of an older version left the restriction that was switched off out of "r".
    if (out.skip) out.r = [...new Set([...(out.r || []), ...out.skip.split(", ")])];
    return out;
  }

  // What the card "How did it go?" has to show about sending. null: there is no saved run to send.
  function shareState() {
    const run = result.empty ? undefined : savedRun();
    if (!run) return null;
    const data = outgoing(run);
    return {
      data,
      complete: Boolean(data.f && data.of), // the server needs to know which Warframes you could choose from
      online: location.origin === LIVE_SITE,
      sent: Boolean(run.sent),
      changed: Boolean(run.sent) && run.sent !== JSON.stringify(data),
      busy: sending,
      note: sendNote
    };
  }

  // Asks the server. Answer: "" if it worked, else the message for the user.
  async function askServer(method, body) {
    try {
      const response = await fetch(RUNS_URL, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        credentials: "omit",
        referrerPolicy: "origin"
      });
      if (response.ok) return "";
      const answer = await response.json();
      return String(answer.error || "").slice(0, 200) || "The server did not accept this.";
    } catch (e) {
      return "The server could not be reached. Nothing changed, please try again later.";
    }
  }

  // Remembers that a sent run was deleted here, so that it is withdrawn from the server too. The key is enough: the
  // run may have arrived although the answer got lost.
  const alsoWithdraw = run => {
    if (run && run.key) state.withdraw = [...(state.withdraw || []), run.key];
  };

  // Withdraws the runs that were deleted on this device. Without internet they stay on the list for the next time.
  async function withdrawDeleted() {
    if (location.origin !== LIVE_SITE) return;
    for (const key of [...(state.withdraw || [])]) {
      if (await askServer("DELETE", { key })) return;
      state.withdraw = state.withdraw.filter(other => other !== key);
      save();
    }
  }

  // Sends or withdraws the run of this week and shows how it went.
  async function shareRun(method) {
    const run = savedRun();
    if (!run || sending) return;
    if (!run.id) run.id = Date.now(); // a run of an older version has no number yet
    if (!run.key) run.key = crypto.randomUUID();
    const { id, key } = run;
    const data = outgoing(run);
    week().run = id;
    sending = true;
    sendNote = "";
    update();
    sendNote = await askServer(method, method === "POST" ? { key, run: data } : { key });
    sending = false;
    // The run may have been changed or deleted while the answer was on its way.
    const now = state.ownRuns.find(other => other.id === id);
    if (!sendNote && now) {
      if (method === "POST") now.sent = JSON.stringify(data);
      else for (const field of ["sent", "key"]) delete now[field];
    } else if (!now && method === "POST") {
      // Deleted in the meantime: withdraw it, even after an error. It may have arrived and only the answer got lost.
      alsoWithdraw({ key });
      withdrawDeleted();
    }
    update();
    // If focus was on the send/withdraw button (which became disabled or swapped), keep focus in the share panel.
    if (document.activeElement === document.body || (document.activeElement && document.activeElement.closest(".share"))) {
      focusFirst(method === "POST" ? ['[data-act="withdrawRun"]', '[data-act="sendRun"]'] : ['[data-act="sendRun"]', '[data-act="withdrawRun"]']);
    }
  }

  // Copies text to the clipboard. If the browser blocks clipboard access, puts the text into the JSON text
  // box and selects it so the user can press Ctrl+C / Cmd+C manually.
  async function copy(text, doneMessage) {
    try {
      await navigator.clipboard.writeText(text);
      $("data-message").textContent = doneMessage;
    } catch (e) {
      $("json").value = text;
      $("json").select();
      $("data-message").textContent = "Copying did not work automatically. The text is selected in the field.";
    }
  }

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 7: Button actions.
  // Every clickable control in components.js carries data-act="<name>". When you click it, the event listener
  // below looks up actions[name] and runs it.
  // ---------------------------------------------------------------------------------------------------------

  // Your feedback belongs to the week as it was. After a change by hand the button is no longer pressed, and
  // "what you took" starts again with the recommendation. A run that was saved before stays in "Your runs".
  const edited = () => {
    const w = week();
    delete w.feedback;
    delete w.run;
    delete w.taken;
  };

  const actions = {
    // Switch between EDA and ETA, cancelling any pending "Load this week" request and undo snapshot.
    setMode: d => {
      sendNote = "";
      undo = null;
      undoOwned = null;
      weeklyReq++;
      weeklyBusy = false;
      weeklyNote = "";
      resultTab = "play";
      $("message").textContent = "";
      update(() => { state.mode = d.arg; });
      renderSuggestions();
    },
    // Switch between Play and Why & Compare on narrow Result views.
    setResultTab: d => showResultTab(d.arg),
    // Fold or unfold "How to play" ("frame") or "Incarnon form" ("weapon") in place and remember on this device.
    toggleFold: d => {
      const key = d.arg;
      if (key !== "frame" && key !== "weapon") return;
      const nextFolded = !isFolded(key);
      if (nextFolded) {
        state.folded = { ...(state.folded || {}), [key]: true };
      } else if (state.folded) {
        delete state.folded[key];
        if (!Object.keys(state.folded).length) delete state.folded;
      }
      save();
      const btn = document.querySelector(`[data-act="toggleFold"][data-arg="${key}"]`);
      const body = $(key + "-tip-body");
      if (btn) btn.setAttribute("aria-expanded", String(!nextFolded));
      if (body) body.hidden = nextFolded;
      lastHtml["result-panel"] = null;
    },
    // Switch between dark and light theme.
    setTheme: d => update(() => { state.theme = d.arg; }),
    // Change the research point target (37, 34, 31 or 28).
    setGoal: d => update(() => { state.goal = +d.arg; }),
    // Toggle between Squad (0) and Solo (1).
    setSolo: d => update(() => { state.solo = +d.arg; }),
    // Open or close the newcomer "Getting started" guide; when opening on mobile, jump back to the Input tab.
    toggleGuide: () => {
      const opening = state.guideClosed;
      if (opening && view() === "result") location.hash = "#input";
      update(() => { state.guideClosed = !state.guideClosed; });
      if (opening) {
        $("input-panel").scrollTop = 0;
        scrollTo(0, 0);
      }
    },
    // Dismiss the newcomer guide ("Close") and return focus to the header "?" button.
    closeGuide: () => {
      update(() => { state.guideClosed = true; });
      focusFirst(['[data-act="toggleGuide"]']);
    },
    // Open or close one of the inline "?" help explanations without saving to localStorage.
    toggleTerm: d => {
      const key = "term:" + d.arg;
      if (open.has(key)) open.delete(key);
      else open.add(key);
      render();
    },
    // Scroll to the Backup Warframes section and move focus there (respecting reduced-motion preferences).
    jumpBackup: () => {
      const el = $("backup-frames");
      if (!el) return;
      const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      focusEl(el);
    },
    // Clear the current mode's week and keep a copy in "undo" so you can restore it with one click.
    newWeek: () => {
      undo = week();
      undoOwned = null;
      weeklyNote = "";
      resultTab = "play";
      $("message").textContent = "";
      update(() => { state[state.mode] = emptyWeek(); });
      focusFirst(['[data-act="undo"]', '[data-act="newWeek"]']);
    },
    // Restore the week saved before the last bulk action, plus only the item states that a screenshot set to "x"
    // (if they are still "x", so states set by hand afterwards are kept).
    undo: () => {
      weeklyNote = "";
      update(() => {
        state[state.mode] = undo;
        if (undoOwned) {
          for (const [key, prevState] of undoOwned) {
            if (state.owned[key] !== "x") continue;
            if (prevState === undefined) delete state.owned[key];
            else state.owned[key] = prevState;
          }
        }
        undo = null;
        undoOwned = null;
      });
      focusFirst(['[data-act="newWeek"]']);
    },
    // Download this week's missions, deviations, risks and restrictions from warframestat.us.
    // Replaces the sample week cleanly, or keeps your already-entered items and buffs if you edited the week.
    loadWeek: async () => {
      if (weeklyBusy) return;
      const mode = state.mode;
      const req = ++weeklyReq;
      weeklyBusy = true;
      weeklyNote = "";
      render();
      try {
        if (!window.Weekly) await loadScript("weekly.js");
        const Weekly = window.Weekly;
        if (!Weekly) throw new Error();
        const response = await fetch(Weekly.URL, { cache: "no-cache", credentials: "omit" });
        if (!response.ok) throw new Error();
        const parsed = Weekly.parse(await response.json(), RULES);
        const entry = parsed[mode];
        const now = Date.now();
        // Ignore the answer if the user switched modes or started another request while waiting.
        if (req !== weeklyReq || state.mode !== mode) return;
        if (!Weekly.valid(entry, now)) {
          weeklyBusy = false;
          weeklyNote = entry && entry.expiry && Date.parse(entry.expiry) <= now
            ? `This week’s ${mode} data has expired. Nothing changed.`
            : `No current ${mode} week available. Nothing changed.`;
          render();
          return;
        }
        const prev = week();
        const fromSample = Boolean(prev.sample);
        undo = prev;
        undoOwned = null;
        weeklyBusy = false;
        resultTab = "play";
        open.delete("missions-edit");
        const missionCount = entry.missions.filter(m => m.n).length;
        const modCount = entry.mods.length;
        weeklyNote = `Loaded ${missionCount} ${missionCount === 1 ? "mission" : "missions"} and `
          + `${modCount} ${modCount === 1 ? "restriction" : "restrictions"} for ${mode}, `
          + `valid until ${UI.date(entry.expiry.slice(0, 10))}.`
          + (fromSample ? " Now add the Warframes and weapons the game offers." : "")
          + (entry.unknown.length ? ` Not recognized: ${entry.unknown.join(", ")}.` : "");
        update(() => {
          state[mode] = fromSample
            ? { ...emptyWeek(), missions: entry.missions, mods: entry.mods }
            : {
              F: [...prev.F],
              P: [...prev.P],
              S: [...prev.S],
              M: [...prev.M],
              buffs: { ...emptyBuffs(), ...(prev.buffs || {}) },
              missions: entry.missions,
              mods: entry.mods
            };
        });
      } catch (e) {
        if (req !== weeklyReq) return;
        weeklyBusy = false;
        weeklyNote = "Could not reach warframestat.us. Nothing changed.";
        render();
      }
    },
    // Parse everything typed in the quick-entry box, add recognized items, and leave unknown words in the box
    // so you can fix typos without retyping the whole list.
    quickAdd: () => {
      const messages = [];
      const unknown = [];
      let addedCount = 0;
      undo = null;
      undoOwned = null;
      const prefixRe = /^\s*(warframes?|frames?|primary|primaries|secondary|secondaries|melee|missions?|restrictions?)\s*:\s*/i;
      update(() => {
        const parts = $("quick").value
          .split(/[,;\n]+/)
          .map(s => s.replace(prefixRe, "").trim())
          .filter(Boolean);
        for (const part of parts) {
          const term = recognize(part);
          if (term) {
            const note = addTerm(term);
            if (note) messages.push(note);
            else addedCount++;
          } else {
            unknown.push(part);
          }
        }
      });
      $("quick").value = unknown.join(", ");
      if (addedCount && !messages.length && !unknown.length) {
        messages.push(`Added ${addedCount} ${addedCount === 1 ? "item" : "items"}.`);
      }
      if (unknown.length) messages.push("Not recognized: " + unknown.join(", "));
      $("message").textContent = messages.filter(Boolean).join(" ");
      renderSuggestions();
    },
    // Add one clicked suggestion chip and clear just the last partial word from the quick-entry box.
    addTerm: d => {
      const term = TERMS.find(x => x.k === d.arg && x.n === d.name && inMode(x));
      const text = $("quick").value;
      undo = null;
      undoOwned = null;
      const cut = Math.max(text.lastIndexOf(","), text.lastIndexOf(";"), text.lastIndexOf("\n")) + 1;
      $("quick").value = text.slice(0, cut);
      update(() => { $("message").textContent = addTerm(term) || `${term.n} added.`; });
      renderSuggestions();
      $("quick").focus();
    },
    // Set or clear an item's ownership state ("g" built, "o" no build, "x" not owned). Clicking the active
    // state again clears it back to unmarked.
    setState: d => update(() => {
      if (state.owned[d.arg] === d.state) delete state.owned[d.arg];
      else state.owned[d.arg] = d.state;
    }, { stateKey: d.arg }),
    // Remove one Warframe or weapon from the offered list or from a backup list ("X" = backup frames,
    // "XP"/"XS"/"XM" = backup weapons). Move focus to a neighbouring remove button so keyboard users keep their place.
    removeItem: d => {
      const list = d.arg === "X"
        ? state.backup
        : d.arg[0] === "X" ? state.spare[d.arg[1]] : week()[d.arg];
      const idx = list.indexOf(d.name);
      update(() => {
        if (idx >= 0) list.splice(idx, 1);
        if (d.arg[0] !== "X") edited();
      });
      const buttons = [...document.querySelectorAll(`[data-act="removeItem"][data-arg="${CSS.escape(d.arg)}"]`)];
      const next = buttons[Math.min(idx, buttons.length - 1)];
      if (next) {
        focusEl(next);
      } else {
        const groupId = d.arg === "X" ? "backup-frames" : d.arg[0] === "X" ? "backup-weapons" : `group-${d.arg}`;
        focusFirst([`#${groupId}`]);
      }
    },
    // Open or close the "Add build link" form beneath one equipment item.
    toggleLink: d => {
      const opening = !open.has(d.arg);
      if (opening) open.add(d.arg);
      else open.delete(d.arg);
      render();
      if (opening) {
        const input = document.querySelector(`form.link-form[data-open-key="${CSS.escape(d.arg)}"] input[name="u"]`);
        if (input) focusEl(input);
      }
    },
    // Delete one saved build link from an item, cleaning up the entry if it was the last link.
    removeLink: d => {
      const idx = +d.index;
      const active = document.activeElement;
      const itemEl = active && active.closest && active.closest(".item");
      const toggleBtn = itemEl && itemEl.querySelector('[data-act="toggleLink"]');
      const openKey = toggleBtn && toggleBtn.dataset.arg;
      update(() => {
        const list = state.links && state.links[d.arg];
        if (!Array.isArray(list)) return;
        list.splice(idx, 1);
        if (!list.length) delete state.links[d.arg];
      });
      const sel = `[data-act="removeLink"][data-arg="${CSS.escape(d.arg)}"]`;
      const buttons = [...document.querySelectorAll(sel)];
      const next = buttons[Math.min(idx, buttons.length - 1)];
      if (next) focusEl(next);
      else if (openKey) focusFirst([`[data-act="toggleLink"][data-arg="${CSS.escape(openKey)}"]`]);
    },
    // Turn a restriction on or off for this week (at most 4 can be active at once).
    toggleMod: d => {
      const list = week().mods;
      if (!list.includes(d.arg) && list.length > 3) {
        $("message").textContent = "Four restrictions are active already. Remove one first.";
        return;
      }
      update(() => {
        if (list.includes(d.arg)) {
          list.splice(list.indexOf(d.arg), 1);
        } else {
          startOwn();
          week().mods.push(d.arg);
        }
        edited();
      });
    },
    // Switch one restriction on or off in "How did it go?": did you play with it or not?
    toggleTaken: d => update(() => changeTaken(choice => {
      const list = choice.mods;
      if (list.includes(d.arg)) list.splice(list.indexOf(d.arg), 1);
      else list.push(d.arg);
    })),
    // Save or change your feedback ("Went well", "Rough", "Failed") on this week's run. Pressing the active button
    // again removes the run, but what you took stays filled in.
    // Sample weeks only highlight the button and do not save a personal run.
    setFeedback: d => update(() => {
      const w = week();
      const turningOff = w.feedback === d.arg;
      if (!w.sample) {
        const old = savedRun();
        const choice = taken();
        if (turningOff) {
          if (old) state.ownRuns.splice(state.ownRuns.indexOf(old), 1);
          alsoWithdraw(old);
          withdrawDeleted();
          delete choice.points;
          delete w.run;
          w.taken = choice;
        } else {
          const entry = ownRun(d.arg, choice, old);
          if (old) state.ownRuns[state.ownRuns.indexOf(old)] = entry;
          else state.ownRuns.push(entry);
          w.run = entry.id;
          delete w.taken;
        }
        rebuildEngine();
      }
      if (turningOff) delete w.feedback;
      else w.feedback = d.arg;
    }),
    // Remove one of your recorded personal runs and rebuild the scoring engine without it. If it was the run of the
    // week you see in EDA or ETA, its button is no longer pressed.
    deleteRun: d => {
      const idx = +d.arg;
      update(() => {
        const run = state.ownRuns[idx];
        for (const mode of ["EDA", "ETA"]) {
          if (savedRun(mode) !== run) continue;
          delete state[mode].feedback;
          delete state[mode].run;
        }
        state.ownRuns.splice(idx, 1);
        alsoWithdraw(run);
        withdrawDeleted();
        rebuildEngine();
      });
      const buttons = [...document.querySelectorAll('[data-act="deleteRun"]')];
      const next = buttons[Math.min(idx, buttons.length - 1)];
      if (next) focusEl(next);
      else focusFirst(["details:has(#own-runs) > summary"]);
    },
    // Send this week's run without a name, or take it back.
    sendRun: () => shareRun("POST"),
    withdrawRun: () => shareRun("DELETE"),
    // Copy the AI extraction prompt (data/prompt.js) to the clipboard, loading the file on demand.
    copyPrompt: async () => {
      try {
        if (!window.PROMPT) await loadScript("data/prompt.js");
        copy(window.PROMPT, "Prompt copied.");
      } catch (e) {
        $("data-message").textContent = "Could not load the prompt file.";
      }
    },
    // Copy the Discord name of the owner from the contact card. The button says if it worked and resets after 2 s.
    copyName: async d => {
      let answer = "Copied";
      try {
        await navigator.clipboard.writeText(d.arg);
      } catch (e) {
        answer = "Please copy it by hand";
      }
      const buttons = () => document.querySelectorAll('[data-act="copyName"]');
      buttons().forEach(button => { button.textContent = answer; });
      $("live").textContent = answer === "Copied"
        ? "Discord name copied."
        : `Could not copy automatically. Discord name is ${d.arg}.`;
      clearTimeout(copyNameTimer);
      copyNameTimer = setTimeout(() => {
        buttons().forEach(button => { button.textContent = "Copy Discord name"; });
      }, 2000);
    },
    // Copy all imported and personal runs as JSON (without the internal fields, so it matches runs.js).
    exportRuns: () => {
      const list = [...state.addedRuns, ...state.ownRuns].map(({ own, id, key, sent, ...run }) => run);
      copy(
        JSON.stringify({ runs: list }),
        `${list.length} ${list.length === 1 ? "run" : "runs"} copied.`
      );
    },
    // Read JSON pasted into the import box, add valid runs, and recalculate scores.
    importRuns: () => {
      try {
        const message = importRuns($("json").value);
        $("json").value = "";
        rebuildEngine();
        update();
        $("data-message").textContent = message;
      } catch (e) {
        $("data-message").textContent = "This is not valid JSON with a list called “runs”.";
      }
    },
    // Open the device file picker to choose a screenshot image.
    pickShot: () => {
      if (scan && scan.busy) return;
      const input = $("shot");
      if (!input) return;
      input.value = "";
      input.click();
    },
    // Open or close the search box for one tile in the screenshot preview (for example "F0" or "M2").
    scanEdit: d => {
      if (!scan || !scan.items) return;
      scan.editing = scan.editing === d.arg ? null : d.arg;
      scan.query = "";
      render();
      const box = $("scan-search");
      if (box) box.focus();
    },
    // Replace one tile in the screenshot preview with a chosen item name and mark it checked.
    // The "Not in your arsenal" sign belongs to the tile's place, so it stays unchanged here.
    scanPick: d => {
      if (!scan || !scan.items) return;
      const slot = d.arg[0];
      const idx = +d.arg.slice(1);
      const tile = scan.items[slot] && scan.items[slot][idx];
      if (!tile) return;
      tile.n = d.name;
      tile.sure = true;
      scan.editing = null;
      scan.query = "";
      render();
      focusFirst([`[data-act="scanEdit"][data-arg="${CSS.escape(d.arg)}"]`]);
    },
    // Toggle the "Not in your arsenal" mark on one tile in the screenshot preview.
    scanSign: d => {
      if (!scan || !scan.items) return;
      const slot = d.arg[0];
      const idx = +d.arg.slice(1);
      const tile = scan.items[slot] && scan.items[slot][idx];
      if (!tile) return;
      tile.sign = !tile.sign;
      render();
    },
    // Close the screenshot preview or error message without changing anything in the week.
    scanCancel: () => {
      scanReq++;
      scan = null;
      render();
      focusFirst(["#scan-btn"]);
    },
    // Copy all twelve items from the screenshot preview into the active mode's week (EDA or ETA).
    // Clears the sample week first if it was still active, marks signed tiles as "x" (Don't own),
    // leaves unsigned items' existing states untouched, and saves an Undo snapshot of both week and states.
    scanApply: () => {
      if (!scan || !scan.items) return;
      const items = scan.items;
      const prev = week();
      undo = {
        ...prev,
        F: [...prev.F],
        P: [...prev.P],
        S: [...prev.S],
        M: [...prev.M],
        buffs: { ...emptyBuffs(), ...(prev.buffs || {}) },
        mods: [...prev.mods],
        missions: prev.missions.map(m => ({ ...m, risks: [...m.risks] }))
      };
      undoOwned = [];
      scan = null;
      resultTab = "play";
      update(() => {
        startOwn();
        const w = week();
        for (const slot of "FPSM") {
          const picked = [];
          for (const tile of items[slot] || []) {
            const name = engine.family(tile.n, slot) || tile.n;
            if (name && !picked.includes(name) && picked.length < 3) {
              picked.push(name);
              if (tile.sign) {
                const key = slot + name;
                undoOwned.push([key, state.owned[key]]);
                state.owned[key] = "x";
              }
            }
          }
          w[slot] = picked;
        }
        edited();
      });
      $("message").textContent = `Loaded items from the screenshot for ${state.mode}.`;
      focusFirst(["#scan-btn"]);
    }
  };

  // Finds up to 6 matching item names in one slot for the screenshot preview's tile search box.
  // When nothing is typed yet, offers Kitgun / Zaw on weapon slots since they have no visual fingerprint.
  const CUSTOM_WEAPON = { P: ["Kitgun (Primary)"], S: ["Kitgun (Secondary)"], M: ["Zaw"] };
  function scanMatches(slot, query) {
    const q = engine.norm(query);
    if (!q) return CUSTOM_WEAPON[slot] || [];
    return unique(
      TERMS
        .filter(x => x.k === slot && engine.norm(x.v).includes(q))
        .sort((a, b) => (
          engine.norm(b.n).startsWith(q) - engine.norm(a.n).startsWith(q)
          || a.n.length - b.n.length
        ))
    ).slice(0, 6).map(x => x.n);
  }

  // Passes one chosen, pasted or dropped image file to Scan.fromFile() and shows the preview.
  // Nothing in the week changes here; the user has to confirm with "Use these items".
  // tile.sign (warning triangle in the game) marks an item as "Not in your arsenal" (toggleable in preview).
  async function readShot(file) {
    if (!file) return;
    const req = ++scanReq;
    scan = { busy: true };
    render();
    try {
      if (!window.Scan) await loadScript("scan.js");
      if (!window.Scan) throw new Error();
      const answer = await window.Scan.fromFile(file);
      if (req !== scanReq) return;
      if (!answer || !answer.found) {
        scan = {
          error: answer && answer.reason === "tilted"
            ? "Some items were found, but the picture is too tilted, blurry or cut off — use a flat screenshot of the game instead."
            : "This does not look like the Archimedea screen — use a flat game screenshot showing all twelve items, not a tilted photo."
        };
        render();
        return;
      }
      const items = {};
      for (const slot of "FPSM") {
        items[slot] = (Array.isArray(answer[slot]) ? answer[slot] : []).slice(0, 3).map(tile => {
          const sign = Boolean(tile.sign);
          return {
            n: tile.n,
            sure: Boolean(tile.sure),
            sign,
            hadSign: sign,
            others: Array.isArray(tile.others) ? tile.others.slice(0, 4) : []
          };
        });
      }
      scan = { items, editing: null, query: "" };
      render();
    } catch (e) {
      if (req !== scanReq) return;
      scan = { error: "Could not read that file as a picture. Choose a PNG, JPG or WebP screenshot." };
      render();
    }
  }

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 8: Browser events.
  // Instead of attaching hundreds of separate listeners to every button, these few listeners watch the whole
  // page and check which control was clicked, submitted or changed.
  // ---------------------------------------------------------------------------------------------------------

  // Clicks on the skip link or any button/link that has a data-act attribute.
  document.addEventListener("click", event => {
    if (event.target.closest(".skip-link")) {
      event.preventDefault();
      focusFirst(view() === "result" ? ["#result-panel", "#input-panel"] : ["#input-panel", "#result-panel"], true);
      return;
    }
    const button = event.target.closest("[data-act]");
    if (button) {
      actions[button.dataset.act](button.dataset);
      return;
    }
    const anchor = event.target.closest('a[href^="#"]');
    if (anchor && anchor.closest("#result-panel")) {
      const target = $(anchor.getAttribute("href").slice(1));
      if (target) {
        event.preventDefault();
        revealResultTarget(target);
        const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
        if (target.hasAttribute("tabindex")) focusEl(target);
      }
    }
  });

  // Submitting an "Add build link" form: checks that the URL starts with https://, then saves it on the item.
  document.addEventListener("submit", event => {
    const form = event.target.closest("form.link-form");
    if (!form) return;
    event.preventDefault();
    const url = UI.parseHttps(form.elements.u.value);
    const errorBox = form.querySelector(".link-error");
    if (!url) {
      if (errorBox) errorBox.textContent = "Enter a link starting with https://.";
      form.elements.u.focus();
      return;
    }
    const key = form.dataset.linkKey;
    const openKey = form.dataset.openKey;
    const title = form.elements.t.value.trim().slice(0, 120);
    open.delete(openKey);
    update(() => {
      if (!state.links) state.links = {};
      (state.links[key] = state.links[key] || []).push(title ? { u: url, t: title } : { u: url });
    });
    focusFirst([`[data-act="toggleLink"][data-arg="${CSS.escape(openKey)}"]`]);
  });

  // Changing a weekly buff dropdown (buff-F/P/S/M), a mission/deviation/risk dropdown (m0-n, m0-dev, m0-risk0) or
  // what you took this week (took-F/P/S/M).
  document.addEventListener("change", event => {
    const tookMatch = event.target.id.match(/^took-([FPSM])$/);
    if (tookMatch) {
      update(() => changeTaken(choice => { choice[tookMatch[1]] = event.target.value; }));
      return;
    }
    const buffMatch = event.target.id.match(/^buff-([FPSM])$/);
    if (buffMatch) {
      update(() => {
        if (event.target.value) startOwn();
        const w = week();
        if (!w.buffs) w.buffs = emptyBuffs();
        w.buffs[buffMatch[1]] = event.target.value;
        edited();
      });
      return;
    }
    const missionMatch = event.target.id.match(/^m(\d)-(n|dev|risk)(\d?)$/);
    if (!missionMatch) return;
    update(() => {
      const value = event.target.value;
      if (value) startOwn();
      const mission = week().missions[missionMatch[1]];
      if (missionMatch[2] === "risk") mission.risks[missionMatch[3]] = value;
      else mission[missionMatch[2]] = value;
      // If you changed the mission type and the old deviation no longer belongs to it, clear the deviation.
      if (missionMatch[2] === "n" && mission.dev && !helpers().deviationsFor(mission.n).includes(mission.dev)) {
        mission.dev = "";
      }
      edited();
    });
  });

  // Remembers which expandable <details> boxes are open so redrawing the page does not snap them shut.
  document.addEventListener("toggle", event => {
    const key = event.target.dataset && event.target.dataset.open;
    if (key) {
      if (event.target.open) open.add(key);
      else open.delete(key);
    }
  }, true);

  // If a Warframe or weapon picture fails to load (for example an offline broken copy), remove it from the
  // picture cache and hide the broken image icon cleanly.
  document.addEventListener("error", event => {
    if (!event.target.matches || !event.target.matches(".art img")) return;
    const src = event.target.currentSrc || event.target.src;
    if (src && "caches" in window) {
      caches.open("archimedea-advisor-img-v1").then(cache => cache.delete(src)).catch(() => {});
    }
    event.target.remove();
  }, true);

  // Live search inside one tile of the screenshot preview without redrawing the input box itself.
  document.addEventListener("input", event => {
    if (event.target.id !== "scan-search" || !scan || !scan.items) return;
    scan.query = event.target.value;
    const slot = event.target.dataset.slot;
    const idx = +event.target.dataset.index;
    const box = $("scan-matches");
    if (box) box.innerHTML = UI.ScanMatches(slot, idx, scanMatches(slot, scan.query));
  });
  document.addEventListener("keydown", event => {
    const tabBtn = event.target.closest && event.target.closest('.result-tabs [role="tab"]');
    if (tabBtn && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next = event.key === "Home"
        ? "play"
        : event.key === "End"
          ? "why"
          : (tabBtn.dataset.arg === "play" ? "why" : "play");
      showResultTab(next, true);
      return;
    }
    if (event.target.id === "scan-search" && event.key === "Enter") {
      event.preventDefault();
      const slot = event.target.dataset.slot;
      const idx = +event.target.dataset.index;
      const first = scanMatches(slot, scan.query)[0];
      if (first) actions.scanPick({ arg: slot + idx, name: first });
      return;
    }
    if (event.key !== "Escape") return;
    // Close open inline panels, forms, or suggestions with Escape and return focus to their trigger.
    if (event.target.id === "scan-search" && scan && scan.items) {
      const key = event.target.dataset.slot + event.target.dataset.index;
      scan.editing = null;
      scan.query = "";
      render();
      focusFirst([`[data-act="scanEdit"][data-arg="${CSS.escape(key)}"]`]);
      return;
    }
    const linkForm = event.target.closest && event.target.closest("form.link-form");
    if (linkForm) {
      const openKey = linkForm.dataset.openKey;
      open.delete(openKey);
      render();
      focusFirst([`[data-act="toggleLink"][data-arg="${CSS.escape(openKey)}"]`]);
      return;
    }
    if (event.target.id === "quick" && $("suggestions").innerHTML) {
      $("suggestions").innerHTML = "";
      return;
    }
    const helpBtn = event.target.closest && event.target.closest('[data-act="toggleTerm"][aria-expanded="true"]');
    if (helpBtn) {
      open.delete("term:" + helpBtn.dataset.arg);
      render();
      focusFirst([`[data-act="toggleTerm"][data-arg="${CSS.escape(helpBtn.dataset.arg)}"]`]);
      return;
    }
    const helpBox = event.target.closest && event.target.closest(".help-box");
    if (helpBox) {
      const container = helpBox.parentElement;
      const trigger = container && container.querySelector('[data-act="toggleTerm"][aria-expanded="true"]');
      if (trigger) {
        open.delete("term:" + trigger.dataset.arg);
        render();
        focusFirst([`[data-act="toggleTerm"][data-arg="${CSS.escape(trigger.dataset.arg)}"]`]);
      }
      return;
    }
    if (event.target.closest && event.target.closest(".guide")) {
      actions.closeGuide();
      return;
    }
    if (event.target.closest && event.target.closest(".scan-panel")) {
      actions.scanCancel();
    }
  });

  // Screenshot file picker, PC Ctrl+V image paste, and drag-and-drop onto the Quick entry card.
  $("shot").addEventListener("change", event => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (file) readShot(file);
  });
  document.addEventListener("paste", event => {
    const data = event.clipboardData;
    if (!data) return;
    // Leave the paste alone when pasting into a text field and the clipboard also carries plain text
    // (for example cells copied from Excel include both text/plain and an image).
    const inField = event.target && event.target.matches && event.target.matches("textarea, input");
    const hasText = [...(data.types || [])].includes("text/plain")
      || Boolean(data.getData && data.getData("text/plain"));
    if (inField && hasText) return;
    const item = [...(data.items || [])].find(i => i.kind === "file" && i.type.startsWith("image/"));
    const file = (item && item.getAsFile()) || [...(data.files || [])].find(f => f.type.startsWith("image/"));
    if (file) {
      event.preventDefault();
      readShot(file);
    }
  });
  const quickCard = $("quick-card");
  if (quickCard) {
    quickCard.addEventListener("dragover", event => {
      if (event.dataTransfer && [...event.dataTransfer.types].includes("Files")) {
        event.preventDefault();
        quickCard.classList.add("drop-over");
      }
    });
    quickCard.addEventListener("dragleave", event => {
      if (!quickCard.contains(event.relatedTarget)) quickCard.classList.remove("drop-over");
    });
    quickCard.addEventListener("drop", event => {
      quickCard.classList.remove("drop-over");
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) {
        event.preventDefault();
        readShot(file);
      }
    });
  }

  // Quick-entry box: update suggestions as you type, and press Enter (without Shift) to add the typed items.
  $("quick").addEventListener("input", renderSuggestions);
  $("quick").addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      actions.quickAdd();
    }
  });

  // On mobile, switching the URL hash (#input / #result) redraws the view, scrolls to the top, and moves focus
  // into the newly shown panel so keyboard and screen-reader users do not lose their place.
  addEventListener("hashchange", () => {
    if (view() === "result") {
      resultTab = "play";
      lastHtml["result-panel"] = null;
    }
    render();
    scrollTo(0, 0);
    if (document.activeElement === document.body) {
      focusEl($(view() === "result" ? "result-panel" : "input-panel"));
    }
  });
  if (window.matchMedia) {
    window.matchMedia("(min-width: 1000px)").addEventListener("change", () => render());
  }

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 9: Startup.
  // Loads any previously saved data, fills in newer fields that older saved data might not have yet (like
  // buffs, backup weapons, guideClosed or cleaned https:// build links), builds the engine, and draws the page.
  // ---------------------------------------------------------------------------------------------------------
  function start(snapshot) {
    const saved = (snapshot && snapshot.state) || load();
    if (saved) {
      state = { ...initial(), ...saved };
      // Returning users who saved data before the newcomer guide existed start with the guide closed.
      if (saved.guideClosed === undefined) state.guideClosed = true;
    }
    for (const mode of ["EDA", "ETA"]) {
      if (state[mode]) state[mode].buffs = { ...emptyBuffs(), ...(state[mode].buffs || {}) };
    }
    state.spare = { ...emptySpare(), ...(state.spare || {}) };

    // Keep only valid https:// build links and trim titles to 120 characters.
    const cleanLinks = {};
    if (state.links && typeof state.links === "object") {
      for (const [key, list] of Object.entries(state.links)) {
        if (!Array.isArray(list)) continue;
        const ok = list.map(link => {
          const url = link && UI.parseHttps(link.u);
          if (!url) return null;
          const title = typeof link.t === "string" ? link.t.trim().slice(0, 120) : "";
          return title ? { u: url, t: title } : { u: url };
        }).filter(Boolean);
        if (ok.length) cleanLinks[key] = ok;
      }
    }
    state.links = cleanLinks;
    // Optional folded state for "How to play" ("frame") and "Incarnon form" ("weapon"): ignore any broken value.
    const cleanFolded = {};
    if (state.folded && typeof state.folded === "object" && !Array.isArray(state.folded)) {
      if (state.folded.frame === true) cleanFolded.frame = true;
      if (state.folded.weapon === true) cleanFolded.weapon = true;
    }
    if (Object.keys(cleanFolded).length) state.folded = cleanFolded;
    else delete state.folded;
    rebuildEngine();
    update();
    withdrawDeleted();
  }

  // Hot-reload hook (used when previewing inside an artifact): keeps your state across reloads.
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ state }));
  if (hot && hot.ready) hot.ready(start);
  else start();

  // Register the offline service worker when opened over http:// or https:// (skipped for local file://).
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
}
