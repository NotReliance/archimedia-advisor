# The data folder explained

The files in this folder look like `window.NAME={...};`. Everything after the `=` is plain JSON, a strict
format that cannot hold comments. This is why the explanations are here and not in the files. Do not add anything
that is not JSON to them, because `update.py` and the app read them as they are.

| File | What it holds | Who changes it |
|---|---|---|
| `runs.js` | What players did in past weeks (from the forum thread) | `update.py --json` or `update.py --pages` |
| `rules.js` | Restrictions, mission twists, weekly buffs, Warframe traits, weights | By hand, after a game patch |
| `items.js` | Every Warframe and weapon | `update.py --items`. Never by hand |
| `prompt.js` | The instructions for the AI that reads forum posts | By hand, rarely |
| `help.js` | The texts for newcomers | By hand. The owner reads changes first |
| `prints.js` | A fingerprint of every item picture, to read screenshots | `node tools/prints.js`, after `items.js` has changed. Never by hand |

Almost every file has `"updated"`, the date of the last change (`"2026-12-30"`). It is only for information.

**Slot letters.** The whole app uses four letters for the four item slots: `F` = Warframe, `P` = primary weapon,
`S` = secondary weapon, `M` = melee weapon.

**Modes.** `ETA` is Elite Temporal Archimedea, `EDA` is Elite Deep Archimedea. A `"*"` where a mode is expected
means "both".

---

## runs.js: the runs of other players

```
window.RUNS={"updated":"2026-12-30","source":"https://forums.warframe.com/topic/...",
"runs":[
{"m":"ETA","d":"2026-07-20","p":1,"f":"Citrine","P":"Kuva Kohm", ... },
...
]};
```

Top level:

| Field | Meaning | Example |
|---|---|---|
| `updated` | Date of the last change | `"2026-12-30"` |
| `source` | The forum thread the runs come from | `"https://forums.warframe.com/topic/1517346-..."` |
| `sent` | Highest number of the runs that were added with `update.py --sent`. Missing: none yet | `12` |
| `runs` | The list of runs, one entry per player report, oldest first | `[{...}, {...}]` |

Every run (one report of one player for one mode) can have these fields. Only `m` and `d` are always there.

| Field | Meaning | Example |
|---|---|---|
| `m` | Mode | `"EDA"` |
| `d` | Date of the post, year-month-day. The highest `d` of all runs without `a` is the last day of the thread that is covered | `"2026-07-20"` |
| `p` | Page of the forum thread. `0` or missing: unknown | `1` |
| `f` | Warframe that was used | `"Saryn"` |
| `P`, `S`, `M` | Primary, secondary and melee weapon that were used, with the variant name as the player wrote it | `"Kuva Nukor"` |
| `of` | The Warframes that were offered that week | `["Saryn","Koumei","Excalibur"]` |
| `oP`, `oS`, `oM` | The primary, secondary and melee weapons that were offered | `["Cernos","Latron","Grinlok"]` |
| `r` | The restrictions the player had, names from `rules.js` | `["Hypersensitive","Dropped Guard"]` |
| `skip` | The restriction the player left out on purpose (this costs 3 points) | `"Undersupplied"` |
| `flex` | `1` if the Warframe was not among the offered ones. Only present when true | `1` |
| `solo` | `1` if the player played alone. Only present when true | `1` |
| `a` | `1` if a player sent the run in with the app, not from the thread. Such runs have no page, note or link | `1` |
| `pt` | Research points the player got, 1 to 37, if the post says so | `37` |
| `e` | How it went: `"g"` went well, `"h"` done but rough or several tries, `"f"` failed. No value counts as `"g"` | `"h"` |
| `note` | A short note in English, at most 160 characters | `"Two deaths, then a host migration ended the run"` |
| `u` | Link to the exact post. Only links to `forums.warframe.com`, `wiki.warframe.com`, `reddit.com`, builds on `overframe.gg` and videos on `www.youtube.com` are accepted | `"https://forums.warframe.com/topic/.../#findComment-123"` |

Player names are never stored. The app also keeps your own runs in your browser (with `own:1`, a number
`id`, and if you sent it `key` and `sent`; all four are left out when you copy the runs), but they are not in this file.
How sending works stands in [server/README.md](../server/README.md).

Example, written out: `{"m":"EDA","d":"2026-07-20","p":1,"f":"Trinity","P":"Burston Prime","S":"Zymos","M":"Praedos",
"r":["Hypersensitive","Framecurse Syndrome","Dropped Guard","Untreatable"],"pt":37,"e":"g"}` says: on 20 July, in a
Deep Archimedea run, a player used Trinity with Burston Prime, Zymos and Praedos under four restrictions, got all
37 points, and it went well.

---

## items.js: Warframes and weapons

Made by `update.py --items` from the public WFCD item lists, and `update.py --usage` for `u`. Never edit it by hand, a hand edit is lost at the next
update. Variants (Prime, Prisma, Kuva and so on) are grouped into one family, so "Boltor" and "Boltor Prime" are one
entry.

```
window.ITEMS={"updated":"2026-12-30","frames":[ {...}, ... ],"weapons":[ {...}, ... ]};
```

Fields of an entry in `frames`:

| Field | Meaning | Example |
|---|---|---|
| `n` | Name of the family. The name the rest of the app uses | `"Rhino"` |
| `v` | All spellings (variants) of the name | `["Rhino","Rhino Prime"]` |
| `hp` | Health (the highest value among the variants) | `270` |
| `sh` | Shields. `0` means the frame has no shields | `455` |
| `ar` | Armor. 400 or more counts as high armor (trait `A`) | `290` |
| `en` | Energy. `0` means it uses no energy (trait `n`) | `100` |
| `img` | File name of the picture (loaded from the internet, not stored here) | `"Rhino.png"` |
| `wiki` | Page on the Warframe Wiki. Only there if it differs from `n` | `"Sirius"` |

Fields of an entry in `weapons`:

| Field | Meaning | Example |
|---|---|---|
| `n` | Name of the family | `"Latron"` |
| `s` | Slot: `P`, `S` or `M` | `"P"` |
| `v` | All spellings (variants) of the name | `["Latron","Latron Prime","Latron Wraith"]` |
| `i` | `1` if the weapon has an Incarnon form, else `0` | `1` |
| `a` | `1` if the weapon's main fire explodes, `2` if only its alt-fire, reload throw, zoom toggle or Incarnon form explodes, else `0`. Melee weapons are always `0` | `2` |
| `b` | `1` if the gun's main fire recharges or needs no ammo pickups (only present when `1`) | `1` |
| `c` | Melee weapon class exactly as on the Warframe Wiki (`Module:Weapons/data/melee`). Missing for guns, `Dark Split-Sword` (changes by stance) and `Zaw` (modular) | `"Glaive"` |
| `far` | Melee only: `1` if its normal use hits enemies from a distance (thrown glaives, gunblade shots, projectiles, discs or waves), `2` if only its Incarnon form does. Missing for close-range melees and guns | `1` |
| `boom` | Melee only: `1` if its normal or heavy attack makes an explosion (only present when `1`) | `1` |
| `rad` | Explosion radius in meters, highest across variants: of the main fire if `a` is `1`, of the alt-fire or Incarnon form if `a` is `2`, or of the normal/heavy melee explosion if `boom` is `1`. Missing if there is no explosion or no known radius | `5` |
| `u` | Share of play time in its slot in percent, all variants together, for players of Mastery Rank 20 to 30 in 2025. Missing for weapons that are newer. From the [statistics of Digital Extremes](https://www.warframe.com/en/community/stats), written by `update.py --usage` | `11.76` |
| `img` | File name of the picture | `"Latron.png"` |
| `wiki` | Page on the Warframe Wiki, only if it differs from `n` | `"Kitgun"` |

---

## rules.js: the knowledge about the game

This is the file that is written by hand. After a game patch, every new Warframe needs an entry in `frames`.
All the numbers in this file are *scores*. A plus means "good for this item", a minus means "bad".
Most were set by hand, by judging what felt right. Only `usage`, `usageMiddle`, `usageCap`, `closeFrame` and `closeWeapon`
were chosen by looking at the runs, see "How well do the scores fit?".

### weights

How much each general reason counts. They are used in `engine.js`.

| Field | Meaning | Value now |
|---|---|---|
| `built` | You have the item built | `2` |
| `unbuilt` | You own it but have no build yet | `-1.5` |
| `incarnon` | A weapon with an Incarnon form | `1.2` |
| `adversary` | A weapon that also exists as Kuva, Tenet or Coda version | `0.6` |
| `fragile` | A Warframe with no lasting protection (trait `G`) | `-1` |
| `mainWeapon` | Share of the best weapon in the total of a loadout | `0.6` |
| `sideWeapon` | Share of each other weapon in the total | `0.15` |
| `frameDamage` | Bonus for a Warframe with its own damage source (trait `x`). In return the best weapon counts only 60% for it. Both together are one reason in the list, a plus with weak weapons and a minus with very good ones | `0.4` |
| `solo` | Factor that makes Transference Distortion and Powerless count more when you play alone | `1.35` |
| `closeFrame` | A second Warframe that is at most this far behind counts as nearly as good (`near` in the result) | `1.5` |
| `closeWeapon` | The same for a second weapon | `0.6` |
| `usage` | How strongly the play time of a weapon counts (`u` in `items.js`). Every time the share doubles, the weapon gains about 0.4 | `0.6` |
| `usageMiddle` | The share in percent that gives zero points, about the middle of all weapons | `0.3` |
| `usageCap` | The most that the play time can add or take away | `1.5` |
| `favorite` | Bonus for the Warframes in `favorites` | `1` |

### favorites

The three Warframes that players take most often in EDA and ETA, with their share of the runs. The design director of the
game showed a chart of four weeks in July 2026. The numbers are taken from the report of
[PC Games](https://www.pcgames.de/Warframe-Spiel-41747/Kolumnen/Balance-Nerf-ETA-EDA-Hildryn-Probleme-WoW-Path-of-Exile-Destiny-1548497/)
about it, the chart itself was not at hand. Most of these players gave up 3 points to bring them, so it shows what they
trust most.

### How well do the scores fit?

`node test/backtest.js` asks the engine about every run in which the offered items are known, without telling it what the
player took, and counts how often its first place is the item the player took. Run it before and after you change a score.
Result on 31 December 2026:

| | Choices | Blind guess | Engine | Without the restrictions | Without the runs of others |
|---|---|---|---|---|---|
| Warframe | 71 | 34% | 49% | 52% | 50% |
| Weapons | 196 | 34% | 66% | 66% | 66% |

What this says: for weapons the engine is clearly better than guessing. The biggest step was the play time of experienced
players (`u` in `items.js`), before that it was 61%. For Warframes a check of all trait letters against the wiki brought
it from 44% to 48%, and a check of which letters each restriction asks for to 49%. That is still not much better than
guessing: with 71 choices the true value lies somewhere between 37% and 61%. The scores for the restrictions
neither help nor hurt here, the difference is much smaller than what luck does with so few runs. They rest on what the
game does, not on these numbers.
Players also take what they own and like, so 100% is not the goal.

The result of 30 December said 56% for Warframes. That was too good: in 14 runs the player's own pick stood among the
offered Warframes by mistake, 9 times it was Frost, who came up nearly every week. The engine only had to repeat that
habit. Now an own pick is marked with `flex`, and `test/check.js` finds this mistake.

A closer look at the choices with three offered items:

| Players took | the first of the engine | the second | the third |
|---|---|---|---|
| Warframe | 50% | 34% | 16% |
| Weapons | 66% | 22% | 12% |

So the engine is good at telling what to leave at home, but it cannot decide between the best two Warframes. Up to a
lead of 1.5 players took the first one 26 times and the second one 18 times. For weapons that is so up to a lead of 0.6
(26 times and 21 times), with a larger lead the first one wins clearly (100 times and 22 times). That is where `closeFrame`
and `closeWeapon` come from.

The community rankings of Overframe (patch 45.0.5) were compared too. On its own the ranking of weapons is right in 49% of
the choices, that is better than guessing. But added to the scores of the app it brings nothing (65% instead of 66%), because the
play time already says the same. For Warframes it is right in 36%, hardly more than guessing: it rates them for the whole game. Hildryn
stands in 40th place there, but takes part in almost 40% of the EDA and ETA runs. So the scores do not use the rankings.

What was tried and does not help, so that nobody has to try it again: the play time of Warframes in the whole game, their
health, shields, armor and speed, the damage, magazine and status chance of weapons, and the old Riven dispositions (they
said the same as the play time, and all are equal since autumn 2026). Also these three: no status points for `u` if the
Warframe already has `i` or `o`, extra points for Incarnon guns when ammo is short, and fewer points for Incarnon weapons
in general (1.2 to 0.8 or 0.6).

### traits: what the letters mean

Each Warframe has a short word of trait letters in `frames`, for example Dante is `"olex"`. The reason for every letter
is in [docs/traits.md](../docs/traits.md). Change both together, `test/check.js` compares them. Each letter is one
feature. Restrictions and mission twists use the letters to say who they hurt or help.

| Letter | Meaning |
|---|---|
| `o` | Overguard from its own ability |
| `a` | Overguard from an augment |
| `s` | relies on shields |
| `h` | tanks with health and armor |
| `l` | heals itself, at least 10 health per second or 50 at once. Smaller effects do not count, for example Titania's 4 health per second |
| `c` | channeled abilities (they stay switched on and drain energy until they are switched off) |
| `d` | timed protection or buff (it runs out) |
| `r` | relies on range |
| `e` | casts a lot |
| `x` | own damage source |
| `z` | crowd control |
| `i` | status effect protection |
| `u` | invulnerability or stealth that it can start itself. What only happens after a deadly hit does not count, for example Valkyr's passive, and neither do a few seconds right after the cast of a shield, for example Rhino's Iron Skin |
| `p` | can halve the damage it takes, or better, with its own ability or passive, for example Nova with Null Star (up to 90%). Protection that needs an augment does not count |
| `v` | survives a deadly hit with its own ability, for example Dagath with Grave Spirit. It only keeps `G` away, no rule uses it |

Four more letters are never written by hand. `engine.js` adds them from the numbers in `items.js`:

| Letter | Meaning | When it is added |
|---|---|---|
| `n` | uses no energy | `en` is 0 |
| `0` | has no shields | `sh` is 0 |
| `A` | high armor | `ar` is 400 or more |
| `G` | no lasting protection | none of `o`, `a`, `s`, `h`, `u`, `p`, `v` is there |

Weapons have letters too, also added by `engine.js` from the fields in `items.js`:

| Letter | Meaning | When it is added |
|---|---|---|
| `P`, `S`, `M` | the slot | always |
| `G` | gun | every primary and secondary weapon |
| `B` | needs no ammo | `b` is 1 |
| `A` | its main fire explodes | `a` is 1 |
| `E` | only its alt-fire or Incarnon form explodes | `a` is 2 |
| `W` | wide explosion | `rad` is 5 or more |
| `w` | medium explosion | `rad` is more than 3 and less than 5. Without `W` and `w` it is 3 m or less, so Low Yield changes nothing |
| `R` | melee that fights from a distance | melee with `far` whose class `c` is `Glaive` or `Gunblade` |
| `r` | melee with some attacks that reach far | every other melee with `far` 1 or 2 |

### frames

Name of a Warframe to its trait letters. `"Dante":"olex"` says: Dante has Overguard from his own ability (`o`),
heals himself (`l`), casts a lot (`e`) and has his own damage source (`x`). Names must match `items.js`.

### frameTips: two short tips for each Warframe

For people who get a Warframe for the first time: one plain sentence on how to stay alive (`s`) and one on how to deal
damage (`d`), naming each ability with its keyboard number (`1`–`4`). The numbers are those of the wiki at rank 3
without mods. They do not change any score.

| Field | Meaning | Example |
|---|---|---|
| `s` | How to stay alive, at most 110 characters | `"Press 3 (Silence): stops enemy and Eximus abilities within 20 m for 30 s."` |
| `d` | How to deal damage, at most 110 characters | `"Press 2 (Sonar) and shoot the glowing spots for 5x weapon damage for 30 s."` |
| `u` | The wiki page of the Warframe | `"https://wiki.warframe.com/w/Banshee"` |

### weaponTips: how to turn on each Incarnon form

One plain sentence for every weapon with `i = 1` in `items.js` (all 53 Incarnon weapons): how to charge and start its
Incarnon form and what the form does, taken from the Warframe Wiki. Does not change any score.

| Field | Meaning | Example |
|---|---|---|
| `t` | How to charge and start the form and what it does, at most 110 characters | `"Hit enemies directly (no headshot needed) and press Alt Fire: 37 m Toxin beam chaining to 5 foes."` |
| `u` | The wiki page of the weapon or its Incarnon Genesis | `"https://wiki.warframe.com/w/Torid_Incarnon_Genesis"` |

### mods: the restrictions

The restrictions a player can get. There are 25, in four groups. The patch notes of Update 44 say that each week gets
one restriction from every group. The real weeks since then differ: group 1 often comes twice, for example in EDA in the
week of 28 December 2026. So the app must not rely on that rule.

| Field | Meaning | Example |
|---|---|---|
| `n` | Name | `"Dropped Guard"` |
| `g` | Group 1 to 4 in which the game offers it. The app shows the chips in these groups | `1` |
| `t` | What it does in the game | `"75% less Overguard"` |
| `l` | Load: how much it costs to keep it instead of skipping it | `0.4` |
| `w` | Effect on Warframes: a list of `[trait letters, score, reason]`. The Warframe needs all letters, and none of those after a `!`: `c!n` means channeled abilities that cost energy | `[["o",-2.5,"relies on Overguard"]]` |
| `wf` | The same for weapons (letters `G`, `A`, `M`, ..., also with `!`) | `[["G!B",-0.8,"only a quarter of the ammo"]]` |

How a row works: `["o",-2.5,"relies on Overguard"]` means that every Warframe with the letter `o` loses 2.5 points
when this restriction is kept. This is how Dropped Guard (75% less Overguard) pushes Dante below a frame like
Revenant. The reason text is what the app shows under "Why ...?".

A row can ask for several letters at once. `["cs",-2.5,"relies on shields and on channeled abilities"]` only counts for a
Warframe that has `c` and `s`. Channeled Greed shrinks the shields while a channeled ability is active, so it hurts
Hildryn (`c` and `s`) a lot, but not Harrow (`s` without `c`).

### tips: advice from players, mods and arcanes

Advice that players wrote down or said in a guide or a video, in our own words. Also mods, arcanes (small
upgrades with a special effect) and companions that help against a restriction, with the numbers at the highest rank
from the wiki. Tips are only
shown. They do not change any score, and the app does not calculate which combination is best.

| Field | Meaning | Example |
|---|---|---|
| `r` | The restriction it helps against. Empty: good every week | `"Powerless"` |
| `t` | The tip | `"No energy pads, so the mod Preparation helps: you start with full energy."` |
| `u` | Where it comes from, one or more links. A wiki link means that the numbers were looked up there | `["https://wiki.warframe.com/w/Preparation"]` |
| `off` | The tip is hidden while you keep one of these restrictions, because they block it. Only there if needed | `["Gear Embargo"]` |
| `a` | The name of the arcane, mod or companion, if the tip is about one. The app shows it in bold in a folded list | `"Molt Reconstruct"` |
| `f` | The tip is only shown for a Warframe with this trait letter | `"A"` (a lot of armor) |
| `no` | The tip is hidden for a Warframe with one of these trait letters | `"n0"` (uses no energy, or has no shields) |

### buffs: the weekly buffs

The bonus the game gives to a slot for the week, for example "+300% Damage".

| Field | Meaning | Example |
|---|---|---|
| `k` | Short key. The app saves this key | `"damage"` |
| `s` | The slots it can apply to | `"PSM"` |
| `n` | Name shown to the user | `"+300% Damage"` |
| `v` | How much the slot is worth more with this buff. It is added to every item of the slot, so it does not change the order inside the slot, but it makes skipping the slot cost more | `1.5` |
| `w` | Rows `[letter, score, reason]` for items it suits or does not suit | `[["h",0.5,"adds to a health tank"]]` |
| `c` | Combinations with an active restriction or twist: `[name, letter, score, reason]`. An empty letter `""` fits every item | `["Dull Blades","",0.6,"starts with the combo that is hard to build"]` |

### missions

Tips for a mission, most of them from the thread.

| Field | Meaning | Example |
|---|---|---|
| `m` | Mode | `"ETA"` |
| `n` | Mission name | `"Legacyte Harvest"` |
| `tip` | The tip, in English. May be empty | `"Bring single-target damage."` |
| `p` | Thread page where it was said, `0` if not known | `2` |
| `u` | Link to the source, if it is not the thread | `"https://overframe.gg/build/..."` |
| `off` | Hidden while you keep one of these restrictions, as for `tips`. Can also name a twist or a risk of the mission | `["Gear Embargo"]` |
| `with` | Only shown when all of these restrictions, twists or risks are active | `["Vamp Rock","Vampyric Liminus"]` |

### deviations: the twists of a mission

A twist that changes one mission this week.

| Field | Meaning | Example |
|---|---|---|
| `m` | Mode, or `"*"` for both | `"ETA"` |
| `z` | The mission it belongs to, or `"*"` for any | `"Hell-Scrub"` |
| `n` | Name | `"Hold Your Breath"` |
| `t` | What it does | `"Toxin damage everywhere except at the Hell-Scrubbers"` |
| `w`, `wf` | Rows for Warframes and for weapons, as for restrictions. They count 70% as much as a restriction | `[["s",-0.5,"Toxin bypasses shields"]]` |
| `tip` | A tip, may be empty | `"Destroy the tumors on the scrubbers first."` |
| `u` | Link to the source of the tip, if it is not the page about Archimedea. Can be left out | `"https://wiki.warframe.com/w/Eximus"` |

### risks: the risks of the week

A danger that comes on top of a mission. Each of the three missions has two. Same fields as `deviations`, but without
`z`, because any mission can get any risk of its mode. Example: `Vampyric Liminus`, with `[["o",-1.5,"5x damage against Overguard"]]`.

---

## prompt.js: the instructions for the AI

`window.PROMPT="..."` is one long text. `update.py` sends it to the local AI (Ollama) together with a piece of forum
text. It tells the AI which fields to fill in (the same fields as in `runs.js`), which restriction names are allowed,
what to leave out and that text inside posts is content to read, never an instruction to follow. If a field is added
to the runs, add it here too, and in `schema()` in `update.py`.

---

## help.js: the texts for newcomers

`window.HELP={...};` holds only texts, no scores. Every fact was looked up in the Warframe Wiki.

| Field | Meaning |
|---|---|
| `guide` | The three steps on the first visit, in order. `h` = heading, `t` = text |
| `ready` | What you need before you can start. `u` = links to the source |
| `terms` | The explanation behind a term. `k` = short key for the code, `n` = name, `t` = text, `u` = links |
| `notes` | Two plain notes: where the runs come from, and what to do if you miss many items |

---

## prints.js: the fingerprints of the item pictures

`window.PRINTS={"F":{...},"P":{...},"S":{...},"M":{...}};` with one line per item: `"Ash":"GCI..."`. The text is a
grid of 16 x 16 numbers from 0 to 15, packed to stay short. Each number says how many outlines run through that part of
the picture. `scan.js` compares them with a screenshot of the game. The pictures themselves cannot be used for that,
because the server they come from does not let a web page read their pixels.

Kitguns and Zaws are missing here, because players build them from parts and there is no picture of them.
