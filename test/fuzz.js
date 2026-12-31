// node test/fuzz.js
// Stress test for engine.js: builds thousands of random weeks with the real data files (fixed seed) and checks
// six independent properties without trusting the engine, plus empty and strange inputs.
const fs = require("fs");
const path = require("path");
const Engine = require("../engine.js");

const read = name => {
  const text = fs.readFileSync(path.join(__dirname, "../data", name), "utf8");
  return JSON.parse(text.slice(text.indexOf("=") + 1).trim().replace(/;$/, ""));
};

const items = read("items.js");
const rules = read("rules.js");
const runs = read("runs.js").runs;
const engine = Engine(items, rules, runs);

// Known item names per slot, restrictions, buffs, deviations and risks from the real data files.
const FRAMES = items.frames.map(f => f.n);
const WEAPONS = {
  P: items.weapons.filter(w => w.s === "P").map(w => w.n),
  S: items.weapons.filter(w => w.s === "S").map(w => w.n),
  M: items.weapons.filter(w => w.s === "M").map(w => w.n),
};
const POOL = { F: FRAMES, ...WEAPONS };
const SET = {
  F: new Set(FRAMES),
  P: new Set(WEAPONS.P),
  S: new Set(WEAPONS.S),
  M: new Set(WEAPONS.M),
};
const MODS = rules.mods.map(m => m.n);
const MOD_GROUPS = [1, 2, 3, 4].map(g => rules.mods.filter(m => m.g === g).map(m => m.n));
const BUFFS = {
  F: (rules.buffs || []).filter(b => b.s.includes("F")).map(b => b.k),
  P: (rules.buffs || []).filter(b => b.s.includes("P")).map(b => b.k),
  S: (rules.buffs || []).filter(b => b.s.includes("S")).map(b => b.k),
  M: (rules.buffs || []).filter(b => b.s.includes("M")).map(b => b.k),
};
const CONDS = {
  EDA: [...rules.deviations, ...rules.risks].filter(x => x.m === "*" || x.m === "EDA").map(x => x.n),
  ETA: [...rules.deviations, ...rules.risks].filter(x => x.m === "*" || x.m === "ETA").map(x => x.n),
};
const GOALS = [37, 34, 31, 28];

// Deterministic PRNG (Mulberry32) so every run produces the exact same weeks.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20261231);
const randInt = n => Math.floor(rng() * n);
const pick = arr => arr[randInt(arr.length)];
const sampleUnique = (arr, count) => {
  const copy = [...arr];
  const out = [];
  const k = Math.min(count, copy.length);
  for (let i = 0; i < k; i++) {
    const j = i + randInt(copy.length - i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
    out.push(copy[i]);
  }
  return out;
};
const shuffle = arr => sampleUnique(arr, arr.length);

// Build one random week covering both modes, 0..3 offered items per slot, backups, owned states, buffs,
// goals, solo/squad, restrictions, and mission twists/risks.
function randomWeek() {
  const mode = rng() < 0.5 ? "EDA" : "ETA";
  const week = {
    F: sampleUnique(POOL.F, rng() < 0.12 ? randInt(3) : 3),
    P: sampleUnique(POOL.P, rng() < 0.12 ? randInt(3) : 3),
    S: sampleUnique(POOL.S, rng() < 0.12 ? randInt(3) : 3),
    M: sampleUnique(POOL.M, rng() < 0.12 ? randInt(3) : 3),
    X: sampleUnique(POOL.F, rng() < 0.3 ? 0 : 1 + randInt(3)),
    spare: {
      P: sampleUnique(POOL.P, rng() < 0.5 ? 0 : 1 + randInt(2)),
      S: sampleUnique(POOL.S, rng() < 0.5 ? 0 : 1 + randInt(2)),
      M: sampleUnique(POOL.M, rng() < 0.5 ? 0 : 1 + randInt(2)),
    },
    mods: rng() < 0.85
      ? MOD_GROUPS.map(group => pick(group))
      : sampleUnique(MODS, randInt(5)),
    conditions: sampleUnique(CONDS[mode], randInt(7)),
    owned: {},
    goal: pick(GOALS),
    solo: rng() < 0.35 ? 1 : 0,
    buffs: {},
  };
  for (const slot of "FPSM") {
    if (rng() < 0.35 && BUFFS[slot].length) week.buffs[slot] = pick(BUFFS[slot]);
    const names = [...week[slot], ...(slot === "F" ? week.X : week.spare[slot])];
    for (const name of names) {
      const r = rng();
      if (r < 0.25) week.owned[slot + name] = "x";
      else if (r < 0.5) week.owned[slot + name] = "g";
      else if (r < 0.7) week.owned[slot + name] = "o";
    }
  }
  return { mode, week };
}

// Independent brute force over all skip combinations: answers whether any valid loadout exists and what the
// maximum achievable points are (3 missions + 10 Elite + 3 per kept slot + 3 per kept restriction; unentered
// slots/mods count as 3 each, matching the 37-point scale).
function bruteForce(week) {
  const owned = week.owned || {};
  const isOwned = (slot, name) => owned[slot + name] !== "x";
  const slots = [..."FPSM"].filter(s => (week[s] || []).length > 0);
  const mods = week.mods || [];
  if (!slots.length) return { possible: false, maxPoints: null, canReachGoal: false };

  const usable = {};
  for (const s of slots) usable[s] = week[s].filter(n => isOwned(s, n));
  const backupsF = (week.X || []).filter(n => isOwned("F", n));

  const nSlots = slots.length;
  const nMods = mods.length;
  let possible = false;
  let maxPoints = -Infinity;

  for (let sMask = 0; sMask < (1 << nSlots); sMask++) {
    let ok = true;
    let skipCount = 0;
    for (let i = 0; i < nSlots; i++) {
      const s = slots[i];
      const skipped = Boolean(sMask & (1 << i));
      if (skipped) {
        skipCount++;
        if (s === "F" && backupsF.length === 0) { ok = false; break; }
      } else {
        if (usable[s].length === 0) { ok = false; break; }
      }
    }
    if (!ok) continue;
    for (let mMask = 0; mMask < (1 << nMods); mMask++) {
      let modSkips = 0;
      for (let j = 0; j < nMods; j++) if (mMask & (1 << j)) modSkips++;
      const pts = 3 + 10 + 3 * (4 - skipCount) + 3 * (4 - modSkips);
      possible = true;
      if (pts > maxPoints) maxPoints = pts;
    }
  }
  const goal = week.goal || 34;
  return { possible, maxPoints: possible ? maxPoints : null, canReachGoal: possible && maxPoints >= goal };
}

// Check for NaN or unexpected undefined values inside a recommendation result.
function findBadValues(value, trace = "result", out = []) {
  if (typeof value === "number" && !Number.isFinite(value)) {
    out.push(`${trace}=${value}`);
  } else if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) findBadValues(value[i], `${trace}[${i}]`, out);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) out.push(`${trace}.${k}=undefined`);
      else findBadValues(v, `${trace}.${k}`, out);
    }
  }
  return out;
}

// Compact signature of a recommendation for determinism / order-invariance comparison.
function signature(res) {
  if (res.empty) return JSON.stringify({ empty: true, open: res.open, forced: res.forced });
  return JSON.stringify({
    points: res.points,
    missed: res.missed,
    total: Number(res.total.toFixed(9)),
    frame: res.frame ? res.frame.n : null,
    weapons: Object.fromEntries(Object.entries(res.weapons).map(([s, w]) => [s, w.free ? "<free>" : w.n])),
    mods: [...res.mods].sort(),
    skip: res.skip.map(x => x.s || x.m).sort(),
    near: res.near,
  });
}

const violations = {
  points: [],
  goal: [],
  ownershipOrSlot: [],
  orderInvariance: [],
  monotonicity: [],
  robustness: [],
};

function record(bucket, info) {
  if (violations[bucket].length < 50) violations[bucket].push(info);
}

const WEEKS = 2000;
const started = Date.now();

for (let i = 0; i < WEEKS; i++) {
  const { mode, week } = randomWeek();
  let res;
  try {
    res = engine.recommend(week);
  } catch (err) {
    record("robustness", { kind: "crash on random week", error: err.message, week });
    continue;
  }

  // 6. No NaN / undefined
  const bad = findBadValues(res);
  if (bad.length) record("robustness", { kind: "NaN/undefined", bad, week });

  // 2. Brute-force goal reachability
  const bf = bruteForce(week);
  if (!bf.possible) {
    if (!res.empty) record("goal", { kind: "recommended impossible week", bf, got: { points: res.points, missed: res.missed }, week });
  } else {
    if (res.empty) {
      record("goal", { kind: "returned empty on possible week", bf, week });
    } else {
      if (bf.canReachGoal && (res.missed || res.points < week.goal)) {
        record("goal", { kind: "missed reachable goal", bf, got: { points: res.points, missed: res.missed }, week });
      }
      if (!bf.canReachGoal && (!res.missed || res.points > bf.maxPoints)) {
        record("goal", { kind: "claimed unreachable goal reached", bf, got: { points: res.points, missed: res.missed }, week });
      }
    }
  }

  if (!res.empty) {
    // 1. Points calculation (3 missions + 10 Elite + 3 per kept offered slot + 3 per kept restriction)
    const slots = [..."FPSM"].filter(s => week[s].length > 0);
    const skippedSlots = res.skip.filter(x => x.s).map(x => x.s);
    const skippedMods = res.skip.filter(x => x.m).map(x => x.m);
    const keptSlots = slots.length - skippedSlots.length;
    const keptMods = week.mods.length - skippedMods.length;
    const unenteredSlots = 4 - slots.length;
    const unenteredMods = 4 - week.mods.length;
    const expectedPoints = 3 + 10 + 3 * (keptSlots + unenteredSlots) + 3 * (keptMods + unenteredMods);
    if (res.points !== expectedPoints) {
      record("points", { expected: expectedPoints, got: res.points, skip: res.skip, week });
    }
    if (res.mods.length !== keptMods) {
      record("points", { kind: "mods count mismatch", expected: keptMods, got: res.mods.length, week });
    }

    // 3. Never recommends an unowned item or wrong-slot item
    const owned = week.owned || {};
    if (res.frame) {
      if (!SET.F.has(res.frame.n)) record("ownershipOrSlot", { kind: "frame not in F", item: res.frame.n, week });
      if (owned["F" + res.frame.n] === "x") record("ownershipOrSlot", { kind: "unowned frame", item: res.frame.n, week });
      const fSkipped = skippedSlots.includes("F");
      if (!fSkipped && !week.F.includes(res.frame.n)) record("ownershipOrSlot", { kind: "frame not offered", item: res.frame.n, week });
      if (fSkipped && !week.X.includes(res.frame.n)) record("ownershipOrSlot", { kind: "backup frame not in X", item: res.frame.n, week });
    }
    for (const slot of "PSM") {
      const w = res.weapons[slot];
      if (!w || w.free) continue;
      if (!SET[slot].has(w.n)) record("ownershipOrSlot", { kind: "weapon wrong slot", slot, item: w.n, week });
      if (owned[slot + w.n] === "x") record("ownershipOrSlot", { kind: "unowned weapon", slot, item: w.n, week });
      const sSkipped = skippedSlots.includes(slot);
      if (!sSkipped && !week[slot].includes(w.n)) record("ownershipOrSlot", { kind: "weapon not offered", slot, item: w.n, week });
      if (sSkipped && w.spare && !week.spare[slot].includes(w.n)) record("ownershipOrSlot", { kind: "spare not in spare", slot, item: w.n, week });
    }
    for (const [slot, name] of Object.entries(res.near || {})) {
      if (owned[slot + name] === "x") record("ownershipOrSlot", { kind: "unowned near item", slot, item: name, week });
      if (skippedSlots.includes(slot)) record("ownershipOrSlot", { kind: "near on skipped slot", slot, item: name, week });
    }

    // 4. Determinism & order invariance
    if (i % 5 === 0) {
      const same = engine.recommend(week);
      if (signature(res) !== signature(same)) {
        record("orderInvariance", { kind: "non-deterministic on identical input", a: signature(res), b: signature(same), week });
      }
    }
    const reordered = {
      ...week,
      F: shuffle(week.F),
      P: shuffle(week.P),
      S: shuffle(week.S),
      M: shuffle(week.M),
      X: shuffle(week.X),
      spare: { P: shuffle(week.spare.P), S: shuffle(week.spare.S), M: shuffle(week.spare.M) },
      mods: shuffle(week.mods),
      conditions: shuffle(week.conditions),
    };
    const res2 = engine.recommend(reordered);
    if (signature(res) !== signature(res2)) {
      record("orderInvariance", { kind: "order-dependent result", a: signature(res), b: signature(res2), week, reordered });
    }

    // 5a. Monotonicity: owning one more offered item ("x" -> owned) when goal was already reached
    if (!res.missed) {
      const missingOffered = [..."FPSM"].flatMap(slot =>
        week[slot].filter(n => owned[slot + n] === "x").map(n => ({ slot, n }))
      );
      if (missingOffered.length) {
        const chosen = pick(missingOffered);
        const ownedMore = { ...owned };
        delete ownedMore[chosen.slot + chosen.n];
        const resMore = engine.recommend({ ...week, owned: ownedMore });
        if (resMore.empty || resMore.missed || resMore.total < res.total - 1e-9) {
          record("monotonicity", {
            kind: "owning one more offered item lowered best score",
            added: chosen,
            before: { total: res.total, points: res.points, frame: res.frame && res.frame.n, skip: res.skip },
            after: resMore.empty ? { empty: true } : { total: resMore.total, points: resMore.points, missed: resMore.missed, frame: resMore.frame && resMore.frame.n, skip: resMore.skip },
            week,
          });
        }
      }

      // 5b. Monotonicity: adding one more backup Warframe
      const extraFrames = FRAMES.filter(n => !week.X.includes(n) && owned["F" + n] !== "x");
      if (extraFrames.length) {
        const addF = pick(extraFrames);
        const resMoreX = engine.recommend({ ...week, X: [...week.X, addF] });
        if (resMoreX.empty || resMoreX.missed || resMoreX.total < res.total - 1e-9) {
          record("monotonicity", {
            kind: "adding one backup Warframe lowered best score",
            addedBackupF: addF,
            before: { total: res.total, points: res.points, frame: res.frame && res.frame.n, skip: res.skip },
            after: resMoreX.empty ? { empty: true } : { total: resMoreX.total, points: resMoreX.points, missed: resMoreX.missed, frame: resMoreX.frame && resMoreX.frame.n, skip: resMoreX.skip },
            week,
          });
        }
      }

      // 5c. Monotonicity: adding one more backup weapon
      const bSlot = pick(["P", "S", "M"]);
      const extraW = WEAPONS[bSlot].filter(n => !week.spare[bSlot].includes(n) && !week[bSlot].includes(n) && owned[bSlot + n] !== "x");
      if (extraW.length) {
        const addW = pick(extraW);
        const spareMore = { ...week.spare, [bSlot]: [...week.spare[bSlot], addW] };
        const resMoreW = engine.recommend({ ...week, spare: spareMore });
        if (resMoreW.empty || resMoreW.missed || resMoreW.total < res.total - 1e-9) {
          record("monotonicity", {
            kind: "adding one backup weapon lowered best score",
            slot: bSlot,
            addedBackupW: addW,
            before: { total: res.total, points: res.points, skip: res.skip },
            after: resMoreW.empty ? { empty: true } : { total: resMoreW.total, points: resMoreW.points, missed: resMoreW.missed, skip: resMoreW.skip },
            week,
          });
        }
      }
    }
  }

  // Also smoke-test similar() and tips.of() for crashes / NaN
  try {
    const sim = engine.similar(res, mode);
    const badSim = findBadValues(sim, "similar");
    if (badSim.length) record("robustness", { kind: "similar NaN/undefined", badSim, week });
    if (!res.empty) {
      for (const mod of ["", ...res.mods]) engine.tips.of(mod, res.mods, res.frame && res.frame.n);
    }
  } catch (err) {
    record("robustness", { kind: "similar/tips crash", error: err.message, week });
  }
}

// 6. Empty and strange inputs
const strangeInputs = [
  ["empty object", {}],
  ["undefined input", undefined],
  ["null input", null],
  ["all empty arrays", { F: [], P: [], S: [], M: [], mods: [], conditions: [] }],
  ["unknown Warframe", { F: ["NotAFrame"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], mods: [] }],
  ["unknown + known Warframe", { F: ["NotAFrame", "Saryn"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], mods: [] }],
  ["unknown weapon", { F: ["Saryn"], P: ["NotAWeapon"], S: ["Nukor"], M: ["Galatine"], mods: [] }],
  ["wrong-slot weapon in P", { F: ["Saryn"], P: ["Nukor"], S: ["Lex"], M: ["Skana"], mods: [] }],
  ["unknown restriction", { F: ["Saryn"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], mods: ["NotAMod"] }],
  ["unknown backup Warframe", { F: ["Saryn"], X: ["NotAFrame"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], mods: [], goal: 34 }],
  ["unknown backup weapon", { F: ["Saryn"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], spare: { M: ["NotAWeapon"] }, mods: [], goal: 34 }],
  ["unknown condition", { F: ["Saryn"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], conditions: ["NotACondition"], mods: [] }],
  ["unknown buff", { F: ["Saryn"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], buffs: { F: "notabuff" }, mods: [] }],
  ["duplicate offered Warframe", { F: ["Saryn", "Saryn"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], mods: [], goal: 37 }],
  ["duplicate restriction", { F: ["Saryn"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], mods: ["Untreatable", "Untreatable"], goal: 34 }],
  ["goal 35 (non-multiple of 3)", { F: ["Saryn", "Koumei", "Excalibur"], P: ["Cernos", "Latron", "Grinlok"], S: ["Nukor", "Afuris", "Zakti"], M: ["Galatine", "Tekko", "Sydon"], mods: ["Hypersensitive", "Framecurse Syndrome", "Dropped Guard", "Untreatable"], goal: 35 }],
  ["goal 0", { F: ["Saryn"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], mods: ["Untreatable"], goal: 0 }],
  ["goal NaN", { F: ["Saryn"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], mods: ["Untreatable"], goal: NaN }],
  ["goal 100", { F: ["Saryn"], P: ["Latron"], S: ["Nukor"], M: ["Galatine"], mods: ["Untreatable"], goal: 100 }],
];

for (const [label, input] of strangeInputs) {
  try {
    const res = engine.recommend(input);
    const bad = findBadValues(res);
    if (bad.length) record("robustness", { kind: `strange input (${label}) produced NaN/undefined`, bad });
    if (label === "goal 35 (non-multiple of 3)" && !res.empty && !res.missed && res.points < 35) {
      record("goal", { kind: "goal 35 satisfied with < 35 points and missed=false", points: res.points, missed: res.missed });
    }
    if (label === "duplicate offered Warframe" && !res.empty && res.near && res.near.F === res.frame.n) {
      record("robustness", { kind: "duplicate offered Warframe listed as its own near second", frame: res.frame.n, near: res.near });
    }
  } catch (err) {
    record("robustness", { kind: `crash on strange input (${label})`, error: `${err.name}: ${err.message}` });
  }
}

const elapsed = ((Date.now() - started) / 1000).toFixed(2);
const summary = Object.fromEntries(Object.entries(violations).map(([k, v]) => [k, v.length]));
console.log(`Checked ${WEEKS} random weeks + ${strangeInputs.length} strange inputs in ${elapsed}s`);
console.log("Violation counts (capped at 50 per bucket):", JSON.stringify(summary));

let total = 0;
for (const [bucket, list] of Object.entries(violations)) {
  total += list.length;
  if (!list.length) continue;
  console.log(`\n=== ${bucket} (${list.length} recorded) ===`);
  for (const sample of list.slice(0, 3)) {
    console.log(" ", JSON.stringify(sample));
  }
}

if (total > 0) process.exit(1);
console.log("fuzz ok");
