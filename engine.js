// Scoring without any UI. Runs in the browser and in Node (see test/check.js).
(function (root) {
  const norm = s => String(s).toLowerCase().replace(/ and /g, "").replace(/[^a-z0-9]/g, "");
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function Engine(items, rules, runs) {
    const G = rules.weights, names = new Map(), info = new Map();
    for (const f of items.frames) {
      let t = rules.frames[f.n] || "";
      if (!f.en) t += "n";
      if (!f.sh) t += "0";
      if (f.ar >= 400) t += "A";
      if (!/[oashu]/.test(t)) t += "G";
      info.set("F" + f.n, { ...f, s: "F", t });
      for (const v of [f.n, ...f.v]) names.set(norm(v), { n: f.n, s: "F" });
    }
    for (const w of items.weapons) {
      info.set(w.s + w.n, { ...w, t: w.s + (w.s === "M" ? "" : "G") + (w.a ? "A" : "") });
      for (const v of [w.n, ...w.v]) names.set(norm(v), { n: w.n, s: w.s });
    }
    const find = name => names.get(norm(name)) || null;
    const family = (name, s) => { const t = find(name); return t && t.s === s ? t.n : null; };

    // Counts from the runs. Your own runs (own:1) count twice.
    const counts = new Map(), skipped = {};
    const c0 = k => counts.get(k) || (counts.set(k, { offered: 0, picked: 0, used: 0, hard: 0, failed: 0, flex: 0 }), counts.get(k));
    for (const c of runs) {
      const g = c.own ? 2 : 1;
      for (const s of "FPSM") {
        const name = c[s === "F" ? "f" : s], u = name ? family(name, s) : null;
        const offer = [...new Set((c[s === "F" ? "of" : "o" + s] || []).map(n => family(n, s)).filter(Boolean))];
        if (!u) continue;
        const e = c0(s + u), flex = s === "F" && c.flex; e.used += g;
        if (c.e === "h") e.hard += g;
        if (c.e === "f") e.failed += g;
        if (flex) e.flex += g;
        if (offer.length > 1) { for (const n of offer) c0(s + n).offered += g; if (offer.includes(u) && !flex) e.picked += g; }
      }
      for (const m of rules.mods) if (c.skip && c.skip.includes(m.n)) skipped[m.n] = (skipped[m.n] || 0) + g;
    }

    function fromThread(s, n) {
      const e = counts.get(s + n), k = s === "F" ? 1 : .7, r = [];
      if (!e) return r;
      if (e.offered) r.push({ v: k * clamp(((e.picked + 1) / (e.offered + 3) * 3 - 1) * 1.5, -1.2, 1.5), t: `picked ${e.picked} of ${e.offered} times when offered in the thread` });
      if (e.used) {
        const bad = e.hard + e.failed;
        r.push({ v: k * (Math.min(.9, .15 * e.used) - (e.hard * .5 + e.failed) / e.used), t: `${e.used} ${e.used === 1 ? "run" : "runs"} with it` + (bad ? `, ${bad} of them rough or failed` : ", all went well") });
      }
      return r;
    }
    // The runs behind fromThread(): used, or offered next to other items.
    const evidence = (s, n) => runs.filter(c => {
      const used = c[s === "F" ? "f" : s], offer = c[s === "F" ? "of" : "o" + s] || [];
      return used && family(used, s) && (family(used, s) === n || (offer.length > 1 && offer.some(o => family(o, s) === n)));
    });
    const hits = (list, t, q, f = 1) => (list || []).filter(w => t.includes(w[0])).map(w => ({ v: w[1] * f, t: w[2], q }));
    const conditionRules = list => (list || []).map(n => [...rules.deviations, ...rules.risks].find(x => x.n === n)).filter(Boolean);

    // The weekly buff belongs to the slot: every offered item gets it, a skipped slot loses it.
    function fromBuff(s, t, key, active) {
      const b = (rules.buffs || []).find(x => x.k === key && x.s.includes(s)); if (!b) return [];
      return [{ v: b.v, t: "weekly buff for this slot", q: b.n }, ...hits(b.w, t, b.n), ...b.c.filter(c => active.includes(c[0]) && t.includes(c[1])).map(c => ({ v: c[2], t: c[3], q: `${b.n} with ${c[0]}` }))];
    }

    // Score one item. status: "g" built, "o" no build, "x" not owned. buff: key from rules.buffs
    function score(s, n, { mods = [], conditions = [], status, buff } = {}) {
      const i = info.get(s + n); if (!i) return null;
      const r = [...fromThread(s, n)], field = s === "F" ? "w" : "wf", adversary = s === "F" ? [] : i.v.filter(v => /\b(Kuva|Tenet|Coda)\b/.test(v));
      if (s === "F" && i.t.includes("G")) r.push({ v: G.fragile, t: "no lasting protection of its own" });
      if (s !== "F" && i.i) r.push({ v: G.incarnon, t: "has an Incarnon form" });
      if (adversary.length) r.push({ v: G.adversary, t: adversary.join(" / ") + " counts too" });
      if (status === "g") r.push({ v: G.built, t: "you have it built" });
      if (status === "o") r.push({ v: G.unbuilt, t: "no build yet" });
      for (const x of conditionRules(conditions)) r.push(...hits(x[field], i.t, x.n, .7));
      for (const m of rules.mods) if (mods.includes(m.n)) r.push(...hits(m[field], i.t, m.n));
      r.push(...fromBuff(s, i.t, buff, [...mods, ...conditions]));
      return { n, s, v: r.reduce((a, x) => a + x.v, 0), r: r.filter(x => Math.abs(x.v) >= .05).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)), t: i.t };
    }
    const burden = (n, solo) => {
      const m = rules.mods.find(x => x.n === n);
      return (m.l + Math.min(.6, .1 * (skipped[n] || 0))) * (solo && /Transference|Powerless/.test(n) ? G.solo : 1);
    };

    // a: {F,P,S,M,X: names; mods; conditions; owned; goal; solo; buffs: {F,P,S,M: key}}. X holds backup frames.
    function recommend(a) {
      const st = (s, n) => (a.owned || {})[s + n], usable = s => (a[s] || []).filter(n => st(s, n) !== "x");
      const slots = [..."FPSM"].filter(s => (a[s] || []).length), open = [..."FPSM"].filter(s => !(a[s] || []).length);
      const forced = slots.filter(s => !usable(s).length), backup = (a.X || []).filter(n => st("F", n) !== "x");
      const requirements = [...slots.map(s => ({ s })), ...(a.mods || []).map(m => ({ m }))];
      if (!slots.length) return { empty: true, open };
      const evaluate = skip => {
        const mods = (a.mods || []).filter(m => !skip.some(x => x.m === m)), without = s => skip.some(x => x.s === s);
        const ranked = (s, list) => list.map(n => score(s, n, { mods, conditions: a.conditions, status: st(s, n), buff: without(s) ? null : (a.buffs || {})[s] })).sort((x, y) => y.v - x.v);
        const f = slots.includes("F") ? ranked("F", without("F") ? backup : usable("F"))[0] : null;
        if (slots.includes("F") && !f) return null;
        const weapons = {}, parts = [];
        for (const s of "PSM") if (slots.includes(s)) {
          weapons[s] = without(s) ? { s, free: true, v: 3, r: [], n: "free choice" } : ranked(s, usable(s))[0];
          if (!weapons[s]) return null;
          parts.push(weapons[s]);
        }
        parts.sort((x, y) => y.v - x.v);
        const own = Boolean(f && f.t.includes("x"));
        const total = (f ? f.v + (own ? G.frameDamage : 0) : 0)
          + parts.reduce((sum, x, i) => sum + x.v * (i ? G.sideWeapon : own ? G.mainWeapon * .6 : G.mainWeapon), 0)
          - mods.reduce((sum, m) => sum + burden(m, a.solo), 0);
        return { frame: f, weapons, main: parts[0] || null, own, skip, mods, total, points: 37 - 3 * skip.length };
      };
      const choose = (k, from = 0) => k === 0 ? [[]] : requirements.slice(from).flatMap((v, i) => choose(k - 1, from + i + 1).map(g => [v, ...g]));
      const options = k => choose(k).filter(g => forced.every(s => g.some(x => x.s === s))).map(evaluate).filter(Boolean).sort((x, y) => y.total - x.total);
      const allowed = Math.round((37 - (a.goal || 34)) / 3);
      let list = [], missed = false;
      for (let k = 0; k <= allowed; k++) list.push(...options(k));
      for (let k = allowed + 1; !list.length && k <= requirements.length; k++) { list = options(k); missed = true; }
      list.sort((x, y) => y.total - x.total || y.points - x.points);
      if (!list.length) return { empty: true, open, forced };
      const best = list[0], base = evaluate([]);
      const gains = base ? options(1).map(x => ({ ...x.skip[0], gain: x.total - base.total, backup: x.skip[0].s === "F" ? x.frame.n : null })).sort((x, y) => y.gain - x.gain) : [];
      const ranking = {};
      for (const s of slots) ranking[s] = a[s].map(n => ({ ...score(s, n, { mods: best.mods, conditions: a.conditions, status: st(s, n), buff: (a.buffs || {})[s] }), missing: st(s, n) === "x" })).sort((x, y) => x.missing - y.missing || y.v - x.v);
      return { ...best, open, forced, missed, gains, ranking };
    }

    function similar(e, mode, max = 5) {
      if (!e || e.empty) return [];
      return runs.map(c => {
        let p = 0;
        if (e.frame && c.f && family(c.f, "F") === e.frame.n) p += 3;
        for (const s of "PSM") if (e.weapons[s] && !e.weapons[s].free && c[s] && family(c[s], s) === e.weapons[s].n) p += 1.5;
        if (!p) return null;
        const r = (c.r || []).filter(m => e.mods.includes(m));
        return { c, r, p: p + r.length * .6 + (c.m === mode ? .5 : 0) + (c.note ? .2 : 0) };
      }).filter(Boolean).sort((x, y) => y.p - x.p || (y.c.d > x.c.d ? 1 : -1)).slice(0, max);
    }
    return { norm, find, family, info, score, recommend, similar, evidence, counts, skipped };
  }
  root.Engine = Engine;
  if (typeof module !== "undefined") module.exports = Engine;
})(typeof window !== "undefined" ? window : globalThis);
