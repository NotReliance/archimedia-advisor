// node test/weekly.js (also run by test/check.js)
const fs = require("fs"), path = require("path"), assert = require("assert");
const read = n => { const t = fs.readFileSync(path.join(__dirname, "../data", n), "utf8"); return JSON.parse(t.slice(t.indexOf("=") + 1).trim().replace(/;$/, "")); };
const RULES = read("rules.js"), W = require("../weekly.js");
// Real answer of https://api.warframestat.us/pc/archimedeas for the week of 28 December 2026.
const answer = JSON.parse(fs.readFileSync(path.join(__dirname, "archimedeas-2026-12-28.json"), "utf8"));
const now = Date.parse("2026-12-30T12:00:00Z"), copy = x => JSON.parse(JSON.stringify(x));

// Every name in the key table exists in data/rules.js for its mode.
const inMode = (x, m) => !x.m || x.m === "*" || x.m === m;
const known = { missions: m => RULES.missions.filter(x => inMode(x, m)), deviations: m => RULES.deviations.filter(x => inMode(x, m)), risks: m => RULES.risks.filter(x => inMode(x, m)), mods: () => RULES.mods };
for (const [kind, modes] of Object.entries(W.KEYS)) for (const [mode, keys] of Object.entries(modes)) for (const [key, n] of Object.entries(keys))
  assert.ok((mode === "*" ? ["EDA", "ETA"] : [mode]).some(m => known[kind](m).some(x => x.n === n)), `${kind} ${key} -> ${n} is not in data/rules.js for ${mode}`);

// This week, checked against the game: EnergyStarved is Constricted, not Energy Exhaustion.
const w = W.parse(answer, RULES);
assert.deepEqual(w.EDA.missions, [
  { n: "Mirror Defense", dev: "Barbed Glyphs", risks: ["Fortified Foes", "Commanding Culverins"] },
  { n: "Alchemy", dev: "Eximus Amphors", risks: ["Bold Venture", "Bolstered Belligerents"] },
  { n: "Assassination (Fragmented)", dev: "Relentless Tide", risks: ["Postmortal Surges", "Alluring Arcocanids"] }
]);
assert.deepEqual(w.EDA.mods, ["Infected Wounds", "Shortened Reach", "Dropped Guard", "Knifestep Syndrome"]);
assert.deepEqual(w.ETA.missions, [
  { n: "Stage Defense", dev: "Vamp Rock", risks: ["Vampyric Liminus", "Competitive Streak"] },
  { n: "Legacyte Harvest", dev: "Mitosis", risks: ["Scaldra Speed Run", "Postmortal Surges"] },
  { n: "Exterminate", dev: "Sealed Armor", risks: ["Balloonfest", "Hostile Regeneration"] }
]);
assert.deepEqual(w.ETA.mods, ["Dropped Guard", "Ammo Deficit", "Permanent Injury", "Constricted"]);
assert.equal(w.EDA.expiry, "2027-01-04T00:00:00.000Z");
assert.deepEqual(w.EDA.unknown, []); assert.deepEqual(w.ETA.unknown, []);

// Valid only between activation and expiry.
assert.ok(W.valid(w.EDA, now));
assert.ok(!W.valid(w.EDA, Date.parse("2027-01-04T00:00:00Z")));
assert.ok(!W.valid(w.EDA, Date.parse("2026-12-27T23:59:59Z")));
assert.ok(!W.valid(undefined, now) && !W.valid({ missions: [] }, now));

// The key wins over the name, also when the name is one the app knows.
let a = copy(answer); a[1].personalModifiers[3] = { key: "Exhaustion", name: "Constricted" };
assert.equal(W.parse(a, RULES).ETA.mods[3], "Energy Exhaustion");
// The same key means different things per mode, and "Deflectors" is a risk called Fortified Foes, not the deviation.
a = copy(answer); a[1].missions[2].deviation = { key: "HostileSecurity", name: "Eroding Senses" };
assert.equal(W.parse(a, RULES).ETA.missions[2].dev, "");
assert.deepEqual(W.parse(a, RULES).ETA.unknown, ["mission 3 deviation"]);

// An unknown key falls back to the exact name, otherwise the field stays empty and only its position is reported.
a = copy(answer);
a[0].missions[0].risks[0] = { key: "SomethingNew", name: "Hostile Regeneration" };
a[0].missions[1].risks[1] = { key: "SomethingElse", name: "<img src=x onerror=alert(1)>" };
a[0].personalModifiers[0] = { key: "__proto__", name: "constructor" };
a[0].missions[2] = { missionType: "Hell-Scrub", missionTypeKey: "toString", deviation: { key: "hasOwnProperty" }, risks: [] };
let e = W.parse(a, RULES).EDA;
assert.equal(e.missions[0].risks[0], "Hostile Regeneration");
assert.equal(e.missions[1].risks[1], "");
assert.deepEqual(e.missions[2], { n: "", dev: "", risks: ["", ""] }); // Hell-Scrub is an ETA mission
assert.deepEqual(e.mods, ["Shortened Reach", "Dropped Guard", "Knifestep Syndrome"]);
assert.deepEqual(e.unknown, ["mission 2 risk 2", "mission 3", "mission 3 deviation", "mission 3 risk 1", "mission 3 risk 2", "restriction 1"]);
assert.ok(!JSON.stringify(e).includes("img"));

// ETA knows Hell-Scrub by its name, a deviation has to fit its mission.
a = copy(answer); a[1].missions[2] = { missionType: "Hell-Scrub", missionTypeKey: "Hell-Scrub", deviation: { key: "GestatingTumors", name: "x" }, risks: [] };
assert.deepEqual(W.parse(a, RULES).ETA.missions[2], { n: "Hell-Scrub", dev: "Sporogenesis", risks: ["", ""] });
a[1].missions[2].deviation = { key: "DoubleTroubleLegacyte" };
assert.equal(W.parse(a, RULES).ETA.missions[2].dev, "");

// Broken answers give nothing instead of throwing.
for (const bad of [null, {}, "x", [null], [{ type: "C T_ X" }], [{ type: 5 }]]) assert.deepEqual(W.parse(bad, RULES), {});
e = W.parse([{ type: "C T_ L A B", missions: "x", personalModifiers: [1, 2, 3, 4, 5], expiry: "soon" }], RULES).EDA;
assert.equal(e.expiry, ""); assert.ok(!W.valid(e, now)); assert.equal(e.mods.length, 0); assert.equal(e.missions.length, 3);
console.log("weekly ok");
