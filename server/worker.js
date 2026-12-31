/*
  WHAT THIS FILE IS FOR
  The small program behind "Send anonymously". The app sends a run here, this program checks it and puts it into
  a database. It is the only part of the project that runs on a server (Cloudflare Workers, free plan).

  WHEN IT RUNS
  Every time somebody sends or withdraws a run in the app, and when update.py --sent fetches the new runs.

  WHAT GOES IN
  - POST   /runs           { key, run }: save a run. The same key again replaces the run.
  - DELETE /runs           { key }: withdraw a run.
  - GET    /runs?after=12  read all runs with a number above 12, at most 500 at once.
  "key" is a random code that only the browser of the sender knows. It is never shown to anybody.

  WHAT COMES OUT
  JSON. What is saved is exactly: a running number, the key, the day, and the checked run. No name, no free text,
  no address of the sender. Only names the app itself knows are accepted, so nobody can store other texts here.

  Saved runs do not change any score by themselves. Somebody has to fetch them with update.py and look at them.
*/

const SITE = "https://notreliance.github.io";
const DATA = SITE + "/archimedia-advisor/data/";
const MAX_BODY = 4000; // letters. A normal run has about 500
const MAX_PER_DAY = 300; // new runs of all people together, against spam
const PAGE = 500;
const HOUR = 60 * 60 * 1000;

const OFFER = { F: "of", P: "oP", S: "oS", M: "oM" };
const USED = { F: "f", P: "P", S: "S", M: "M" };

const headers = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
const answer = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, ...extra } });
// Lets the page of the app, and only that page, read the answer in a browser.
const forApp = {
  "Access-Control-Allow-Origin": SITE,
  "Access-Control-Allow-Methods": "POST, DELETE",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
};

// The names of all Warframes, weapons and restrictions, read from the data files of the live app. So a new
// Warframe works here as soon as the app knows it. The lists are kept for an hour.
let lists = null;
let listsFrom = 0;
async function names() {
  if (lists && Date.now() - listsFrom < HOUR) return lists;
  const read = async file => {
    const response = await fetch(DATA + file);
    if (!response.ok) throw new Error(file + " could not be read");
    const text = await response.text(); // window.ITEMS={...};
    return JSON.parse(text.slice(text.indexOf("=") + 1).trim().replace(/;$/, ""));
  };
  const [items, rules] = await Promise.all([read("items.js"), read("rules.js")]);
  // If the files ever look different, stop here (answer 500) instead of refusing good runs for an hour.
  const namesOf = entries => {
    const found = entries.map(entry => entry.n);
    if (!found.length || !found.every(n => n && typeof n === "string")) throw new Error("The names could not be read");
    return new Set(found);
  };
  const slot = letter => namesOf(items.weapons.filter(w => w.s === letter));
  lists = { F: namesOf(items.frames), P: slot("P"), S: slot("S"), M: slot("M"), mods: namesOf(rules.mods) };
  listsFrom = Date.now();
  return lists;
}

// Builds a clean run out of what was sent. Everything that is not on this list is dropped, everything unknown is
// refused. The points and "flex" are worked out here, not taken over. Answer: the run, or null if it is not valid.
export function clean(raw, known) {
  if (!raw || typeof raw !== "object") return null;
  if (!["EDA", "ETA"].includes(raw.m) || !["g", "h", "f"].includes(raw.e)) return null;
  const listOf = (value, allowed, most) => {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > most || new Set(value).size !== value.length) return null;
    return value.every(name => allowed.has(name)) ? value : null;
  };
  const run = { m: raw.m };
  let missed = 0;
  for (const slot of "FPSM") {
    const offered = listOf(raw[OFFER[slot]], known[slot], 3);
    const used = raw[USED[slot]];
    if (!offered || (used !== undefined && !known[slot].has(used))) return null;
    if (used) run[USED[slot]] = used;
    if (offered.length) run[OFFER[slot]] = offered;
    if (offered.length && !offered.includes(used)) missed++;
  }
  if (!run.f || !run.of) return null; // without the Warframes a run says nothing
  if (!run.of.includes(run.f)) run.flex = 1;
  const mods = listOf(raw.r, known.mods, 4);
  if (!mods) return null;
  if (mods.length) run.r = mods;
  if (raw.skip !== undefined) {
    if (typeof raw.skip !== "string") return null;
    const skipped = raw.skip.split(", ");
    if (new Set(skipped).size !== skipped.length || !skipped.every(name => mods.includes(name))) return null;
    run.skip = skipped.join(", ");
    missed += skipped.length;
  }
  if (raw.solo) run.solo = 1;
  if (raw.e !== "f") run.pt = 37 - 3 * missed;
  run.e = raw.e;
  return run;
}

const isKey = key => typeof key === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(key);

async function readBody(request) {
  if (Number(request.headers.get("Content-Length")) > MAX_BODY) return null;
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

async function save(body, env) {
  const run = clean(body.run, await names());
  if (!run) return answer(400, { error: "This run is not complete or has unknown names." }, forApp);
  const day = new Date().toISOString().slice(0, 10);
  const old = await env.DB.prepare("SELECT id FROM runs WHERE key = ?").bind(body.key).first();
  if (!old) {
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM runs WHERE day = ?").bind(day).first();
    if (n >= MAX_PER_DAY) return answer(503, { error: "Enough runs for today. Please try again tomorrow." }, forApp);
  }
  await env.DB
    .prepare("INSERT INTO runs (key, day, run) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET run = excluded.run")
    .bind(body.key, day, JSON.stringify(run))
    .run();
  return answer(200, { ok: true }, forApp);
}

async function list(url, env) {
  const after = Math.max(0, Math.floor(Number(url.searchParams.get("after"))) || 0);
  const { results } = await env.DB
    .prepare("SELECT id, day, run FROM runs WHERE id > ? ORDER BY id LIMIT ?")
    .bind(after, PAGE)
    .all();
  return answer(200, {
    runs: results.map(row => ({ id: row.id, d: row.day, ...JSON.parse(row.run) })),
    more: results.length === PAGE,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/runs") {
      return answer(url.pathname === "/" ? 200 : 404, {
        about: "Runs that players of Archimedea Advisor sent in without a name: " + SITE + "/archimedia-advisor/",
      });
    }
    try {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: forApp });
      // At most 10 requests per minute from one address. The address is only used for this and not saved.
      if (env.LIMIT) {
        const { success } = await env.LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "none" });
        if (!success) return answer(429, { error: "Too many requests. Please wait a minute." }, forApp);
      }
      if (request.method === "GET") return await list(url, env);
      if (!["POST", "DELETE"].includes(request.method)) return answer(405, { error: "Not possible." });
      if (request.headers.get("Origin") !== SITE) return answer(403, { error: "Only the app can send runs." });
      const body = await readBody(request);
      if (!body || !isKey(body.key)) return answer(400, { error: "This request is not valid." }, forApp);
      if (request.method === "POST") return await save(body, env);
      await env.DB.prepare("DELETE FROM runs WHERE key = ?").bind(body.key).run();
      return answer(200, { ok: true }, forApp);
    } catch (e) {
      return answer(500, { error: "Something went wrong here. Please try again later." }, forApp);
    }
  },
};
