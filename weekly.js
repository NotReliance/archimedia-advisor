// Turns the answer of https://api.warframestat.us/pc/archimedeas into weeks in the shape of week() in app.js.
// No DOM access. Runs in the browser and in Node (see test/weekly.js).
// The answer is untrusted: only names that already exist in data/rules.js come out of here.
(function (root) {
  const TYPES = { CT_LAB: "EDA", CT_HEX: "ETA" };

  // Internal key -> name in the app. Map by key, the names in the API can be wrong.
  // Sources: W = Warframe Wiki, page "World State" (Internal Name / UI Name tables),
  // F = WFCD warframe-worldstate-data, data/languages.json, S = in-game screenshot of the week of 28 December 2026.
  // A key that is not listed falls back to the name in the API, but only if the app knows that name exactly.
  const KEYS = {
    missions: {
      // F: data/missionTypes.json turns MT_* into these names, W: table "MissionType". The API sends the F name as key.
      "*": { Extermination: "Exterminate", MT_EXTERMINATION: "Exterminate" },
      EDA: {
        Defense: "Mirror Defense", MT_DEFENSE: "Mirror Defense", // S
        Assassination: "Assassination (Fragmented)", MT_ASSASSINATION: "Assassination (Fragmented)",
        Disruption: "Disruption", MT_ARTIFACT: "Disruption",
        Survival: "Survival", MT_SURVIVAL: "Survival",
        Alchemy: "Alchemy", MT_ALCHEMY: "Alchemy"
      },
      ETA: {
        Defense: "Stage Defense", MT_DEFENSE: "Stage Defense", // S
        Assassination: "Assassination (Tank)", MT_ASSASSINATION: "Assassination (Tank)",
        "Legacyte Harvest": "Legacyte Harvest", MT_ENDLESS_CAPTURE: "Legacyte Harvest"
        // Hell-Scrub: no key found in W or F, falls back to the name.
      }
    },
    deviations: {
      "*": { FortifiedFoes: "Sealed Armor" }, // W, F
      EDA: {
        AlchemicalShields: "Alchemical Invulnerability", // W, F
        DoubleTrouble: "Double Demolishers", // W (F says "Double Trouble")
        DuoAssassination: "The Fragmented Two", // W
        EnemyLink: "Damage Link", // W
        EnvironmentalSystem: "Hazardous Areas", // W
        EximusGrenadiers: "Eximus Amphors", // W, F, S
        FragileNodes: "Unified Purpose", // W, F
        GrowingIncursion: "Fissure Cascade", // W, F
        HarshWords: "Barbed Glyphs", // W, F, S
        HostileSecurity: "Eroding Senses", // W, F (W lists the same key for ETA as "Disruptive Sounds", so EDA only)
        HungryPillars: "Radioactive Breakdown", // W
        InfiniteTide: "Relentless Tide", // W, F, S
        LostInTranslation: "Glyph Inflation", // W, F
        MisguidedInstructions: "Glyph Trap", // W
        NecramechActivation: "Necramech Influx", // W, F
        NecramechLockout: "Hostile Support", // W
        Reinforcements: "Coordinated Front", // W, F
        SameTeam: "Angelic Cohort", // W
        StickyFingers: "Engorged Gruzzlings", // W, F
        UnpoweredCapsules: "Parasitic Towers", // W, F
        VolatileGrenades: "Hazardous Goods" // W, F
      },
      ETA: {
        ChemicalNoise: "Noise Suppression", // W, F
        ContaminationZone: "Hold Your Breath", // W, F
        DisruptiveSounds: "Vamp Rock", // W, S (F says "Vampire Rock")
        DoubleTroubleLegacyte: "Mitosis", // W, F, S
        EscalateImmediately: "Cache Crash", // W, F
        ExplosiveEnergy: "Miasmite Mash", // W, F
        GestatingTumors: "Sporogenesis", // W, F
        HighScalingLegacyte: "Growth Hormones", // W, F
        MutatedEnemies: "Parallel Evolution", // W, F
        TankReinforcements: "Reinforcements", // W, F
        TankStrongArmor: "Thermian Plating", // W, F
        TankSuperToxic: "Toxic Tank", // W, F
        TechrotConjunction: "Pile-On" // W, F
      }
    },
    risks: {
      "*": {
        AcceleratedEnemies: "Bold Venture", // W, F, S
        AntiMaterialWeapons: "Commanding Culverins", // W, F, S
        ArcadeAutomata: "Arcade Automata", // W, F
        ArtilleryBeacons: "Artillery Beacons", // W, F
        BalloonFest: "Balloonfest", // W, F, S
        CompetitionSpillover: "Competitive Streak", // W, F, S
        Deflectors: "Fortified Foes", // W, F, S
        DrainingResiduals: "Devil's Bargain", // W, F
        EfervonFog: "Dense Fog", // W, F
        EnemyElementalEnhancement: "Elemental Potency", // W
        ExplosiveCrawlers: "Explosive Potential", // W, F
        ExplosiveSummer: "Excessive Explosives", // W, F
        Scaldra: "Scaldra Speed Run", FactionSwarm_Scaldra: "Scaldra Speed Run", // W, F, S
        Techrot: "Techrot Speed Run", FactionSwarm_Techrot: "Techrot Speed Run", // W, F
        FallFog: "Foggy Fall", // W, F
        HeavyWarfare: "Heavy Warfare", // W, F
        HostileOvergrowth: "It's Alive", // W, F
        InfectedTechrot: "Corrupted Flesh", // W, F
        JadeSpring: "Jade Spirits", // W, F
        MagneticHounds: "Alluring Arcocanids", EMPBlackHole: "Alluring Arcocanids", // W, F, S
        MeleeOnlyEnemies: "Close Quarters", // W
        MiasmiteHive: "Miasmite Swarm", // W, F
        MurmurIncursion: "Beyond The Wall", // W, F
        PointBlank: "Myopic Munitions", // W, F
        Quicksand: "Entanglement", // W, F
        RangedOnlyEnemies: "Ranged Engagements", // W
        RegeneratingEnemies: "Hostile Regeneration", // W, F, S
        SentientAdaptation: "Adaptive Aberrations", // W
        ShieldedFoes: "Bolstered Belligerents", // W, F, S
        Vanquisher: "Eximus Reinforcements", // W
        VoidAberration: "Vampyric Liminus", // W, F, S
        Voidburst: "Postmortal Surges", // W, F, S
        WinterFrost: "Thick Ice" // W, F
      }
    },
    mods: {
      "*": {
        AbilityLockout: "Powerless", // W, F
        AnemicShields: "Anemic Shields", // F
        AntiGuard: "Dropped Guard", // W, F, S
        AoeDebuff: "Low Yield", // F
        Armorless: "Fractured Armor", // W, F
        ChannelDrain: "Channeled Greed", // F
        ComboCountChance: "Dull Blades", DullBlades: "Dull Blades", // W, F
        ContactDamage: "Secondary Wounds", // W, F
        DecayingFlesh: "Permanent Injury", // W, F, S
        EnergyStarved: "Constricted", // W, S (F says "Energy Exhaustion")
        Exhaustion: "Energy Exhaustion", // W, F
        Framecurse: "Framecurse Syndrome", // W, F
        Gearless: "Gear Embargo", // W, F
        InfectedWounds: "Infected Wounds", // F, S
        Knifestep: "Knifestep Syndrome", // W, F, S
        MaxAmmo: "Undersupplied", Undersupplied: "Undersupplied", // W, F
        NoPets: "No Pets Allowed", // F
        OperatorLockout: "Transference Distortion", // W, F
        OverSensitive: "Hypersensitive", // W, F
        RangeDebuff: "Shortened Reach", // F, S
        ShieldDelay: "Lethargic Shields", // W, F
        Starvation: "Ammo Deficit", // W, F, S
        TimeDilation: "Abbreviated Abilities", // W, F
        VoidEnergyOverload: "Ability Overload", // W, F
        Withering: "Untreatable" // W, F
      }
    }
  };

  const own = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : "";
  const str = x => typeof x === "string" ? x.slice(0, 80) : "";
  const inMode = (x, mode) => !x.m || x.m === "*" || x.m === mode;
  const modeOf = e => e && typeof e === "object" ? own(TYPES, str(e.typeKey || e.type).replace(/\s+/g, "")) : "";
  const time = x => { const t = Date.parse(str(x)); return Number.isFinite(t) ? new Date(t).toISOString() : ""; };

  // One field: proven key first, then the exact name, else empty. allowed: names the app knows here.
  function pick(kind, mode, x, allowed) {
    if (!x || typeof x !== "object") return "";
    const key = str(x.key), byKey = own(KEYS[kind][mode], key) || own(KEYS[kind]["*"], key);
    if (byKey) return allowed.includes(byKey) ? byKey : "";
    const name = str(x.name);
    return allowed.includes(name) ? name : "";
  }

  // One API entry -> { missions, mods, activation, expiry, unknown }. unknown lists positions, never API text.
  function entry(e, mode, rules) {
    const unknown = [], list = (a, n) => Array.isArray(a) ? a.slice(0, n) : [];
    const missionNames = [...new Set(rules.missions.filter(m => inMode(m, mode)).map(m => m.n))];
    const riskNames = rules.risks.filter(r => inMode(r, mode)).map(r => r.n);
    const modNames = rules.mods.map(m => m.n);
    const missions = [0, 1, 2].map(i => {
      const a = list(e.missions, 3)[i] || {}, at = `mission ${i + 1}`;
      const n = pick("missions", mode, { key: a.missionTypeKey, name: a.missionType }, missionNames);
      if (!n) unknown.push(at);
      const devs = rules.deviations.filter(d => inMode(d, mode) && (d.z === "*" || !n || d.z === n)).map(d => d.n);
      const dev = pick("deviations", mode, a.deviation, devs);
      if (!dev) unknown.push(`${at} deviation`);
      const risks = [0, 1].map(j => {
        const r = pick("risks", mode, list(a.risks, 2)[j], riskNames);
        if (!r) unknown.push(`${at} risk ${j + 1}`);
        return r;
      });
      return { n, dev, risks };
    });
    const mods = [];
    list(e.personalModifiers, 4).forEach((x, i) => { const m = pick("mods", mode, x, modNames); m && !mods.includes(m) ? mods.push(m) : unknown.push(`restriction ${i + 1}`); });
    for (let i = list(e.personalModifiers, 4).length; i < 4; i++) unknown.push(`restriction ${i + 1}`);
    return { missions, mods, activation: time(e.activation), expiry: time(e.expiry), unknown };
  }

  // The whole answer -> { EDA: {...}, ETA: {...} }. Modes the answer does not contain are left out.
  function parse(answer, rules) {
    const out = {};
    for (const e of Array.isArray(answer) ? answer : []) {
      const mode = modeOf(e);
      if (mode && !out[mode]) out[mode] = entry(e, mode, rules);
    }
    return out;
  }

  // An entry can be used if it has started and not expired yet.
  const valid = (w, now) => Boolean(w && w.expiry && Date.parse(w.expiry) > now && (!w.activation || Date.parse(w.activation) <= now));

  const Weekly = { URL: "https://api.warframestat.us/pc/archimedeas", KEYS, parse, valid };
  root.Weekly = Weekly;
  if (typeof module !== "undefined") module.exports = Weekly;
})(typeof window !== "undefined" ? window : globalThis);
