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

// Weekly buffs: same ranking inside a slot, but a buffed slot is worth less to skip.
const order = (buffs, s) => R.recommend({ ...week, goal: 37, buffs }).ranking[s].map(x => x.n).join();
assert.equal(order({ P: "damage" }, "P"), order({}, "P"));
const gain = buffs => R.recommend({ ...week, goal: 34, buffs }).gains.find(x => x.s === "P").gain;
assert.ok(gain({ P: "damage" }) < gain({}));

// The duration buff makes up for Abbreviated Abilities on a duration frame, and a buff only counts in its own slots.
const loss = buff => R.score("F", "Loki", { buff }).v - R.score("F", "Loki", { buff, mods: ["Abbreviated Abilities"] }).v;
assert.ok(loss("duration") < loss(undefined));
assert.equal(R.score("P", "Latron", { buff: "combo" }).v, R.score("P", "Latron").v);

// A backup Warframe does not get the buff of the rolled selection.
// Excalibur is marked as not owned, so that the Warframe slot is skipped whatever the runs in the thread say.
e = R.recommend({ F: ["Excalibur"], X: ["Revenant"], P: ["Latron"], S: ["Lex"], M: ["War"], mods: [], goal: 34, owned: { FExcalibur: "x" }, buffs: { F: "health" } });
assert.equal(e.frame.n, "Revenant");
assert.ok(e.skip.some(x => x.s === "F") && !e.frame.r.some(x => /weekly buff/.test(x.t)));
// Backup weapons: used only when their slot is skipped, never worth less than a free choice, not when "x" or offered.
const carry = { F: ["Excalibur"], P: ["Latron"], S: ["Lex"], M: ["Skana"], mods: [], owned: { MMagistar: "g", MSkana: "x" } };
e = R.recommend({ ...carry, goal: 34, spare: { M: ["Magistar"] } });
assert.equal(e.weapons.M.n, "Magistar"); assert.ok(e.weapons.M.spare && e.weapons.M.v >= 3 && e.skip[0].s === "M");
assert.ok(R.recommend({ ...carry, goal: 34 }).weapons.M.free);
assert.ok(R.recommend({ ...carry, goal: 34, spare: { M: ["Magistar"] }, owned: { MMagistar: "x", MSkana: "x" } }).weapons.M.free);
assert.equal(R.recommend({ ...carry, goal: 37, owned: {}, spare: { M: ["Magistar"] } }).weapons.M.n, "Skana");
assert.equal(R.recommend({ ...carry, goal: 34, owned: {}, spare: { M: ["Magistar"] } }).gains.find(x => x.s === "M").backup, "Magistar");
assert.ok(!R.recommend({ ...carry, M: ["Magistar"], owned: {}, goal: 34, spare: { M: ["Magistar"] } }).weapons.M.spare);

// The Warframe is chosen by the value of the whole loadout: Uriel deals the damage himself and would waste a strong
// weapon. Owning one more Warframe must never make the result worse. The same numbers stand in the ranking.
const uriel = { F: ["Inaros", "Uriel"], P: ["Latron"], mods: [], goal: 37, owned: { PLatron: "g" } };
e = R.recommend(uriel);
assert.ok(e.total >= R.recommend({ ...uriel, owned: { PLatron: "g", FUriel: "x" } }).total && e.ranking.F[0].n === e.frame.n);
// The order in which something was typed does not matter, not even if two items or restrictions are equally good.
const answer = week => { const x = R.recommend(week); return [x.frame.n, x.weapons.P && x.weapons.P.n, x.skip.map(s => s.s || s.m)].join(); };
assert.equal(answer({ F: ["Saryn"], P: ["Ambassador", "Higasa"], goal: 37 }), answer({ F: ["Saryn"], P: ["Higasa", "Ambassador"], goal: 37 }));
assert.equal(answer({ F: ["Saryn"], mods: ["Dropped Guard", "No Pets Allowed"] }), answer({ F: ["Saryn"], mods: ["No Pets Allowed", "Dropped Guard"] }));
// Unknown or repeated names, for example in old saved data, are left out. A goal between two steps is not rounded down.
e = R.recommend({ F: ["NotAFrame", "Saryn", "Saryn"], P: ["Nukor"], mods: ["NotAMod"], goal: 37 });
assert.ok(e.frame.n === "Saryn" && e.ranking.F.length === 1 && !e.near.F && !e.ranking.P && e.points === 37);
assert.ok(R.recommend().empty && R.recommend(null).empty);
assert.equal(R.recommend({ F: ["Saryn"], mods: ["Untreatable"], goal: 35 }).points, 37);

// A row with several letters needs all of them: Channeled Greed hurts shields only together with channeled abilities.
const cost = (name, mod) => R.score("F", name, { mods: [mod] }).v - R.score("F", name).v;
assert.equal(cost("Harrow", "Channeled Greed"), 0);
assert.ok(cost("Hildryn", "Channeled Greed") < cost("Titania", "Channeled Greed") && cost("Titania", "Channeled Greed") < 0);
// Overguard keeps status effects away, and strong damage reduction counts as protection.
assert.ok(cost("Rhino", "Hypersensitive") > 0 && cost("Rhino", "Infected Wounds") > 0);
assert.ok(!R.info.get("FNova").t.includes("G") && R.info.get("FBanshee").t.includes("G"));
// Every letter used in a rule must be explained in "traits" or be one that engine.js adds itself.
const rules = read("rules.js"), letters = new Set([...Object.keys(rules.traits), ..."n0AG"]);
for (const word of Object.values(rules.frames)) assert.ok([...word].every(x => rules.traits[x]) && new Set(word).size === word.length, word);
// Frame tips: every entry belongs to a known Warframe, has Survive (s) and Damage (d) <= 110 chars, and a wiki link.
const knownFrames = new Set(read("items.js").frames.map(f => f.n));
for (const [name, tip] of Object.entries(rules.frameTips || {})) {
  assert.ok(knownFrames.has(name), `unknown frameTip: ${name}`);
  assert.ok(tip.s && tip.s.length <= 110, `${name}: survive tip length ${tip.s && tip.s.length}`);
  assert.ok(tip.d && tip.d.length <= 110, `${name}: damage tip length ${tip.d && tip.d.length}`);
  assert.ok(/^https:\/\/wiki\.warframe\.com\/w\/\S+$/.test(tip.u || ""), `${name}: bad wiki link ${tip.u}`);
}
// Weapon tips: every entry belongs to a known weapon, is <= 110 chars, has a wiki link, and every Incarnon weapon has one.
const itemsData = read("items.js");
const knownWeapons = new Set(itemsData.weapons.map(w => w.n));
const weaponTips = rules.weaponTips || {};
for (const [name, tip] of Object.entries(weaponTips)) {
  assert.ok(knownWeapons.has(name), `unknown weaponTip: ${name}`);
  assert.ok(tip.t && tip.t.length <= 110, `${name}: weapon tip length ${tip.t && tip.t.length}`);
  assert.ok(/^https:\/\/wiki\.warframe\.com\/w\/\S+$/.test(tip.u || ""), `${name}: bad wiki link ${tip.u}`);
}
for (const w of itemsData.weapons.filter(x => x.i === 1)) {
  assert.ok(weaponTips[w.n], `missing weaponTip for Incarnon weapon: ${w.n}`);
}
const gunLetters = text => /^[^!]*(![^!]+)?$/.test(text) && text && [...text.replace("!", "")].every(x => "PSMGBAEWwRr".includes(x));
for (const rule of [...rules.mods, ...rules.deviations, ...rules.risks]) {
  for (const row of rule.w) {
    assert.ok(/^[^!]+(![^!]+)?$/.test(row[0]) && [...row[0].replace("!", "")].every(x => letters.has(x)), `${rule.n}: ${row[0]}`);
  }
  for (const row of rule.wf) assert.ok(gunLetters(row[0]), `${rule.n}: ${row[0]}`);
}
for (const buff of rules.buffs.filter(x => x.s !== "F")) {
  for (const text of [...buff.w.map(row => row[0]), ...buff.c.map(combo => combo[1])]) {
    assert.ok(!text || gunLetters(text), `${buff.n}: ${text}`);
  }
}

// A rule never says the same thing twice about one Warframe, and never "heals" and "can hardly heal" together.
for (const frame of itemsData.frames) {
  for (const rule of [...rules.mods, ...rules.deviations, ...rules.risks]) {
    const options = rules.mods.includes(rule) ? { mods: [rule.n] } : { conditions: [rule.n] };
    const said = R.score("F", frame.n, options).r.filter(x => x.q === rule.n).map(x => x.t);
    assert.equal(new Set(said).size, said.length, `${frame.n}, ${rule.n}: ${said}`);
    assert.ok(!(rule.n === "Untreatable" && said.length > 1), `${frame.n}: ${said}`);
  }
}
const frameWhy = (name, mod) => R.score("F", name, { mods: [mod] }).r.filter(x => x.q === mod).map(x => x.v);
assert.deepEqual([frameWhy("Voruna", "Transference Distortion"), frameWhy("Khora", "Untreatable"), frameWhy("Banshee", "Untreatable")], [[0.4], [0.8], [-0.7]]);
assert.deepEqual(["Styanax", "Ember", "Frost", "Rhino"].map(name => frameWhy(name, "Dropped Guard")), [[-1], [-0.5], [-0.5], [-2.5]]);
assert.ok(!R.info.get("FMag").t.includes("G") && !R.info.get("FDagath").t.includes("G") && R.info.get("FBanshee").t.includes("G"));

// docs/traits.md gives the reason for every trait letter, so it must show the same letters as the rules.
const traitRows = fs.readFileSync(path.join(__dirname, "../docs/traits.md"), "utf8").split("\n").map(line => line.split(" | "));
for (const [name, word] of Object.entries(rules.frames)) {
  const row = traitRows.find(cells => cells[0] === "| " + name);
  assert.ok(row && row[1] === "`" + word + "`", `docs/traits.md: ${name} should be ${word}`);
  for (const letter of word) assert.ok(row[2].includes("`" + letter + "`"), `docs/traits.md: no reason for ${letter} of ${name}`);
}

// Gun facts: no ammo needed, main fire or only the second form explodes, and how wide.
const gunWhy = (slot, name, mod, buff) => R.score(slot, name, { mods: [mod], buff }).r.filter(x => x.q && x.q.includes(mod));
const gunSum = (...args) => Number(gunWhy(...args).reduce((sum, x) => sum + x.v, 0).toFixed(2));
assert.equal(R.info.get("PKuva Bramma").t, "PGAW");
assert.equal(R.info.get("PShedu").t, "PGBAW");
assert.equal(R.info.get("PLatron").t, "PGEw");
assert.equal(R.info.get("SLaetum").t, "SGE"); // 2 m: a cut to 3 m changes nothing
assert.equal(R.info.get("MWar").t, "M");
assert.deepEqual(["Xoris", "Glaive", "Redeemer", "Syam", "Hate"].map(name => R.info.get("M" + name).t), ["MWR", "MwR", "MR", "Mr", "Mr"]);
for (const weapon of itemsData.weapons.filter(x => x.s !== "M")) assert.ok(!/r/i.test(R.info.get(weapon.s + weapon.n).t));
// Melee facts: [sword, glaive, gunblade, sword that also sends out waves]. Every rule gives exactly one reason.
const meleeSum = (rule, options) => ["War", "Glaive", "Redeemer", "Syam"].map(name => {
  const found = R.score("M", name, options).r.filter(x => x.q === rule);
  assert.ok(found.length <= 1, `${rule}: ${name}`);
  return Number(found.reduce((sum, x) => sum + x.v, 0).toFixed(2));
});
assert.deepEqual(meleeSum("Dull Blades", { mods: ["Dull Blades"] }), [-0.8, -0.3, -0.3, -0.8]);
assert.deepEqual(meleeSum("Low Yield", { mods: ["Low Yield"] }), [0, -0.3, 0, 0]);
assert.deepEqual(meleeSum("Sealed Armor", { conditions: ["Sealed Armor"] }), [-0.42, -0.42, -0.14, -0.42]);
assert.deepEqual(meleeSum("Entanglement", { conditions: ["Entanglement"] }), [-0.28, 0, 0, -0.14]);
for (const mod of ["Undersupplied", "Ammo Deficit"]) {
  assert.ok(gunSum("P", "Shedu", mod) > 0 && gunSum("P", "Soma", mod) < 0);
  assert.ok(gunSum("P", "Kuva Bramma", mod) < gunSum("P", "Soma", mod));
  assert.equal(gunWhy("P", "Shedu", mod, "firerate").length, 1); // a better ammo efficiency does not help a battery
  assert.equal(gunWhy("P", "Soma", mod, "firerate").length, 2);
}
assert.deepEqual([["P", "Kuva Bramma"], ["S", "Zymos"], ["P", "Stahlta"], ["P", "Latron"], ["P", "Ignis"], ["S", "Laetum"], ["P", "Soma"]]
  .map(([slot, name]) => gunSum(slot, name, "Low Yield")), [-1.8, -0.9, -0.7, -0.4, 0, 0, 0]);

// Letters after "!" must be missing: Hildryn's channeled abilities cost shields, so a lack of energy does not hurt her.
const why = (name, mod) => R.score("F", name, { mods: [mod] }).r.map(x => x.t).join(" ");
for (const mod of ["Constricted", "Energy Exhaustion"]) {
  assert.ok(/needs no energy/.test(why("Hildryn", mod)) && !/channel/.test(why("Hildryn", mod)));
  assert.ok(/channel/.test(why("Mesa", mod)) && !/needs no energy/.test(why("Mesa", mod)));
}

// Tips: blocked ones disappear.
const tips = (n, mods) => R.tips.of(n, mods).map(x => x.t).join(" ");
assert.ok(/on-call crew/.test(tips("Powerless", ["Powerless"])));
assert.ok(!/on-call crew/.test(tips("Powerless", ["Powerless", "Gear Embargo"])));
assert.ok(/Protective Sling/.test(tips("", [])) && !/Protective Sling/.test(tips("", ["Transference Distortion"])));
// Tips about arcanes and mods: only for Warframes that can use them, after the other tips, and only with known letters.
const arcanes = (n, mods, frame) => R.tips.of(n, mods, frame).filter(x => x.a).map(x => x.a);
assert.ok(arcanes("Constricted", ["Constricted"], "Valkyr").includes("Arcane Battery"));
assert.deepEqual(arcanes("Constricted", ["Constricted"], "Hildryn"), []);
assert.ok(arcanes("Lethargic Shields", [], "Valkyr").includes("Arcane Persistence"));
assert.ok(!arcanes("Lethargic Shields", [], "Mesa").includes("Arcane Persistence"));
assert.ok(!arcanes("Lethargic Shields", ["Permanent Injury"], "Valkyr").includes("Arcane Persistence"));
assert.deepEqual(arcanes("Lethargic Shields", [], "Inaros"), []);
assert.ok(!arcanes("Constricted", [], "Mesa").includes("Energy Nexus") && arcanes("Constricted", [], "Valkyr").includes("Hunter Adrenaline"));
assert.ok(!arcanes("Constricted", ["Permanent Injury"], "Valkyr").includes("Hunter Adrenaline"));
assert.ok(!arcanes("Undersupplied", ["No Pets Allowed"], "Valkyr").includes("Ammo Case"));
assert.ok(R.tips.of("Constricted", [], "Valkyr").findIndex(x => x.a) > 0);
for (const tip of read("rules.js").tips) for (const letter of (tip.f || "") + (tip.no || "")) assert.ok( "n0AG".includes(letter) || read("rules.js").traits[letter], tip.t);
// Mission tips: "off" can also name a twist, and "with" needs all of its names to be active.
const stage = (...active) => read("rules.js").missions.filter(x => x.n === "Stage Defense" && R.tips.fits(x, active)).map(x => x.tip).join(" ");
assert.ok(/Protective Sling/.test(stage()) && !/Protective Sling/.test(stage("Vamp Rock")) && !/Protective Sling/.test(stage("Transference Distortion")));
assert.ok(!/Arcane Grace/.test(stage("Vamp Rock")) && /Arcane Grace/.test(stage("Vamp Rock", "Vampyric Liminus")));
// Every mission, twist and risk says what to do about it, and sources are links.
for (const x of [...read("rules.js").missions, ...read("rules.js").deviations, ...read("rules.js").risks]) {
  assert.ok(x.tip, `no tip for ${x.n}`);
  assert.ok(!x.u || x.u.startsWith("https://"), `source of ${x.n}`);
}
// Close seconds: named only when the lead is small, the item is owned and the slot is not skipped.
const calm = require("../engine.js")(read("items.js"), read("rules.js"), []); // without the runs of the thread
const pair = { F: ["Valkyr", "Kullervo", "Banshee"], P: ["Latron", "Boar"], S: ["Lex"], M: ["Skana"], mods: [], goal: 37 };
e = calm.recommend(pair);
for (const slot of "FPSM") {
  const [a, b] = e.ranking[slot], close = b && a.v - b.v <= (slot === "F" ? 1.5 : 0.6);
  assert.equal(e.near[slot], close ? b.n : undefined);
}
assert.ok(e.near.F && e.near.F !== e.frame.n && e.near.F !== "Banshee");
assert.notEqual(calm.recommend({ ...pair, owned: { ["F" + e.near.F]: "x" } }).near.F, e.near.F);
assert.equal(calm.recommend({ ...pair, X: ["Revenant"], goal: 34, owned: { FValkyr: "x", FKullervo: "x", FBanshee: "x" } }).near.F, undefined);
// Play time of weapons: a lot is a plus, little is a minus, a weapon that is newer than the numbers gets nothing.
const usage = (slot, name) => (calm.score(slot, name).r.find(x => x.t.startsWith("experienced players")) || { v: 0 }).v;
assert.equal(usage("P", "Torid"), 1.5);
assert.ok(usage("P", "Veldt") < -0.5 && usage("P", "Enkaus") === 0 && usage("F", "Wisp") === 0);
assert.ok(read("items.js").weapons.filter(w => w.u >= 0).length > 350, "update.py --items lost the play time");
// The favorites of EDA and ETA are real Warframes and get their bonus.
for (const name of Object.keys(read("rules.js").favorites)) {
  assert.ok(calm.score("F", name).r.some(x => x.v === read("rules.js").weights.favorite && /developer/.test(x.t)), name);
}
// Runs: the game offers three items per slot, so a fourth one is the own pick of the player and belongs into "flex".
for (const run of read("runs.js").runs) assert.ok(!run.of || (run.of.length <= 3 && !(run.flex && run.of.includes(run.f))), JSON.stringify(run));
// Texts for newcomers: every entry has a text, every term a key of its own.
const help = read("help.js");
for (const list of ["guide", "ready", "terms", "notes"]) assert.ok(help[list].length && help[list].every(x => x.t));
assert.equal(new Set(help.terms.map(x => x.k)).size, help.terms.length);
require("./weekly.js"); // loading the missions of the week from the API
require("./scan.js"); // reading the items from a screenshot, takes about ten seconds
console.log("ok");
