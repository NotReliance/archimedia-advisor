// node test/backtest.js
//
// WHAT THIS FILE IS FOR
// It measures how well the scoring in engine.js fits what real players chose. In many runs of data/runs.js we know what
// the game offered and what the player took. So we can ask the engine the same question and compare the answers.
//
// WHEN IT RUNS
// By hand, before and after somebody changes scores in data/rules.js or engine.js. It changes nothing, and it is no
// check that can fail: test/check.js does not use it.
//
// HOW TO READ IT
// "Right" says how often the item with the highest score is the one the player took. "Guessing" is what you would get
// by picking blindly. "Range" says how sure the number is: with so few runs, pure luck moves it that much. Two numbers
// whose ranges overlap a lot are not really different.
//
// WHAT IT CANNOT TELL
// Players take what they own and like, not always what is best. The app also knows what you have built, the runs do
// not say that. So 100% is neither possible nor the goal.
const fs = require("fs"), path = require("path");
const Engine = require("../engine.js");

// Reads a file of data/: cuts off "window.NAME=" in front and ";" at the end, the rest is JSON.
const read = name => {
  const text = fs.readFileSync(path.join(__dirname, "../data", name), "utf8");
  return JSON.parse(text.slice(text.indexOf("=") + 1).trim().replace(/;$/, ""));
};
const items = read("items.js"), rules = read("rules.js"), runs = read("runs.js").runs;
const average = list => list.reduce((sum, value) => sum + value, 0) / list.length;

// Collects every choice of one kind of slot and says for each one whether the engine had it right (1 = yes, 0 = no, and
// for example 0.5 if two items share the first place). Also gives the chance of a blind guess.
// useThread: may the engine know the other runs? useMods: may it know the restrictions?
function choices(slots, { useThread = true, useMods = true } = {}) {
  const found = [];
  runs.forEach((run, index) => {
    // The engine must not know the run it is asked about, else it would only repeat it. So this run is left out.
    const engine = Engine(items, rules, useThread ? runs.filter((other, place) => place !== index) : []);
    for (const slot of slots) {
      const taken = run[slot === "F" ? "f" : slot], names = run[slot === "F" ? "of" : "o" + slot] || [];
      if (!taken) continue;
      const offered = [...new Set(names.map(name => engine.family(name, slot)).filter(Boolean))];
      const pick = engine.family(taken, slot);
      // Only a real choice counts: at least two items were offered, and the player took one of them.
      if (offered.length < 2 || !offered.includes(pick)) continue;
      const mods = useMods ? (run.r || []).filter(name => name !== run.skip) : [];
      const scores = offered.map(name => engine.score(slot, name, { mods }).v);
      const best = Math.max(...scores), first = offered.filter((name, place) => scores[place] > best - 1e-9);
      found.push({ right: first.includes(pick) ? 1 / first.length : 0, guess: 1 / offered.length });
    }
  });
  return found;
}

// How sure is an average? We draw as many choices as there are, again and again, with repeats, and look how far the
// average moves. 95 of 100 draws lie inside the range. The "random" numbers are always the same, so that two calls
// give the same answer.
function range(values) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const draws = Array.from({ length: 2000 }, () => average(values.map(() => values[Math.floor(random() * values.length)])));
  draws.sort((a, b) => a - b);
  return [draws[50], draws[1949]];
}

const percent = value => `${Math.round(value * 100)}%`.padStart(4);
for (const [title, slots] of [["Warframe", "F"], ["Weapons", "PSM"]]) {
  const all = choices(slots);
  console.log(`\n${title}: ${all.length} choices, guessing ${percent(average(all.map(x => x.guess))).trim()}`);
  for (const [label, options] of [
    ["everything", {}],
    ["without the restrictions", { useMods: false }],
    ["without the runs of others", { useThread: false }],
  ]) {
    const right = choices(slots, options).map(x => x.right), [low, high] = range(right);
    console.log(`  ${label.padEnd(28)} right ${percent(average(right))}   range ${percent(low)} to ${percent(high)}`);
  }
}
