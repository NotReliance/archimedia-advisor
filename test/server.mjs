// node test/server.mjs
// Tests server/worker.js without the internet: a small stand-in for the database of Cloudflare (SQLite in memory),
// the data files are read from this folder.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker, { clean } from "../server/worker.js";

const file = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");
let siteWorks = true;
let other = {}; // other contents for single data files
globalThis.fetch = async url => {
  const name = String(url).split("/archimedia-advisor/")[1];
  return siteWorks ? new Response(other[name] || file(name)) : new Response("", { status: 500 });
};

const db = new DatabaseSync(":memory:");
db.exec(file("server/schema.sql"));
const DB = {
  prepare: sql => ({
    values: [],
    bind(...values) { this.values = values; return this; },
    async first() { return db.prepare(sql).get(...this.values) || null; },
    async all() { return { results: db.prepare(sql).all(...this.values) }; },
    async run() { return db.prepare(sql).run(...this.values); },
  }),
};
let allowed = true;
const env = { DB, LIMIT: { limit: async () => ({ success: allowed }) } };

const SITE = "https://notreliance.github.io";
const ask = async (method, body, { path = "/runs", origin = SITE } = {}) => {
  const response = await worker.fetch(new Request("https://runs.example" + path, {
    method,
    headers: { ...(origin ? { Origin: origin } : {}), "Content-Type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  }), env);
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers };
};
const key = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const good = {
  m: "EDA", of: ["Saryn", "Koumei", "Excalibur"], oP: ["Cernos", "Latron", "Grinlok"], oS: ["Nukor", "Afuris", "Zakti"],
  oM: ["Galatine", "Tekko", "Sydon"], f: "Saryn", P: "Latron", S: "Nukor", M: "Tekko",
  r: ["Hypersensitive", "Framecurse Syndrome", "Dropped Guard", "Untreatable"], skip: "Untreatable", pt: 1, e: "g",
};

// If the lists cannot be read, nothing is saved.
siteWorks = false;
assert.equal((await ask("POST", { key: key(1), run: good })).status, 500);
siteWorks = true;
// The same if the files look different than expected. Such lists are not remembered, the next request reads again.
for (const items of [
  { frames: [{ name: "Saryn" }], weapons: [{ name: "Latron", slot: "P" }] }, { frames: [], weapons: [] },
  { frames: [{ n: "Saryn" }, { n: null }], weapons: [{ n: "Latron", s: "P" }, { n: "Nukor", s: "S" }, { n: "Tekko", s: "M" }] },
]) {
  other = { "data/items.js": `window.ITEMS=${JSON.stringify(items)};` };
  assert.equal((await ask("POST", { key: key(1), run: good })).status, 500, JSON.stringify(items));
}
other = {};

// Save, read. The points are worked out, extra fields and texts are dropped.
let r = await ask("POST", { key: key(1), run: { ...good, note: "my name is Bob", own: 1, id: 5, d: "1999-01-01" } });
assert.deepEqual([r.status, r.body], [200, { ok: true }]);
assert.equal(r.headers.get("Access-Control-Allow-Origin"), SITE);
r = await ask("GET");
const today = new Date().toISOString().slice(0, 10);
assert.deepEqual(r.body, { runs: [{ id: 1, d: today, ...good, pt: 34 }], more: false });
assert(!JSON.stringify(r.body).includes(key(1)), "the key must stay secret");

// The same key replaces the run. A failed run has no points, a Warframe that was not offered gets "flex".
await ask("POST", { key: key(1), run: { ...good, f: "Revenant", P: undefined, skip: undefined, solo: 1, e: "h" } });
r = await ask("GET");
assert.equal(r.body.runs.length, 1);
assert.deepEqual([r.body.runs[0].flex, r.body.runs[0].pt, r.body.runs[0].solo], [1, 31, 1]);
await ask("POST", { key: key(2), run: { ...good, e: "f" } });
r = await ask("GET", undefined, { path: "/runs?after=1" });
assert.equal(r.body.runs.length, 1);
assert.equal(r.body.runs[0].pt, undefined);

// Withdraw. A wrong key does nothing.
await ask("DELETE", { key: key(9) });
assert.equal((await ask("GET")).body.runs.length, 2);
await ask("DELETE", { key: key(2) });
assert.equal((await ask("GET")).body.runs.length, 1);

// Refused: unknown names, wrong types, too much, wrong key, other pages.
const bad = [
  { f: "Bob" }, { f: undefined }, { of: undefined }, { of: ["Saryn", "Saryn"] }, { of: "Saryn" }, { P: "Nukor" },
  { of: ["Saryn", "Koumei", "Excalibur", "Rhino"] }, { r: ["Nonsense"] }, { skip: "Low Yield" }, { skip: ["Untreatable"] },
  { skip: "Untreatable, Untreatable" }, { m: "XXX" }, { e: "x" }, { f: { a: 1 } }, { r: [["Untreatable"]] },
];
for (const change of bad) assert.equal((await ask("POST", { key: key(3), run: { ...good, ...change } })).status, 400, JSON.stringify(change));
for (const body of [{ key: "1", run: good }, { run: good }, "no json", "null", "[]", { key: key(3) }, { key: key(3), run: null }]) {
  assert.equal((await ask("POST", body)).status, 400, JSON.stringify(body));
}
assert.equal((await ask("POST", { key: key(3), run: good, x: "x".repeat(5000) })).status, 400);
assert.equal((await ask("POST", { key: key(3), run: good }, { origin: "https://example.com" })).status, 403);
assert.equal((await ask("DELETE", { key: key(1) }, { origin: null })).status, 403);
assert.equal((await ask("PUT", { key: key(3) })).status, 405);
assert.equal((await ask("GET", undefined, { path: "/other" })).status, 404);
assert.equal((await ask("GET", undefined, { path: "/" })).status, 200);
assert.equal((await ask("GET", undefined, { path: "/runs?after=1%20OR%201" })).body.runs.length, 1);
assert.equal((await ask("OPTIONS")).status, 204);
allowed = false;
assert.equal((await ask("POST", { key: key(3), run: good })).status, 429);
allowed = true;
assert.equal((await ask("GET")).body.runs.length, 1);

// At most 300 new runs a day, a correction is still possible. Pages of 500.
for (let n = 10; n < 309; n++) assert.equal((await ask("POST", { key: key(n), run: good })).status, 200);
assert.equal((await ask("POST", { key: key(999), run: good })).status, 503);
assert.equal((await ask("POST", { key: key(10), run: good })).status, 200);
db.exec("UPDATE runs SET day = '2026-01-01'");
for (let n = 1000; n < 1250; n++) await ask("POST", { key: key(n), run: good });
r = await ask("GET");
assert.deepEqual([r.body.runs.length, r.body.more], [500, true]);
r = await ask("GET", undefined, { path: "/runs?after=" + r.body.runs.at(-1).id });
assert.deepEqual([r.body.runs.length, r.body.more], [50, false]);

assert.equal(clean(null, {}), null);
console.log("server ok");
