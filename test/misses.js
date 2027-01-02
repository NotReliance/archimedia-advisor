// node test/misses.js
//
// WHAT THIS FILE IS FOR
// test/backtest.js tells us how often the engine picks the same item as the players, but not why it disagrees on the
// rest. This script lists every choice that the engine got wrong (using the exact same leave-one-out rules as
// test/backtest.js), together with the point gap and the full reasons for both items, plus a short summary of which
// items are most often overrated or underrated.
//
// WHEN IT RUNS
// By hand when investigating scoring patterns. It changes nothing and is not run by test/check.js.
const fs = require("fs"), path = require("path");
const Engine = require("../engine.js");

// Reads a file of data/: cuts off "window.NAME=" in front and ";" at the end, the rest is JSON.
const read = name => {
  const text = fs.readFileSync(path.join(__dirname, "../data", name), "utf8");
  return JSON.parse(text.slice(text.indexOf("=") + 1).trim().replace(/;$/, ""));
};
const items = read("items.js"), rules = read("rules.js"), runs = read("runs.js").runs;

const fmt = v => (v >= 0 ? "+" : "") + v.toFixed(2);
const fmtReasons = list => list.length
  ? list.map(r => `${fmt(r.v)} ${r.q ? `[${r.q}] ` : ""}${r.t}`).join("; ")
  : "(none)";

// Collects every miss for the given slots using the exact same leave-one-out setup as test/backtest.js.
function collectMisses(slots) {
  const misses = [];
  let total = 0, ties = 0;
  runs.forEach((run, index) => {
    const engine = Engine(items, rules, runs.filter((_, place) => place !== index));
    for (const slot of slots) {
      const taken = run[slot === "F" ? "f" : slot], names = run[slot === "F" ? "of" : "o" + slot] || [];
      if (!taken) continue;
      const offered = [...new Set(names.map(name => engine.family(name, slot)).filter(Boolean))];
      const pick = engine.family(taken, slot);
      if (offered.length < 2 || !offered.includes(pick)) continue;
      total++;
      const mods = (run.r || []).filter(name => name !== run.skip);
      const scored = offered.map(name => engine.score(slot, name, { mods }));
      const best = Math.max(...scored.map(x => x.v));
      const first = scored.filter(x => x.v > best - 1e-9);
      if (first.some(x => x.n === pick)) {
        if (first.length > 1) ties++;
        continue;
      }
      const preferred = first[0];
      const chosen = scored.find(x => x.n === pick);
      misses.push({
        date: run.d || "?",
        mode: run.m || "?",
        slot,
        mods,
        offered,
        taken: chosen,
        preferred,
        gap: preferred.v - chosen.v,
      });
    }
  });
  return { total, ties, misses };
}

function summarize(misses, field) {
  const counts = new Map();
  for (const m of misses) {
    const key = `${m.slot}:${m[field].n}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([k, n]) => `${k} (${n})`)
    .join(", ");
}

for (const [title, slots] of [["Warframe", "F"], ["Weapons", "PSM"]]) {
  const { total, ties, misses } = collectMisses(slots);
  console.log(`\n=== ${title}: ${misses.length} misses of ${total} choices (${ties} shared first places) ===`);
  for (const m of misses) {
    const modList = m.mods.length ? ` | mods: ${m.mods.join(", ")}` : "";
    console.log(`\n[${m.date} ${m.mode} ${m.slot}] offered: ${m.offered.join(", ")}${modList}`);
    console.log(`  took:    ${m.taken.n} (${fmt(m.taken.v)}) | prefers: ${m.preferred.n} (${fmt(m.preferred.v)}) | gap: ${m.gap.toFixed(2)}`);
    console.log(`  prefers: ${fmtReasons(m.preferred.r)}`);
    console.log(`  took:    ${fmtReasons(m.taken.r)}`);
  }
  console.log(`\nMost overrated (${title}):  ${summarize(misses, "preferred") || "(none >= 2)"}`);
  console.log(`Most underrated (${title}): ${summarize(misses, "taken") || "(none >= 2)"}`);
}
