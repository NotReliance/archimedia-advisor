// node test/check.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const read = n => { const t = fs.readFileSync(path.join(__dirname, "../data", n), "utf8"); return JSON.parse(t.slice(t.indexOf("=") + 1).trim().replace(/;$/, "")); };
const R = require("../engine.js")(read("items.js"), read("rules.js"), read("runs.js").runs);

const week = { F: ["Saryn", "Koumei", "Excalibur"], P: ["Cernos", "Latron", "Grinlok"], S: ["Nukor", "Afuris", "Zakti"], M: ["Galatine", "Tekko", "Sydon"], mods: ["Hypersensitive", "Framecurse Syndrome", "Dropped Guard", "Untreatable"] };
let e = R.recommend({ ...week, goal: 37 });
assert.equal(e.points, 37); assert.equal(e.skip.length, 0);
e = R.recommend({ ...week, goal: 34 });
assert.equal(e.points, 34); assert.equal(e.skip.length, 1);

// A slot you own nothing in has to be skipped, even if the goal is out of reach.
e = R.recommend({ ...week, goal: 37, owned: { MGalatine: "x", MTekko: "x", MSydon: "x" } });
assert.equal(e.points, 34); assert.ok(e.missed); assert.equal(e.skip[0].s, "M");

// Overguard frames must not win under Dropped Guard and Vampyric Liminus.
e = R.recommend({ F: ["Dante", "Rhino", "Revenant"], P: ["Boltor"], S: ["Lex"], M: ["Skana"], mods: ["Dropped Guard"], conditions: ["Vampyric Liminus"], goal: 37 });
assert.equal(e.frame.n, "Revenant");

// Variants resolve to their family, area weapons suffer under Low Yield.
assert.equal(R.family("Kuva Nukor", "S"), "Nukor");
assert.ok(R.score("P", "Kuva Bramma", { mods: ["Low Yield"] }).v < R.score("P", "Kuva Bramma").v);
assert.ok(R.recommend({}).empty);
console.log("ok");
