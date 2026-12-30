/*
  WHAT THIS FILE IS FOR
  This file translates the weekly game data from the community server (api.warframestat.us) into the exact
  format this app uses. It has no access to the screen.
  Because the data comes from an outside server we do not control, this file treats it as untrusted: only
  mission, deviation, risk and restriction names that already exist in data/rules.js can ever come out of here.

  WHEN IT RUNS
  In the browser, whenever you click "Load this week". Also in Node, where test/weekly.js checks it against
  a saved sample answer.

  WHAT GOES IN
  - answer: the raw list returned by https://api.warframestat.us/pc/archimedeas
  - rules: the known missions, deviations, risks and restrictions from data/rules.js

  WHAT COMES OUT
  An object called Weekly with four parts:
  - URL: the web address to download this week's data from
  - KEYS: the lookup tables from internal game keys to the English names used in the app
  - parse(answer, rules): turns the server answer into { EDA: {...}, ETA: {...} }
  - valid(entry, now): tells whether a downloaded week has started and has not expired yet
*/
(function (root) {
  // Maps the server's internal mode codes to our two modes:
  // CT_LAB is the Sanctum Anatomica lab (Deep Archimedea, EDA), CT_HEX is The Hex (Temporal Archimedea, ETA).
  const TYPES = { CT_LAB: "EDA", CT_HEX: "ETA" };

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 1: Lookup tables from internal game keys to app names.
  // This code maps internal keys (like "AntiGuard") to the exact English names in data/rules.js (like
  // "Dropped Guard"), so that wrong or outdated display names from the server do not break matching.
  // Sources: W = Warframe Wiki, page "World State" (Internal Name / UI Name tables),
  // F = WFCD warframe-worldstate-data, data/languages.json, S = in-game screenshot of the week of 28 Dec 2026.
  // Under each category, "*" applies to both modes, while "EDA" and "ETA" apply only to that mode.
  // A key that is not listed falls back to the name in the API, but only if the app knows that name exactly.
  // ---------------------------------------------------------------------------------------------------------
  const KEYS = {
    missions: {
      // F: data/missionTypes.json turns MT_* into these names, W: table "MissionType".
      // The API sends the F name as key.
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
        // W lists HostileSecurity for ETA as "Disruptive Sounds", so this mapping is for EDA only.
        HostileSecurity: "Eroding Senses", // W, F
        HungryPillars: "Radioactive Breakdown", // W
        InfiniteTide: "Relentless Tide", // W, F, S
        LostInTranslation: "Glyph Inflation", // W, F
        MisguidedInstructions: "Glyph Trap", // W
        NecramechActivation: "Necramech Influx", // W, F
        NecramechLockout: "Hostile Support", // W
        Reinforcements: "Coordinated Front", // W, F
        SameTeam: "Angelic Cohort", // W, F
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

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 2: Small safety helpers for reading untrusted data.
  // These helpers make sure strange values from the server (missing fields, huge strings, bad dates) never
  // crash the app or sneak unexpected text into the state.
  // ---------------------------------------------------------------------------------------------------------

  // Safely reads a key directly from a lookup table (ignores built-in JavaScript properties like "toString").
  const own = (table, key) => (
    table && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : ""
  );

  // Keeps only plain text and cuts it off at 80 characters, so huge or non-text values are ignored.
  const str = value => (typeof value === "string" ? value.slice(0, 80) : "");

  // Checks whether a rule from data/rules.js applies to this mode ("*" means both EDA and ETA).
  const inMode = (rule, mode) => !rule.m || rule.m === "*" || rule.m === mode;

  // Reads the mode ("EDA" or "ETA") from one server entry, removing spaces before looking it up in TYPES.
  const modeOf = item => (
    item && typeof item === "object" ? own(TYPES, str(item.typeKey || item.type).replace(/\s+/g, "")) : ""
  );

  // Turns a date string from the server into a standard ISO timestamp (like "2026-12-28T00:00:00.000Z"),
  // or returns "" if the date is invalid.
  const time = value => {
    const parsed = Date.parse(str(value));
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : "";
  };

  // ---------------------------------------------------------------------------------------------------------
  // SECTION 3: Translate and check each field.
  // ---------------------------------------------------------------------------------------------------------

  // Picks one valid app name for a single server item (a mission, deviation, risk or restriction).
  // It checks the known key table first (for this mode, then "*"), and only falls back to the server's text
  // name if that exact name is in the "allowed" list from data/rules.js. Otherwise it returns "".
  function pick(kind, mode, rawItem, allowed) {
    if (!rawItem || typeof rawItem !== "object") return "";
    const key = str(rawItem.key);
    const byKey = own(KEYS[kind][mode], key) || own(KEYS[kind]["*"], key);
    if (byKey) return allowed.includes(byKey) ? byKey : "";
    const name = str(rawItem.name);
    return allowed.includes(name) ? name : "";
  }

  // Translates one mode entry (either EDA or ETA) into { missions, mods, activation, expiry, unknown }.
  // There are always 3 missions (each with 1 deviation and 2 risks) and up to 4 restrictions.
  // Anything not recognized is recorded only by its position (like "mission 2 deviation"), never by copying
  // raw text from the outside server.
  function entry(rawEntry, mode, rules) {
    const unknown = [];
    const list = (array, max) => (Array.isArray(array) ? array.slice(0, max) : []);
    const missionNames = [...new Set(rules.missions.filter(m => inMode(m, mode)).map(m => m.n))];
    const riskNames = rules.risks.filter(r => inMode(r, mode)).map(r => r.n);
    const modNames = rules.mods.map(m => m.n);

    const missions = [0, 1, 2].map(index => {
      const rawMission = list(rawEntry.missions, 3)[index] || {};
      const label = `mission ${index + 1}`;
      const missionName = pick(
        "missions",
        mode,
        { key: rawMission.missionTypeKey, name: rawMission.missionType },
        missionNames
      );
      if (!missionName) unknown.push(label);

      // Only deviations that fit this mode and this mission (or "*" for any mission) are allowed.
      const allowedDevs = rules.deviations
        .filter(d => inMode(d, mode) && (d.z === "*" || !missionName || d.z === missionName))
        .map(d => d.n);
      const dev = pick("deviations", mode, rawMission.deviation, allowedDevs);
      if (!dev) unknown.push(`${label} deviation`);

      const risks = [0, 1].map(riskIndex => {
        const risk = pick("risks", mode, list(rawMission.risks, 2)[riskIndex], riskNames);
        if (!risk) unknown.push(`${label} risk ${riskIndex + 1}`);
        return risk;
      });
      return { n: missionName, dev, risks };
    });

    const mods = [];
    const rawMods = list(rawEntry.personalModifiers, 4);
    rawMods.forEach((rawMod, index) => {
      const modName = pick("mods", mode, rawMod, modNames);
      if (modName && !mods.includes(modName)) {
        mods.push(modName);
      } else {
        unknown.push(`restriction ${index + 1}`);
      }
    });
    // If the server sent fewer than 4 restrictions, note the missing slots as unknown too.
    for (let index = rawMods.length; index < 4; index++) {
      unknown.push(`restriction ${index + 1}`);
    }
    return {
      missions,
      mods,
      activation: time(rawEntry.activation),
      expiry: time(rawEntry.expiry),
      unknown
    };
  }

  // Translates the whole server answer into { EDA: {...}, ETA: {...} }.
  // Modes that are missing from the answer are left out, and duplicate modes are ignored after the first.
  function parse(answer, rules) {
    const out = {};
    for (const rawEntry of Array.isArray(answer) ? answer : []) {
      const mode = modeOf(rawEntry);
      if (mode && !out[mode]) out[mode] = entry(rawEntry, mode, rules);
    }
    return out;
  }

  // Checks whether a parsed week can be used right now: it must have an expiry time in the future, and if it
  // has a start time ("activation"), that start time must already have passed.
  const valid = (weekEntry, now) => Boolean(
    weekEntry
    && weekEntry.expiry
    && Date.parse(weekEntry.expiry) > now
    && (!weekEntry.activation || Date.parse(weekEntry.activation) <= now)
  );

  // Expose the tool as window.Weekly in the browser and as module.exports in Node.
  const Weekly = { URL: "https://api.warframestat.us/pc/archimedeas", KEYS, parse, valid };
  root.Weekly = Weekly;
  if (typeof module !== "undefined") module.exports = Weekly;
})(typeof window !== "undefined" ? window : globalThis);
