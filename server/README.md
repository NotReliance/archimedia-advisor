# Server for runs that players send in

The app itself needs no server. Only "Send anonymously" (card "How did it go?") does. The server is one small program,
`worker.js`, on Cloudflare Workers (free plan) with one database table, `schema.sql`.

Address: https://runs.archimedea.workers.dev/runs

| Request | What it does |
|---|---|
| `POST /runs` with `{key, run}` | Checks a run and saves it. The same key again replaces the run |
| `DELETE /runs` with `{key}` | Withdraws a run |
| `GET /runs?after=12` | All runs with a number above 12, at most 500 at once. Anybody may read them |

## What is saved

A running number, the day, the random key of the sender's browser (never shown to anybody) and the checked run: mode,
offered items, what was taken, restrictions, points, squad or solo, how it went. No name, no free text, no IP address.
The recording of single requests ("Workers Logs") is switched off. The database is in the EU.

## Against spam and nonsense

- Only names the app knows are accepted. They are read from `data/items.js` and `data/rules.js` of the live app, so a
  new Warframe works without a change here.
- At most 10 requests per minute from one address and 300 new runs per day.
- Browsers may only send from the page of the app. A program can pretend to be the app, so this alone is no protection.
- If the names in those files cannot be read as expected, the answer is an error (500) and nothing is saved.
- `update.py --sent` checks everything again, so even a wrong answer of this server cannot spoil the data files.
- Sent runs change nothing by themselves. Somebody fetches them with `python update.py --sent`, looks at them, and
  opens a pull request.

If a free limit of Cloudflare is reached, sending stops until midnight (UTC). It never costs money.

## Changing the program

The Cloudflare account belongs to the owner ("archimedea", separate from his other account). There is no automatic
upload and no access token in this repo.

1. Change `worker.js` and run `node test/server.mjs`. For `update.py --sent` there is `python test/sent.py`.
2. After the merge, the owner (or Claude in his browser) opens **Workers & Pages > runs > Edit code**, replaces the
   code with the new `worker.js` and presses **Deploy**.
3. Then send and withdraw one run in the live app.

`wrangler.jsonc` describes the settings, so that everything could be set up again with Cloudflare's own tool.
