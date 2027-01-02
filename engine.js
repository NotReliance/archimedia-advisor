/*
  WHAT THIS FILE IS FOR
  This is the "brain" of the app. It looks at the items offered this week (Warframes and weapons) and at the
  restrictions you have to carry, and it works out which items to bring and which parts of the run to skip.
  It draws nothing on the screen. The screen code asks it questions and shows its answers.

  WHEN IT RUNS
  In the browser, every time you change something (the week, an item state, a goal). Also in Node, where
  test/check.js uses it for the automatic checks.

  WHAT GOES IN
  - items: all Warframes and weapons (data/items.js)
  - rules: restrictions, weights, traits and weekly buffs (data/rules.js)
  - runs: what other players did in past weeks (data/runs.js)
  Later, recommend() also gets the choice of this week: what is offered, the restrictions, what you own.

  WHAT COMES OUT
  An object called Engine with these tools: norm, find, family, info, score, recommend, similar, evidence,
  tips, counts and skipped. Each one is explained where it is defined below.

  HOW THE SCORING WORKS IN ONE PICTURE
  Every item gets a number. Reasons add to it or take from it: "you have it built" adds, "its protection stops
  working under this restriction" takes away. The item with the highest number wins its slot. The size of each
  reason is called a weight. Most weights were chosen by hand, by judging what felt right. Only the ones for the
  play time of weapons were chosen with the runs of players, so read the numbers as a ranking aid, not as a fact.
*/
(function (root) {
  // Makes names comparable: lower case, no " and ", no spaces or signs. "Sirius & Orion" becomes "siriusorion",
  // so that small differences in how people write a name do not matter.
  const norm = text => String(text).toLowerCase().replace(/ and /g, "").replace(/[^a-z0-9]/g, "");

  // Keeps a number between a lowest and a highest value, so that one odd input cannot dominate the score.
  const clamp = (value, lowest, highest) => Math.max(lowest, Math.min(highest, value));

  // Puts the higher number first. If two numbers are the same, the name decides (A before B), so that the order in
  // which you typed the items or restrictions never changes the answer. Adding the same numbers in another order can
  // differ in the 16th digit, that is why the numbers are rounded before they are compared.
  const highFirst = (valueX, valueY, nameX, nameY) =>
    Math.round(valueY * 1e6) - Math.round(valueX * 1e6) || (nameX < nameY ? -1 : nameX > nameY ? 1 : 0);

  // Builds the tools described at the top. The letters F, P, S and M mean the four item slots in the whole app:
  // Frame (Warframe), Primary, Secondary and Melee.
  function Engine(items, rules, runs) {
    // ---------------------------------------------------------------------------------------------------------
    // SECTION 1: Know every item.
    // This code builds two lookup tables. "info" holds the facts and the trait letters of each item. "names"
    // maps every spelling of a name (for example "Boltor Prime") to its family ("Boltor"), so that variants
    // count as the same item. The trait letters are explained in data/README.md.
    // ---------------------------------------------------------------------------------------------------------
    const weights = rules.weights, names = new Map(), info = new Map();
    for (const frame of items.frames) {
      let traits = rules.frames[frame.n] || ""; // hand-written letters, for example "olex" for Dante
      // The next four letters are worked out from the numbers, so nobody has to maintain them by hand:
      if (!frame.en) traits += "n"; // n = uses no energy
      if (!frame.sh) traits += "0"; // 0 = has no shields
      if (frame.ar >= 400) traits += "A"; // A = high armor (400 or more)
      // G = no lasting protection: no Overguard (o, a), no shields (s), no health tank (h), no invulnerability (u),
      // no strong damage reduction (p) and no ability that survives a deadly hit (v). Such a frame is fragile, for
      // example Banshee with her low health.
      if (!/[oashupv]/.test(traits)) traits += "G";
      info.set("F" + frame.n, { ...frame, s: "F", t: traits });
      for (const variant of [frame.n, ...frame.v]) names.set(norm(variant), { n: frame.n, s: "F" });
    }
    for (const weapon of items.weapons) {
      // Weapon letters: the slot (P, S or M) and G if it is a gun (not melee). For guns:
      //   B = needs no ammo, because it recharges or has an endless reserve
      //   A = its main fire explodes, E = only its alt-fire or Incarnon form explodes
      //   W = wide explosion of 5 m or more, w = more than 3 m but less than 5 m, no letter = 3 m or less
      // For melee weapons:
      //   R = fights from a distance (glaives and gunblades), r = only some of its attacks reach far
      //   W and w as above, for thrown weapons and waves that explode
      // Example: Kuva Bramma is "PGAW", Shedu is "PGBAW", Latron is "PGEw", Glaive is "MwR", Redeemer is "MR".
      let traits = weapon.s + (weapon.s === "M" ? "" : "G");
      if (weapon.b) traits += "B";
      if (weapon.a) traits += weapon.a === 2 ? "E" : "A";
      if (weapon.rad > 3) traits += weapon.rad >= 5 ? "W" : "w";
      if (weapon.s === "M" && weapon.far) traits += ["Glaive", "Gunblade"].includes(weapon.c) ? "R" : "r";
      info.set(weapon.s + weapon.n, { ...weapon, t: traits });
      for (const variant of [weapon.n, ...weapon.v]) names.set(norm(variant), { n: weapon.n, s: weapon.s });
    }

    // find("Kuva Nukor") answers { n: "Nukor", s: "S" }: the family name and the slot. Unknown name: null.
    const find = name => names.get(norm(name)) || null;
    // family("Kuva Nukor", "S") answers "Nukor", but only if the item really belongs to that slot, else null.
    const family = (name, slot) => {
      const found = find(name);
      return found && found.s === slot ? found.n : null;
    };

    // ---------------------------------------------------------------------------------------------------------
    // SECTION 2: Count what players did in past weeks.
    // This code goes through every run and tallies, for each item: how often it was offered, picked, used,
    // used in a rough run, used in a failed run, and used although it was not offered (a "flex" pick).
    // "counts" holds these tallies. "skipped" counts how often each restriction was left out.
    // A run you entered yourself (own: 1) counts double, so that your own experience weighs more.
    // ---------------------------------------------------------------------------------------------------------
    const counts = new Map(), skipped = {};
    const tallyOf = key => {
      if (!counts.has(key)) counts.set(key, { offered: 0, picked: 0, used: 0, hard: 0, failed: 0, flex: 0 });
      return counts.get(key);
    };
    for (const run of runs) {
      const times = run.own ? 2 : 1;
      for (const slot of "FPSM") {
        const usedName = run[slot === "F" ? "f" : slot];
        const usedFamily = usedName ? family(usedName, slot) : null;
        const offeredNames = run[slot === "F" ? "of" : "o" + slot] || [];
        // Several spellings of one item are only one offer, so the list is made unique.
        const offered = [...new Set(offeredNames.map(name => family(name, slot)).filter(Boolean))];
        if (!usedFamily) continue; // the post does not say what was used, or the name is unknown
        const tally = tallyOf(slot + usedFamily);
        const flex = slot === "F" && run.flex; // the frame was not among the offered ones
        tally.used += times;
        if (run.e === "h") tally.hard += times; // "h" = completed, but rough
        if (run.e === "f") tally.failed += times; // "f" = failed
        if (flex) tally.flex += times;
        // An offer only says something when there was a choice, so at least two items were offered.
        if (offered.length > 1) {
          for (const name of offered) tallyOf(slot + name).offered += times;
          if (offered.includes(usedFamily) && !flex) tally.picked += times;
        }
      }
      for (const mod of rules.mods) {
        if (run.skip && run.skip.includes(mod.n)) skipped[mod.n] = (skipped[mod.n] || 0) + times;
      }
    }

    // Turns the tallies of one item into score reasons. Two reasons are possible:
    //  1. How often players picked it when it was offered next to others (a popularity hint).
    //  2. How many runs used it and how many of those were rough or failed (an experience hint).
    // Example: Rhino picked 8 of 10 times when offered gives a plus. Used 4 times, 3 of them failed gives a minus.
    // Weapon hints count only 70% as much as Warframe hints (kind = 0.7).
    function fromThread(slot, name) {
      const tally = counts.get(slot + name), kind = slot === "F" ? 1 : 0.7, reasons = [];
      if (!tally) return reasons;
      if (tally.offered) {
        // Smoothed pick rate: (picked + 1) / (offered + 3). With no data it is 1/3, which scores zero. Few data
        // points therefore move the score only a little. The result is kept between -1.2 and +1.5.
        const smoothedRate = (tally.picked + 1) / (tally.offered + 3);
        reasons.push({
          v: kind * clamp((smoothedRate * 3 - 1) * 1.5, -1.2, 1.5),
          t: `picked ${tally.picked} of ${tally.offered} times when offered in the thread`,
        });
      }
      if (tally.used) {
        const bad = tally.hard + tally.failed;
        // A little credit for each run (0.15, at most 0.9), minus the share of rough runs (half weight)
        // and failed runs (full weight).
        const credit = Math.min(0.9, 0.15 * tally.used);
        const penalty = (tally.hard * 0.5 + tally.failed) / tally.used;
        reasons.push({
          v: kind * (credit - penalty),
          t: `${tally.used} ${tally.used === 1 ? "run" : "runs"} with it` +
            (bad ? `, ${bad} of them rough or failed` : ", all went well"),
        });
      }
      return reasons;
    }

    // How much experienced players use a weapon in the whole game, turned into a score reason. The number item.u comes
    // from Digital Extremes: the share of play time of the weapon in its slot, in percent (see data/README.md).
    // A weapon in the middle of the field (0.3%) gets zero. Every time the share doubles, the weapon gains about 0.4.
    // Example: Torid with 11.8% gets +1.5 (the most possible), Sporothrix with 0.7% gets +0.5, Obex with 0.14% gets -0.3.
    // A weapon that is newer than the numbers gets nothing. Warframes are left out: there the numbers do not help to
    // tell which one players take in EDA and ETA.
    function fromUsage(item) {
      if (item.u === undefined) return [];
      const value = weights.usage * Math.log((item.u + 0.03) / weights.usageMiddle);
      return [{
        v: clamp(value, -weights.usageCap, weights.usageCap),
        t: `experienced players use it ${item.u}% of their time in this slot, ${weights.usageMiddle}% is the middle`,
      }];
    }

    // The runs behind fromThread(): the ones that used this item, or where it was offered next to other items.
    // The screen shows them under "Why ...?" so you can read the proof.
    const evidence = (slot, name) => runs.filter(run => {
      const usedName = run[slot === "F" ? "f" : slot];
      const offeredNames = run[slot === "F" ? "of" : "o" + slot] || [];
      if (!usedName || !family(usedName, slot)) return false;
      const usedIt = family(usedName, slot) === name;
      const wasOffered = offeredNames.length > 1 && offeredNames.some(other => family(other, slot) === name);
      return usedIt || wasOffered;
    });

    // ---------------------------------------------------------------------------------------------------------
    // SECTION 3: Rules that match trait letters.
    // Restrictions, mission twists and weekly buffs hold small tables like ["o", -2.5, "relies on Overguard"].
    // That means: an item with trait letter "o" gets -2.5, and the reason is shown to the user.
    // A row can also ask for several letters at once. ["cs", -2.5, ...] only counts for an item that has both "c" and
    // "s". Example: Channeled Greed hurts Hildryn, because she needs her shields and uses channeled abilities.
    // Letters after a "!" must be missing. ["c!n", ...] counts for channeled abilities ("c") that cost energy, but not
    // for Hildryn, who pays with shields ("n" = uses no energy).
    // ---------------------------------------------------------------------------------------------------------

    // Tells whether an item has every letter of a row. An empty text asks for nothing, so it fits every item.
    const hasAll = (itemTraits, letters) => {
      const [wanted, unwanted = ""] = letters.split("!");
      return [...wanted].every(letter => itemTraits.includes(letter))
        && ![...unwanted].some(letter => itemTraits.includes(letter));
    };

    // Picks the rows whose letters the item has, and turns them into score reasons. "source" is the name of the
    // rule that caused them. "factor" scales the size (used to make mission twists count less than restrictions).
    const matching = (table, itemTraits, source, factor = 1) => (table || [])
      .filter(row => hasAll(itemTraits, row[0]))
      .map(row => ({ v: row[1] * factor, t: row[2], q: source }));

    // Turns mission twist names (deviations) and risk names into their rule records from data/rules.js.
    const conditionRules = conditionNames => (conditionNames || [])
      .map(name => [...rules.deviations, ...rules.risks].find(rule => rule.n === name))
      .filter(Boolean);

    // The weekly buff belongs to one slot. Every offered item of that slot gets it, so it does not change the order
    // inside the slot. But a slot with a buff is worth more, so skipping it costs more.
    // The buff can also fit the traits of an item, or work well with an active restriction. Example: "+200% Ability
    // Duration" helps a frame with timed abilities (trait d), and helps even more under "Abbreviated Abilities".
    function fromBuff(slot, itemTraits, buffKey, activeNames) {
      const buff = (rules.buffs || []).find(b => b.k === buffKey && b.s.includes(slot));
      if (!buff) return [];
      const withRestriction = buff.c
        .filter(combo => activeNames.includes(combo[0]) && hasAll(itemTraits, combo[1]))
        .map(combo => ({ v: combo[2], t: combo[3], q: `${buff.n} with ${combo[0]}` }));
      return [
        { v: buff.v, t: "weekly buff for this slot", q: buff.n },
        ...matching(buff.w, itemTraits, buff.n),
        ...withRestriction,
      ];
    }

    // ---------------------------------------------------------------------------------------------------------
    // SECTION 4: Score one item.
    // slot: F, P, S or M. name: the item family. Options:
    //  mods: the restrictions that apply. conditions: mission twists and risks of the week.
    //  status: "g" you have it built, "o" you own it without a build, "x" you do not own it.
    //  buff: key of the weekly buff of this slot (see data/rules.js).
    // The answer has: v (the total number), r (the list of reasons, biggest first), t (trait letters).
    // Example: Dante relies on his own Overguard (trait o). Under Dropped Guard (75% less Overguard) he loses 2.5,
    // so a frame like Revenant, who does not rely on Overguard, can win instead.
    // ---------------------------------------------------------------------------------------------------------
    function score(slot, name, { mods = [], conditions = [], status, buff } = {}) {
      const item = info.get(slot + name);
      if (!item) return null;
      const reasons = [...fromThread(slot, name)];
      const traitField = slot === "F" ? "w" : "wf"; // rules have one table for frames (w) and one for weapons (wf)
      // Kuva, Tenet and Coda weapons are the "adversary" versions. Their variant names tell us if one exists.
      const adversary = slot === "F" ? [] : item.v.filter(variant => /\b(Kuva|Tenet|Coda)\b/.test(variant));
      if (slot === "F" && item.t.includes("G")) {
        reasons.push({ v: weights.fragile, t: "no lasting protection of its own" });
      }
      if (slot !== "F") reasons.push(...fromUsage(item));
      // The few Warframes that most players choose freely in EDA and ETA (numbers of the developers, July 2026).
      const favorite = slot === "F" && (rules.favorites || {})[name];
      if (favorite) reasons.push({ v: weights.favorite, t: `used in ${favorite} of all EDA and ETA runs, says the developer` });
      if (slot !== "F" && item.i) reasons.push({ v: weights.incarnon, t: "has an Incarnon form" });
      if (adversary.length) reasons.push({ v: weights.adversary, t: adversary.join(" / ") + " counts too" });
      if (status === "g") reasons.push({ v: weights.built, t: "you have it built" });
      if (status === "o") reasons.push({ v: weights.unbuilt, t: "no build yet" });
      // Mission twists count only 70% as much as restrictions (factor 0.7).
      for (const rule of conditionRules(conditions)) reasons.push(...matching(rule[traitField], item.t, rule.n, 0.7));
      for (const mod of rules.mods) {
        if (mods.includes(mod.n)) reasons.push(...matching(mod[traitField], item.t, mod.n));
      }
      reasons.push(...fromBuff(slot, item.t, buff, [...mods, ...conditions]));
      return {
        n: name,
        s: slot,
        v: reasons.reduce((sum, reason) => sum + reason.v, 0),
        // Reasons smaller than 0.05 are too small to show. The rest is sorted with the biggest effect first.
        r: reasons.filter(reason => Math.abs(reason.v) >= 0.05).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)),
        t: item.t,
      };
    }

    // How much it costs to keep a restriction instead of skipping it. Each restriction has a base cost "l" (its
    // load) in data/rules.js. Restrictions that players often skip cost a bit more (0.1 per skip, at most 0.6).
    // When you play alone, Transference Distortion and Powerless hurt more, so their cost grows by the solo factor.
    const burden = (modName, solo) => {
      const mod = rules.mods.find(m => m.n === modName);
      const soloFactor = solo && /Transference|Powerless/.test(modName) ? weights.solo : 1;
      return (mod.l + Math.min(0.6, 0.1 * (skipped[modName] || 0))) * soloFactor;
    };

    // ---------------------------------------------------------------------------------------------------------
    // SECTION 5: The recommendation.
    // input: { F, P, S, M: names offered this week (one list per slot), X: backup Warframes, spare: backup
    //          weapons { P, S, M }, mods: the four restrictions, conditions: twists and risks, owned: item states, goal: wanted points, solo: true
    //          if playing alone, buffs: { F, P, S, M: key of the weekly buff } }.
    // The code tries plans. A plan is a choice of what to skip. It skips nothing, or one thing, or two ...
    // up to what the goal allows. Every skipped slot or restriction costs 3 points of the maximum 37.
    // Each plan gets a total (best items, minus the cost of the restrictions you keep) and the best total wins.
    // ---------------------------------------------------------------------------------------------------------
    function recommend(week) {
      // Only names the data files know are used, each one once. So an item that a game patch renamed, or a wrong entry
      // in saved data, cannot stop the app.
      const known = (names, isKnown) => [...new Set(names || [])].filter(isKnown);
      const knownItems = (slot, names) => known(names, name => info.has(slot + name));
      const input = { ...week, spare: {}, X: knownItems("F", (week || {}).X) };
      for (const slot of "FPSM") input[slot] = knownItems(slot, input[slot]);
      for (const slot of "PSM") input.spare[slot] = knownItems(slot, ((week || {}).spare || {})[slot]);
      input.mods = known(input.mods, name => rules.mods.some(mod => mod.n === name));
      const stateOf = (slot, name) => (input.owned || {})[slot + name]; // "g", "o", "x" or nothing
      // Offered items you own (state "x" means you do not own it, so it cannot be used).
      const usable = slot => input[slot].filter(name => stateOf(slot, name) !== "x");
      const slots = [..."FPSM"].filter(slot => input[slot].length); // slots with offered items
      const open = [..."FPSM"].filter(slot => !input[slot].length); // slots not filled in yet
      // A slot where you own nothing must be skipped. It is "forced" into every plan.
      const forced = slots.filter(slot => !usable(slot).length);
      // Backup frames are used only when the frame slot is skipped (the offered frames are then not needed).
      const backup = input.X.filter(name => stateOf("F", name) !== "x");
      // Backup weapons work the same way. A weapon that is offered this week is no backup, it counts as offered.
      const spare = slot => input.spare[slot]
        .filter(name => stateOf(slot, name) !== "x" && !input[slot].includes(name));
      // Everything that can be skipped: the slots and the restrictions.
      const requirements = [...slots.map(slot => ({ s: slot })), ...input.mods.map(mod => ({ m: mod }))];
      if (!slots.length) return { empty: true, open };

      // A Warframe with its own damage source (trait x) brings damage, and it needs the weapons less: the best weapon
      // then counts only 60%. This turns both into one reason of the Warframe, a plus or a minus. Example: with a weapon
      // of 1.0 the Warframe gains 0.16, with a very good one of 5.0 it loses 0.8, because it wastes that weapon.
      const withOwnDamage = (frame, main) => {
        if (!frame.t.includes("x")) return frame;
        const value = weights.frameDamage - (main ? main.v * weights.mainWeapon * 0.4 : 0);
        const text = value < 0 ? "deals the damage itself, so your best weapon counts less" : "deals the damage itself";
        const reasons = Math.abs(value) < 0.05 ? frame.r : [...frame.r, { v: value, t: text }]
          .sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
        return { ...frame, v: frame.v + value, r: reasons };
      };

      // Works out the best loadout for one plan. "skip" lists what the plan leaves out.
      // Answer: null when no loadout is possible, else the loadout with its total and its points.
      const evaluate = skip => {
        const mods = input.mods.filter(mod => !skip.some(x => x.m === mod)); // restrictions you keep
        const isSkipped = slot => skip.some(x => x.s === slot);
        // Scores every item of a list and puts the best first. A skipped slot loses its weekly buff.
        const ranked = (slot, list) => list
          .map(name => score(slot, name, {
            mods,
            conditions: input.conditions,
            status: stateOf(slot, name),
            buff: isSkipped(slot) ? null : (input.buffs || {})[slot],
          }))
          .sort((x, y) => highFirst(x.v, y.v, x.n, y.n));
        const weapons = {}, parts = [];
        for (const slot of "PSM") {
          if (!slots.includes(slot)) continue;
          if (isSkipped(slot)) {
            // A skipped weapon slot means you may bring anything. That is worth a flat 3 points. If you named
            // backup weapons, the best of them is shown. It can be worth more than 3 points, but never less.
            const ownBest = ranked(slot, spare(slot))[0];
            weapons[slot] = ownBest
              ? { ...ownBest, spare: true, v: Math.max(3, ownBest.v) }
              : { s: slot, free: true, v: 3, r: [], n: "free choice" };
          } else {
            weapons[slot] = ranked(slot, usable(slot))[0];
          }
          if (!weapons[slot]) return null;
          parts.push(weapons[slot]);
        }
        parts.sort((x, y) => highFirst(x.v, y.v, x.n, y.n)); // the best weapon counts as the main weapon
        const weaponValue = parts.reduce((sum, part, index) => (
          sum + part.v * (index ? weights.sideWeapon : weights.mainWeapon)
        ), 0);
        // The Warframe comes last, because its value depends on the best weapon.
        const frame = slots.includes("F")
          ? ranked("F", isSkipped("F") ? backup : usable("F"))
            .map(candidate => withOwnDamage(candidate, parts[0]))
            .sort((x, y) => highFirst(x.v, y.v, x.n, y.n))[0]
          : null;
        if (slots.includes("F") && !frame) return null;
        const burdens = mods.reduce((sum, mod) => sum + burden(mod, input.solo), 0);
        return {
          frame,
          weapons,
          main: parts[0] || null,
          own: Boolean(frame && frame.t.includes("x")), // the screen says that the Warframe deals the main damage
          skip,
          mods,
          total: (frame ? frame.v : 0) + weaponValue - burdens,
          points: 37 - 3 * skip.length,
        };
      };

      // All ways to pick "count" things out of the requirements, each way only once. Example: with A, B and C and
      // count 2 it gives [A,B], [A,C], [B,C].
      const combinations = (count, from = 0) => count === 0
        ? [[]]
        : requirements.slice(from).flatMap((requirement, index) =>
          combinations(count - 1, from + index + 1).map(rest => [requirement, ...rest]));
      // The skipped slots and restrictions of a plan as one text, to decide between plans that are equally good.
      const skipText = plan => plan.skip.map(x => x.s || x.m).sort().join();
      // All plans that skip exactly "count" things, best first. Plans that skip too little (forced slots left in)
      // and plans without a possible loadout are dropped.
      const plansWith = count => combinations(count)
        .filter(plan => forced.every(slot => plan.some(x => x.s === slot)))
        .map(evaluate)
        .filter(Boolean)
        .sort((x, y) => highFirst(x.total, y.total, skipText(x), skipText(y)));

      // Every skip costs 3 points. The goal tells how many skips we may afford. 37 - 34 = 3, so one skip is allowed.
      const allowed = Math.floor((37 - (input.goal || 34)) / 3);
      let list = [], missed = false;
      for (let count = 0; count <= allowed; count++) list.push(...plansWith(count));
      // If nothing fits (for example a forced slot needs more skips than allowed), more skips are tried, and
      // "missed" tells the screen that the goal could not be reached.
      for (let count = allowed + 1; !list.length && count <= requirements.length; count++) {
        list = plansWith(count);
        missed = true;
      }
      // Best total first. If totals are equal, more points win.
      list.sort((x, y) => (
        highFirst(x.total, y.total) || y.points - x.points || highFirst(0, 0, skipText(x), skipText(y))
      ));
      if (!list.length) return { empty: true, open, forced };

      const best = list[0], base = evaluate([]); // base: the plan without any skip
      // For each single skip: how much the total changes against "no skip". It tells which skip hurts least.
      // When the skip is a slot, the backup item that would be used is named too.
      const backupIn = plan => {
        const slot = plan.skip[0].s;
        if (slot === "F") return plan.frame.n;
        return slot && plan.weapons[slot].spare ? plan.weapons[slot].n : null;
      };
      const gains = base
        ? plansWith(1)
          .map(plan => ({
            ...plan.skip[0],
            gain: plan.total - base.total,
            backup: backupIn(plan),
          }))
          .sort((x, y) => highFirst(x.gain, y.gain, x.s || x.m, y.s || y.m))
        : [];
      // The full ranking per slot, scored under the restrictions of the best plan. Items you do not own come last.
      const ranking = {};
      for (const slot of slots) {
        ranking[slot] = input[slot]
          .map(name => {
            const item = score(slot, name, {
              mods: best.mods,
              conditions: input.conditions,
              status: stateOf(slot, name),
              buff: (input.buffs || {})[slot],
            });
            return { ...(slot === "F" ? withOwnDamage(item, best.main) : item), missing: stateOf(slot, name) === "x" };
          })
          .sort((x, y) => x.missing - y.missing || highFirst(x.v, y.v, x.n, y.n));
      }
      // "near" names the second best item of a slot when it is almost as good as the first one, for example
      // { F: "Valkyr" }. The scores are not exact enough to tell two such items apart: in the runs of the thread players
      // took the second one about as often (see "How well do the scores fit?" in data/README.md). A slot that is
      // skipped, or whose second item you do not own, is left out.
      const near = {};
      for (const slot of slots) {
        const [first, second] = ranking[slot];
        if (!second || second.missing || first.missing || best.skip.some(x => x.s === slot)) continue;
        if (first.v - second.v <= (slot === "F" ? weights.closeFrame : weights.closeWeapon)) near[slot] = second.n;
      }
      return { ...best, open, forced, missed, gains, ranking, near };
    }

    // ---------------------------------------------------------------------------------------------------------
    // SECTION 6: Find similar runs.
    // Takes the result of recommend() and the mode ("EDA" or "ETA"). It gives up to "max" past runs that look
    // most like the recommendation, so that you can see that real players did something alike.
    // Points: 3 for the same frame, 1.5 for each same weapon, 0.6 for each shared restriction, 0.5 for the same
    // mode and 0.2 for a run with a note. A run that shares no item with the recommendation is left out.
    // Equal points: the newer run first.
    // ---------------------------------------------------------------------------------------------------------
    function similar(result, mode, max = 5) {
      if (!result || result.empty) return [];
      return runs.map(run => {
        let points = 0;
        if (result.frame && run.f && family(run.f, "F") === result.frame.n) points += 3;
        for (const slot of "PSM") {
          const pick = result.weapons[slot];
          if (pick && !pick.free && run[slot] && family(run[slot], slot) === pick.n) points += 1.5;
        }
        if (!points) return null;
        const sharedMods = (run.r || []).filter(mod => result.mods.includes(mod));
        return {
          c: run,
          r: sharedMods,
          p: points + sharedMods.length * 0.6 + (run.m === mode ? 0.5 : 0) + (run.note ? 0.2 : 0),
        };
      })
        .filter(Boolean)
        .sort((x, y) => y.p - x.p || (y.c.d > x.c.d ? 1 : -1))
        .slice(0, max);
    }

    // ---------------------------------------------------------------------------------------------------------
    // SECTION 7: Pick the tips that fit.
    // Tips are only shown, they do not change any score. A tip can be wrong for some weeks or some Warframes:
    //   off  it stops working under a restriction. Example: "call your on-call crew" is "off" under Gear Embargo,
    //        because that restriction blocks the crew. For a mission tip it can also be a twist or a risk.
    //   with it only makes sense when all of these are active. Example: a tip for Vamp Rock together with Vampyric Liminus.
    //   f    it needs a Warframe with this trait letter. Example: Arcane Persistence needs a lot of armor ("A").
    //   no   it does nothing for a Warframe with one of these letters. Example: energy arcanes and Hildryn ("n").
    // "mods" are the restrictions you keep (for a mission tip also its twist and risks), "frame" is the name of the Warframe you take (it can be left out).
    // tips.fits(tip, mods, frame) answers yes or no for one tip. tips.of(name, mods, frame) gives the fitting tips of
    // one restriction, and with an empty name the tips that are good every week. Tips about one arcane or mod come last.
    // ---------------------------------------------------------------------------------------------------------
    const fits = (tip, mods, frame) => {
      const traits = (info.get("F" + frame) || {}).t;
      return !(tip.off || []).some(name => mods.includes(name))
        && (tip.with || []).every(name => mods.includes(name))
        && (traits === undefined || ((!tip.f || traits.includes(tip.f)) && ![...(tip.no || "")].some(letter => traits.includes(letter))));
    };
    const tips = {
      fits,
      of: (name, mods, frame) => (rules.tips || [])
        .filter(tip => tip.r === name && fits(tip, mods, frame))
        .sort((x, y) => Boolean(x.a) - Boolean(y.a)),
    };

    // The tools other files may use.
    return { norm, find, family, info, score, recommend, similar, evidence, tips, counts, skipped };
  }
  // In the browser the tool is available as window.Engine. In Node, require("./engine.js") gives it.
  root.Engine = Engine;
  if (typeof module !== "undefined") module.exports = Engine;
})(typeof window !== "undefined" ? window : globalThis);
