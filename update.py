#!/usr/bin/env python3
# WHAT THIS FILE IS FOR
# The app learns from two kinds of data: the list of Warframes and weapons (data/items.js) and the runs other
# players posted in the forum thread (data/runs.js). This script keeps both up to date and checks that they are
# correct, so that the app does not work with typos or broken files.
#
# WHEN IT RUNS
# By hand, from a terminal, on the computer of the owner or of an agent: for example "python update.py --check".
# It never runs inside the app and never runs by itself. The app only reads the files this script writes.
#
# WHAT GOES IN
#  - a text file or forum pages (to read runs from), or a finished file with runs in JSON (new.json),
#  - or the item lists of the WFCD project on GitHub (to rebuild data/items.js),
#  - and the existing files in data/ (to check names against).
#
# WHAT COMES OUT
# Changed files in data/ (a copy of the old file is kept as .js.bak) and short messages in the terminal, for
# example "unknown (P): Boltorr" when a weapon name is not in the item list. "--check" ends with "Errors: 0" when
# all is fine. The only things sent over the internet are the questions to the local AI program (Ollama) and the
# downloads of forum pages, item lists and sent runs.
#
# Word list: a "slot" is one of F (Warframe), P (primary), S (secondary) or M (melee). A "run" is one report of a
# player: what they brought and how it went. A "variant" is a version of an item, like "Boltor Prime".
"""Update the data files of the Archimedea Advisor (Python standard library only).

  python update.py thread.txt          extract runs from copied thread text with a local LLM
  python update.py --pages 10-12       download pages of the forum thread and extract runs
  python update.py --json new.json     check finished JSON (Claude, Antigravity) and add it
  python update.py --items             reload frames and weapons from GitHub (WFCD)
  python update.py --usage             reload how much each weapon is used (Digital Extremes, once a year)
  python update.py --sent              fetch the runs that players sent in with the app
  python update.py --check             validate the existing data

Options: --model gemma4:12b   --ollama http://localhost:11434
"""
import argparse, datetime, html, json, re, shutil, sys, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE / "data"
# The forum thread with the player reports. %d is replaced by the page number.
THREAD = "https://forums.warframe.com/topic/1517346-your-edaeta-experience-this-week/page/%d/"
# Where the item lists come from: the public WFCD project, which collects game data.
WFCD = "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/"
# How much every weapon was used in 2025, published by Digital Extremes on https://www.warframe.com/en/community/stats .
# The file has shares of play time per Mastery Rank. A new file comes out once a year, change the year then.
USAGE = "https://www-static.warframe.com/repos/WarframeUsageData2025.json"
# The players we look at: Mastery Rank 20 to 30. They are the ones who play EDA and ETA.
USAGE_RANKS = [str(rank) for rank in range(20, 31)]
# The runs that players sent in with "Send anonymously" (see server/worker.js). Anybody may read them, they have no names.
SENT = "https://runs.archimedea.workers.dev/runs?after=%d"
MAX_ANSWER = 2_000_000  # letters in one answer of that address. 500 runs have about 300,000
MAX_SENT = 20_000  # new runs in one go. The server takes at most 300 a day
# Kitguns and Zaws are built from parts, and the usage file counts them by their main part.
KITGUN_PARTS = {"Catchmoon", "Gaze", "Rattleguts", "Sporelacer", "Tombfinger", "Vermisplicer"}
ZAW_PARTS = {"Balla", "Cyath", "Dehtat", "Dokrahm", "Kronsh", "Mewan", "Ooltha", "Plague Keewar", "Plague Kripath",
             "Rabvee", "Sepfahn"}
# Weapons that have an Incarnon form from the start. The others are found through their "Incarnon Genesis" item.
NATIVE_INCARNON = {"Felarx", "Innodem", "Laetum", "Phenmor", "Praedos", "Onos", "Ruvox", "Thalys"}
# Guns with area damage that WFCD does not mark as shot_type "AoE":
# - Komorex: 3.5x Zoom Radial Attack has no shot_type (https://wiki.warframe.com/w/Komorex)
# - Ignis: beam endpoint has a 3 m blast radius (https://wiki.warframe.com/w/Ignis)
# - Embolist: beam endpoint has a 1 m blast radius (https://wiki.warframe.com/w/Embolist)
EXTRA_AOE = {"Komorex", "Ignis", "Embolist"}
# Guns whose main fire recharges or needs no ammo pickups (b = 1), verified on the Warframe Wiki.
# Flux Rifle is left out because Tenet Flux Rifle replaces the battery with normal ammo clips.
BATTERY = {
    "Basmu", "Bubonico", "Cantare", "Cycron", "Enkaus", "Fulmin", "Grimoire",
    "Haalvu", "Hema", "Nataruk", "Plinx", "Riot-848", "Shedu"
}
# Guns with area damage only in their alt-fire, reload throw, zoom toggle, or Incarnon form (a = 2).
# Their normal main fire does not explode, verified against Module:Weapons/data on the Warframe Wiki.
ALT_AOE = {
    "Aeolak", "Alternox", "Ambassador", "Atomos", "Battacor", "Braton", "Bubonico",
    "Burston", "Catabolyst", "Cedo", "Corinth", "Despair", "Efv-8 Mars", "Enkaus",
    "Gammacor", "Gorgon", "Komorex", "Laetum", "Latron", "Miter", "Mutalist Quanta",
    "Onos", "Phantasma", "Plinx", "Quanta", "Scyotid", "Stahlta", "Strun", "Tetra",
    "Vectis", "Zylok"
}
# Main-fire explosion radius in meters (rad) for guns with a = 1, from Module:Weapons/data and Wiki pages.
# When variants differ, the highest variant's main-fire radius is stored (same rule as Warframe stats).
AOE_RADIUS = {
    "Acceltra": 5, "Aegrit": 9, "Afentis": 5.5, "Akarius": 7.8, "Angstrum": 3.6,
    "Astilla": 2.4, "Basmu": 1.7, "Castanas": 3.6, "Cyanex": 0.7, "Embolist": 1,
    "Epitaph": 10, "Evensong": 4, "Ferrox": 4, "Grimoire": 1, "Ignis": 3,
    "Javlok": 2.4, "Kompressa": 2.8, "Kulstar": 3.9, "Kuva Bramma": 8.3,
    "Kuva Chakkhurr": 2.9, "Lenz": 7.2, "Mutalist Cernos": 2.5, "Ogris": 7.9,
    "Opticor": 6, "Panthera": 1.6, "Penta": 6, "Pox": 2.8, "Proboscis Cernos": 7,
    "Riot-848": 1.5, "Scourge": 1.7, "Seer": 2.3, "Sepulcrum": 1.6, "Shedu": 6.6,
    "Simulor": 5, "Sonicor": 5, "Sporothrix": 2, "Staticor": 9.6, "Stug": 2,
    "Talons": 4, "Tenet Envoy": 8, "Tenet Spirex": 2, "Tonkor": 7, "Torid": 3,
    "Trumna": 1.6, "Zakti": 3.8, "Zarr": 7, "Zhuge": 2.6, "Zymos": 3.3
}
# The same for the guns of ALT_AOE: the radius of their alt-fire, reload throw, zoom or Incarnon explosion. Scyotid is
# left out: her snare reaches 15 m and is no explosion that radius mods change.
ALT_RADIUS = {
    "Aeolak": 7, "Alternox": 6, "Ambassador": 6, "Atomos": 7.9, "Battacor": 3.4, "Braton": 3, "Bubonico": 7,
    "Burston": 2, "Catabolyst": 7, "Cedo": 6, "Corinth": 9.8, "Despair": 4, "Efv-8 Mars": 3, "Enkaus": 8,
    "Gammacor": 5, "Gorgon": 5, "Komorex": 3.5, "Laetum": 2, "Latron": 4, "Miter": 3, "Mutalist Quanta": 4.4,
    "Onos": 3, "Phantasma": 4.8, "Plinx": 6, "Quanta": 0.5, "Stahlta": 7.2, "Strun": 4, "Tetra": 8, "Vectis": 6.7,
    "Zylok": 6
}
# Melee weapon classes (c), exact strings from Module:Weapons/data/melee on the Warframe Wiki.
# Dark Split-Sword (Heavy Blade or Dual Swords by stance) and Zaw (modular) have no single fixed class and omit c.
MELEE_CLASS = {
    "Assault Saw": ["Ghoulsaw"],
    "Blade and Whip": ["Dorrclave", "Jat Kusar", "Lacera", "Mios"],
    "Claws": ["Keratinos", "Ripkas", "Venka"],
    "Dagger": ["Ceramic Dagger", "Dark Dagger", "Heat Dagger", "Innodem", "Karyst", "Rumblejack", "Sheev"],
    "Dual Daggers": ["Ether Daggers", "Fang", "Nepheri", "Okina"],
    "Dual Nikanas": ["Sun & Moon"],
    "Dual Swords": [
        "Dex Dakra", "Dual Cleavers", "Dual Ether", "Dual Heat Swords", "Dual Ichor", "Dual Kamas",
        "Dual Keres", "Dual Raza", "Dual Skana", "Dual Viciss", "Dual Zoren", "Nami Skyla",
        "Twin Basolk", "Twin Krohkur"
    ],
    "Fist": ["Ankyros", "Furax", "Rain & Shine", "Ruvox", "Tekko"],
    "Glaive": ["Cerata", "Falcor", "Glaive", "Halikar", "Kestrel", "Orvius", "Pathocyst", "Xoris"],
    "Gunblade": ["Redeemer", "Sarpa", "Stropha", "Vastilok"],
    "Hammer": [
        "Arca Titron", "Coda Motovore", "Ekhein", "Fragor", "Heliocor", "Jat Kittag",
        "Kuva Shildeg", "Magistar", "Sampotes", "Sibear", "Volnus", "Wolf Sledge"
    ],
    "Heavy Blade": [
        "Galatine", "Gram", "Masseter", "Paracesis", "Sarofang", "Scindo",
        "Tenet Exec", "Vitrica", "War", "Zenistar"
    ],
    "Heavy Scythe": ["Corufell", "Hespar", "Pride", "Thalys", "Wrath"],
    "Machete": ["Gazal Machete", "Kama", "Kreska", "Machete", "Nami Solo", "Prova", "Slaytra"],
    "Nikana": ["Dragon Nikana", "Nikana", "Skiajati", "Syam"],
    "Nunchaku": ["Ninkondi", "Pulmonars", "Shaku"],
    "Polearm": [
        "Amanata", "Cassowar", "Edun", "Guandao", "Kesheg", "Korumm",
        "Lesion", "Orthos", "Pupacyst", "Serro", "Sydon", "Tonbo"
    ],
    "Rapier": ["Destreza", "Endura"],
    "Scythe": ["Anku", "Caustacyst", "Ether Reaper", "Galariak", "Harmony", "Hate", "Reaper", "Tenet Grigori", "Venato"],
    "Sparring": ["Hirudo", "Kogake", "Korrudo", "Obex"],
    "Staff": ["Amphis", "Bo", "Broken Scepter", "Cadus", "Tipedo"],
    "Sword": [
        "Broken War", "Cronus", "Dakra", "Dark Sword", "Ether Sword", "Heat Sword", "Jaw Sword",
        "Krohkur", "Mire", "Pangolin", "Pangolin Sword", "Plasma Sword", "Skana"
    ],
    "Sword and Shield": [
        "Ack & Brunt", "Argo & Vel", "Cobra & Crane", "Sigma & Octantis",
        "Silva & Aegis", "Tak & Lug", "Tenet Agendus"
    ],
    "Tonfa": ["Boltace", "Dabormu", "Kronen", "Ohma", "Praedos", "Tonkkatt"],
    "Two-Handed Nikana": ["Azothane", "Pennant", "Tatsu", "Tenet Livia"],
    "Warfan": ["Arum Spinosa", "Gunsen", "Quassus", "Vericres"],
    "Whip": ["Atterax", "Galvacord", "Lecta", "Scoliac", "Spinnerex", "Verdilac"],
}
MELEE_CLASS_OF = {name: cls for cls, names in MELEE_CLASS.items() for name in names}
# Melee weapons whose normal use hits enemies from a distance (far = 1): thrown glaives, gunblade shots,
# and weapons whose normal/heavy/aerial/slide attacks launch projectiles, discs or waves.
MELEE_FAR = {
    *MELEE_CLASS["Glaive"], *MELEE_CLASS["Gunblade"],
    "Argo & Vel", "Arum Spinosa", "Caustacyst", "Cobra & Crane", "Corufell", "Dabormu",
    "Edun", "Nepheri", "Quassus", "Sigma & Octantis", "Syam", "Tak & Lug", "Tatsu",
    "Tenet Agendus", "Tenet Grigori", "Verdilac", "Vitrica", "Wolf Sledge", "Zenistar"
}
# Melee weapons that only hit enemies from a distance in their Incarnon form (far = 2).
MELEE_INC_FAR = {"Ack & Brunt", "Ceramic Dagger", "Destreza", "Hate", "Innodem", "Okina"}
# Melee weapons whose normal or heavy attack makes an explosion (boom = 1), with explosion radius in meters (rad)
# from Module:Weapons/data/melee and weapon pages (highest across variants / charged throw).
MELEE_BOOM = {
    "Argo & Vel": 3, "Cerata": 4.8, "Edun": 4, "Falcor": 6, "Glaive": 4.8,
    "Halikar": 5.1, "Kestrel": 4, "Orvius": 4, "Pathocyst": 4.9,
    "Sigma & Octantis": 4, "Tak & Lug": 3, "Verdilac": 2, "Wolf Sledge": 5,
    "Xoris": 9, "Zenistar": 4
}
# Words in front of or behind a name that make a variant, not a new item: "Kuva Bramma" is a Bramma,
# "Boltor Prime" is a Boltor. They let us group variants into one family.
PREFIX = re.compile(r"^(Kuva|Tenet|Coda|Prisma|Dex|Mara|Rakta|Sancti|Secura|Synoid|Telos|Vaykor|Carmine|Ceti) ")
SUFFIX = re.compile(r" (Prime|Vandal|Wraith|Umbra)$")
FRAME_CATEGORIES = {"Suits", "SpecialItems"}  # leaves out Necramechs and Helminth
# Links the app shows as a source. components.js has the same list. Only these sites are accepted, so that no
# other address ends up in the data by mistake.
SOURCE = re.compile(r"https://(forums\.warframe\.com|wiki\.warframe\.com|(www\.|old\.)?reddit\.com)/[^\s\"'<>]+"
                    r"|https://overframe\.gg/(build/\d+|tier-list)/[^\s\"'<>]*"
                    r"|https://www\.youtube\.com/watch\?v=[\w-]{11}(&t=\d+s)?")


# ---------- Reading and writing the data files ----------
def read_js(name):
    """Reads one file in data/ and returns its content as plain data.
    The files look like window.NAME={...}; so this cuts off everything up to the first "=" and the final ";"."""
    text = (DATA / name).read_text(encoding="utf-8")
    return json.loads(text[text.index("=") + 1:].strip().rstrip(";"))


def write_js(name, var, value, by_line):
    """Writes window.VAR=<JSON>; with one entry per line for the keys in by_line.
    One entry per line keeps the file readable and makes changes easy to see in a review.
    The old file is first copied to a .js.bak file, so that a bad update can be undone."""
    target = DATA / name
    if target.exists():
        shutil.copy(target, target.with_suffix(".js.bak"))

    def dump(data):
        return json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    parts = [dump({k: v for k, v in value.items() if k not in by_line})[1:-1]]
    parts += ['"%s":[\n%s\n]' % (k, ",\n".join(dump(entry) for entry in value[k])) for k in by_line]
    target.write_text("window.%s={%s};\n" % (var, ",\n".join(parts)), encoding="utf-8")


# ---------- Frames and weapons ----------
def load_wfcd(filename, source):
    """Gets one item list of the WFCD project: from a local folder if "source" is given, else from GitHub."""
    if source:
        return json.loads((Path(source) / filename).read_text(encoding="utf-8"))
    with urllib.request.urlopen(WFCD + filename, timeout=120) as response:
        return json.load(response)


def picture_and_page(name, entries):
    """Image file and wiki page of a family, taken from the base item or else from its first variant.
    The wiki page is only stored when it differs from the name, to keep the data small."""
    entry = next((e for e in entries if e["name"] == name), entries[0])
    page = urllib.parse.unquote((entry.get("wikiaUrl") or "").partition("/w/")[2]).replace("_", " ") or entry["name"]
    return {**({"img": entry["imageName"]} if entry.get("imageName") else {}),
            **({"wiki": page} if page != name else {})}


def build_items(source=None):
    """Builds the new content of data/items.js: all Warframes and all weapons, one entry per family.
    A frame gets health (hp), shields (sh), armor (ar) and energy (en): the highest value among its variants.
    A weapon gets i (1 if it has an Incarnon form) and a (1 if it does area damage, guns only)."""
    # Names of weapons that have an Incarnon form: every "<name> Incarnon Genesis" item points to one.
    genesis = {x["name"][:-len(" Incarnon Genesis")] for x in load_wfcd("Misc.json", source)
               if x.get("name", "").endswith(" Incarnon Genesis")} | NATIVE_INCARNON
    frames, frame_entries = {}, {}
    for entry in load_wfcd("Warframes.json", source):
        if entry.get("productCategory") not in FRAME_CATEGORIES:
            continue
        base = SUFFIX.sub("", entry["name"])  # "Ash Prime" becomes "Ash"
        base = "Sirius & Orion" if base == "Orion & Sirius" else base
        frame = frames.setdefault(base, {"n": base, "v": [], "hp": 0, "sh": 0, "ar": 0, "en": 0})
        frame["v"].append(entry["name"])
        frame_entries.setdefault(base, []).append(entry)
        for key, field in (("hp", "health"), ("sh", "shield"), ("ar", "armor"), ("en", "power")):
            frame[key] = max(frame[key], entry.get(field) or 0)
    for base, entries in frame_entries.items():
        frames[base].update(picture_and_page(base, entries))
    weapons = []
    for filename, slot in (("Primary.json", "P"), ("Secondary.json", "S"), ("Melee.json", "M")):
        # Parts of weapons ("Component") and the old Mk1 weapons are not wanted.
        entries = [x for x in load_wfcd(filename, source)
                   if "Component" not in x.get("type", "") and not x["name"].startswith(("Mk1", "MK1"))]
        known, families = {x["name"] for x in entries}, {}

        def family(name):
            """Finds the base weapon of a variant: "Kuva Bramma" gives "Bramma", "Boltor Prime" gives "Boltor"."""
            for candidate in (SUFFIX.sub("", name), PREFIX.sub("", name), re.sub(r"^Dual Coda ", "Dual ", name)):
                if candidate != name and (candidate in known or candidate == SUFFIX.sub("", name)):
                    return candidate
            return name
        for entry in entries:
            families.setdefault(family(entry["name"]), []).append(entry)
        for base, variants in families.items():
            # Area damage: 1 if main fire explodes, 2 if only alt-fire / Incarnon explodes, 0 otherwise.
            area = slot != "M" and (base in EXTRA_AOE or any(
                attack.get("shot_type") == "AoE" for x in variants for attack in (x.get("attacks") or [])))
            a_val = (2 if base in ALT_AOE else 1) if area else 0
            radius = MELEE_BOOM.get(base) if slot == "M" else ((None, AOE_RADIUS, ALT_RADIUS)[a_val].get(base) if a_val else None)
            cls = MELEE_CLASS_OF.get(base) if slot == "M" else None
            far_val = (1 if base in MELEE_FAR else 2 if base in MELEE_INC_FAR else 0) if slot == "M" else 0
            weapons.append({
                "n": base, "s": slot, "v": sorted({x["name"] for x in variants}),
                "i": int(base in genesis), "a": a_val,
                **({"b": 1} if slot != "M" and base in BATTERY else {}),
                **({"c": cls} if cls else {}),
                **({"far": far_val} if far_val else {}),
                **({"boom": 1} if slot == "M" and base in MELEE_BOOM else {}),
                **({"rad": radius} if radius else {}),
                **picture_and_page(base, variants)
            })
    # Kitguns and Zaws are built by the player from parts, so the game data has no single item for them.
    weapons += [{"n": n, "s": s, "v": [n], "i": 0, "a": 0, **({"wiki": "Kitgun"} if "Kitgun" in n else {})}
                for n, s in (("Kitgun (Primary)", "P"), ("Kitgun (Secondary)", "S"), ("Zaw", "M"))]
    return {"updated": datetime.date.today().isoformat(), "frames": sorted(frames.values(), key=lambda f: f["n"]),
            "weapons": sorted(weapons, key=lambda w: (w["s"], w["n"]))}


# ---------- How much each weapon is used ----------
def load_usage(source=None):
    """Gets the usage file of Digital Extremes: from a local file if "source" is given, else from their site."""
    if source:
        return json.loads(Path(source).read_text(encoding="utf-8"))
    with urllib.request.urlopen(USAGE, timeout=120) as response:
        return json.load(response)


def add_usage(items, usage):
    """Writes "u" into every weapon: its share of the play time of its slot in percent, all variants together.
    Example: Torid 11.76 means that players of Mastery Rank 20 to 30 spent 11.76% of their time with a primary
    weapon on the Torid. A weapon that is newer than the usage file gets no "u".
    Returns the names in the usage file that no weapon fits, so that the person running this can check them."""
    index, share, unknown = name_index(items), {}, []
    family = {(name, weapon["s"]): weapon["n"] for weapon in items["weapons"] for name in [weapon["n"], *weapon["v"]]}
    for category, slot in (("Primary", "P"), ("Secondary", "S"), ("Melee", "M")):
        for name, ranks in usage["ALL"][category].items():
            if name.startswith("MK1-") or name in ("Kitgun", "Zaw"):
                continue  # beginner weapons, and two empty entries
            plain = re.sub(r" \(.*\)$", "", name)  # "Dark Split-Sword (Dual Swords)" becomes "Dark Split-Sword"
            if name in KITGUN_PARTS:
                plain = "Kitgun (Primary)" if slot == "P" else "Kitgun (Secondary)"
            elif name in ZAW_PARTS:
                plain = "Zaw"
            hit = index.get(norm(plain))
            if not hit or hit[1] != slot:
                unknown.append("%s (%s)" % (name, slot))
                continue
            key = (family[hit[0], slot], slot)
            # The average of the ranks. Every rank counts the same, however many players it has.
            share[key] = share.get(key, 0) + 100 * sum(ranks.get(r, 0) for r in USAGE_RANKS) / len(USAGE_RANKS)
    for weapon in items["weapons"]:
        weapon.pop("u", None)
        if (weapon["n"], weapon["s"]) in share:
            weapon["u"] = round(share[weapon["n"], weapon["s"]], 2)
    return unknown


# ---------- Name checks ----------
def norm(text):
    """Makes names comparable: lower case, no " and ", no spaces or signs. Same idea as norm() in engine.js."""
    return re.sub(r"[^a-z0-9]", "", text.lower().replace(" and ", ""))


def name_index(items):
    """A table from every known spelling of an item to (name, slot), so that a name from a forum post can be
    looked up even if the case or the signs differ."""
    index = {}
    for frame in items["frames"]:
        for name in [frame["n"], *frame["v"]]:
            index[norm(name)] = (name, "F")
    for weapon in items["weapons"]:
        for name in [weapon["n"], *weapon["v"]]:
            index[norm(name)] = (name, weapon["s"])
    return index


def check_run(raw, index, mods):
    """Cleans one run. Returns (run, messages); run is None if it is unusable.
    Everything is checked against the known lists: unknown names and restrictions are dropped and reported in
    the messages, so that the person running the update can fix them. "mods" holds the valid restriction names."""
    messages, run = [], {"m": str(raw.get("m", "")).upper(), "d": str(raw.get("d", "")), "p": int(raw.get("p") or 0)}
    # Mode (ETA or EDA) and date (YYYY-MM-DD) are a must. Without them the run is useless.
    if run["m"] not in ("ETA", "EDA") or not re.fullmatch(r"\d{4}-\d\d-\d\d", run["d"]):
        return None, ["mode or date missing"]
    # The items the player used: f = Warframe, P = primary, S = secondary, M = melee.
    for key, slot in (("f", "F"), ("P", "P"), ("S", "S"), ("M", "M")):
        if raw.get(key):
            hit = index.get(norm(str(raw[key])))
            if hit and hit[1] == slot:
                run[key] = hit[0]
            else:
                messages.append("unknown (%s): %s" % (slot, raw[key]))
    # The items that were offered that week, in the same way.
    for key, slot in (("of", "F"), ("oP", "P"), ("oS", "S"), ("oM", "M")):
        good = []
        for name in raw.get(key) or []:
            hit = index.get(norm(str(name)))
            if hit and hit[1] == slot:
                good.append(hit[0])
            else:
                messages.append("unknown (%s): %s" % (slot, name))
        if good:
            run[key] = good
    restrictions = [name for name in raw.get("r") or [] if isinstance(name, str) and name in mods]
    if restrictions:
        run["r"] = restrictions
    for key in ("flex", "solo", "a"):
        if raw.get(key):
            run[key] = 1
    if type(raw.get("pt")) is int and 1 <= raw["pt"] <= 37:  # research points, 37 is the maximum
        run["pt"] = raw["pt"]
    # How it went: g = well, h = rough, f = failed. Anything else counts as "well".
    run["e"] = raw["e"] if raw.get("e") in ("g", "h", "f") else "g"
    for key in ("skip", "note"):
        if raw.get(key):
            run[key] = str(raw[key])[:160]  # kept short, so that one post cannot fill the file
    if raw.get("u"):
        if SOURCE.fullmatch(str(raw["u"])):
            run["u"] = str(raw["u"])
        else:
            messages.append("source link left out: %s" % raw["u"])
    # A run without a single known item says nothing, so it is thrown away.
    return (run if any(k in run for k in ("f", "P", "S", "M", "of")) else None), messages


def run_key(run):
    """What makes a run "the same" as another: mode, date and the four items. Used to skip duplicates."""
    return tuple(run.get(k, "") for k in ("m", "d", "f", "P", "S", "M"))


def check_tips(rules, mods):
    """Checks the tips from players in rules.js. Returns one message per problem.
    Every restriction a tip names must exist, and every link must lead to one of the known sites."""
    messages = []
    # A tip for a mission may also name a twist or a risk, for example "hide this under Vamp Rock".
    known = set(mods) | {x["n"] for x in rules["deviations"] + rules["risks"]}
    for tip in rules["tips"] + rules["missions"]:
        text = tip.get("t") or tip.get("tip") or ""
        links = tip.get("u") or []
        links = [links] if isinstance(links, str) else links
        for name in [tip.get("r"), *tip.get("off", []), *tip.get("with", [])]:
            if name and name not in (known if "tip" in tip else mods):
                messages.append("tip with an unknown restriction (%s): %s" % (name, text))
        if "t" in tip and not links:
            messages.append("tip without a source: %s" % text)
        messages += ["tip with an unknown source (%s): %s" % (u, text) for u in links if not SOURCE.fullmatch(u)]
    return messages


def add_runs(candidates):
    """Checks each candidate run and adds the good new ones to data/runs.js (sorted by date).
    Duplicates are skipped. Problems are printed. The file is only rewritten if something was added."""
    data = read_js("runs.js")
    mods = {x["n"] for x in read_js("rules.js")["mods"]}
    index, seen, added = name_index(read_js("items.js")), {run_key(r) for r in data["runs"]}, 0
    for raw in candidates:
        run, messages = check_run(raw, index, mods)
        for text in messages:
            print("  !", text)
        if run and run_key(run) not in seen:
            data["runs"].append(run)
            seen.add(run_key(run))
            added += 1
    if added:
        data["runs"].sort(key=lambda r: r["d"])
        data["updated"] = datetime.date.today().isoformat()
        write_js("runs.js", "RUNS", data, ["runs"])
    print("%d new runs, %d in total." % (added, len(data["runs"])))


def load_sent(after, source):
    """Gets the runs that players sent in, all with a number above "after". "source" is a saved copy of the
    answer, for a computer that may not open the address itself.
    The server sends at most 500 runs at once, in rising order, and says whether there are more. If an answer looks
    different, everything stops here, so that a broken server can neither keep this running nor fill the memory."""
    def runs_in(text):
        try:
            answer = json.loads(text)
            runs, more = answer["runs"], answer.get("more", False)
            numbers = [raw["id"] for raw in runs]
        except (ValueError, KeyError, TypeError, AttributeError):
            sys.exit("This is not a list of sent runs. Nothing was changed.")
        if not all(type(n) is int for n in numbers) or numbers != sorted(set(numbers)) or (more and not numbers):
            sys.exit("The numbers of the sent runs are not in order. Nothing was changed.")
        return runs, more

    if source:
        return runs_in(Path(source).read_text(encoding="utf-8"))[0]
    runs, more = [], True
    while more:
        last = runs[-1]["id"] if runs else after
        request = urllib.request.Request(SENT % last, headers={"User-Agent": "Mozilla/5.0 (Archimedea Advisor)"})
        with urllib.request.urlopen(request, timeout=60) as response:
            text = response.read(MAX_ANSWER + 1)
        if len(text) > MAX_ANSWER:
            sys.exit("The answer of the server is too long. Nothing was changed.")
        page, more = runs_in(text)
        if page and page[0]["id"] <= last:
            sys.exit("The server sent the same runs again. Nothing was changed.")
        runs += page
        if len(runs) > MAX_SENT:
            sys.exit("More than %d new runs, that cannot be right. Nothing was changed." % MAX_SENT)
    return runs


def sent_problem(raw, mods):
    """Says what is wrong with the shape of a sent run, or "" if it is fine. The server checks the same things. This
    is the second lock: whatever the server answers, no free text and no endless list gets into data/runs.js."""
    for key, most in (("of", 3), ("oP", 3), ("oS", 3), ("oM", 3), ("r", 4)):
        names = raw.get(key, [])
        if not isinstance(names, list) or not all(isinstance(name, str) for name in names):
            return '"%s" is not a list of names' % key
        if len(names) > most or len(set(names)) < len(names):
            return '"%s" has too many or repeated names' % key
    if not all(isinstance(raw.get(key, ""), str) for key in ("m", "d", "e", "f", "P", "S", "M", "skip")):
        return "a text is missing or has the wrong type"
    if raw.get("e") not in ("g", "h", "f") or not raw.get("f"):
        return "the outcome or the Warframe is missing"
    if not set(raw.get("r", [])) <= mods:
        return "unknown restriction"
    if raw.get("skip") and not set(raw["skip"].split(", ")) <= set(raw.get("r", [])):
        return "a restriction was switched off that was not there"
    return ""


def add_sent(runs):
    """Checks the runs that players sent in and adds them to data/runs.js, marked with "a" (from the app).
    "sent" in the file is the highest number added so far, so that no run is added twice. Two players may well
    send the same loadout, so these runs are not compared with each other. Every added run is printed: look at them
    before you open the pull request, somebody may have sent nonsense. A refused run is printed with its number."""
    data = read_js("runs.js")
    mods = {x["n"] for x in read_js("rules.js")["mods"]}
    index, before = name_index(read_js("items.js")), data.get("sent", 0)
    new, added = [raw for raw in runs if raw["id"] > before], []
    for raw in new:
        problem = sent_problem(raw, mods)
        run, messages = (None, [problem]) if problem else check_run(
            {**raw, "p": 0, "a": 1, "u": None, "note": None}, index, mods)
        if run and not messages:
            data["runs"].append(run)
            added.append(raw["id"])
            print("  + %s %s %s: %s" % (run["d"], run["m"], run["e"], ", ".join(run.get(k, "-") for k in "fPSM")))
        for text in messages:
            print("  ! run %d left out: %s" % (raw["id"], text))
    if added:
        data["sent"] = max(added)
        data["runs"].sort(key=lambda r: r["d"])
        data["updated"] = datetime.date.today().isoformat()
        write_js("runs.js", "RUNS", data, ["runs"])
    print("%d of %d sent runs were added, %d in total now." % (len(added), len(new), len(data["runs"])))


# ---------- Local LLM ----------
# "LLM" means a language model, an AI program. Normally it runs on the same computer (Ollama), so no forum text
# leaves the machine. It reads forum posts and fills in the fields of data/prompt.js.
def schema(mods):
    """The shape the AI has to answer in. It forces valid JSON and limits "r" to the known restriction names."""
    text, names = {"type": "string"}, {"type": "array", "items": {"type": "string"}}
    return {"type": "object", "required": ["runs"], "properties": {"runs": {"type": "array", "items": {
        "type": "object", "required": ["m", "d", "e", "note"], "properties": {
            "m": {"type": "string", "enum": ["ETA", "EDA"]}, "d": text, "f": text, "flex": {"type": "boolean"},
            "P": text, "S": text, "M": text, "of": names, "oP": names, "oS": names, "oM": names,
            "r": {"type": "array", "items": {"type": "string", "enum": sorted(mods)}}, "skip": text,
            "pt": {"type": "integer"}, "solo": {"type": "boolean"},
            "e": {"type": "string", "enum": ["g", "h", "f"]}, "note": text, "u": text}}}}}


def ask_ollama(text, page, args, mods):
    """Sends one piece of forum text to the local AI together with the instructions of data/prompt.js.
    Returns the runs it found. Each gets the page number it came from. Temperature 0 means: no guessing
    for variety, the same text should give the same answer."""
    body = {"model": args.model, "stream": False, "format": schema(mods),
            "options": {"temperature": 0, "num_ctx": 16384},
            "messages": [{"role": "system", "content": read_js("prompt.js")}, {"role": "user", "content": text}]}
    request = urllib.request.Request(args.ollama + "/api/chat", json.dumps(body).encode(),
                                     {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=900) as response:
        runs = json.loads(json.load(response)["message"]["content"])["runs"]
    for run in runs:
        run["p"] = page
    return runs


def chunks(text, size=9000):
    """Cuts a long text into pieces of about 9000 characters at blank lines, so that the AI can read them
    one by one without losing a post in the middle."""
    part = ""
    for paragraph in re.split(r"\n\s*\n", text):
        if part and len(part) + len(paragraph) > size:
            yield part
            part = ""
        part += paragraph + "\n\n"
    if part.strip():
        yield part


def load_page(number):
    """Downloads one page of the forum thread and turns it into plain text.
    Before each post it puts a line [Link: ...] with the address of the post, and before each time stamp a line
    [Date: ...], so that the AI can copy them. Scripts, menus and page furniture are cut out."""
    request = urllib.request.Request(THREAD % number, headers={"User-Agent": "Mozilla/5.0 (Archimedea Advisor)"})
    with urllib.request.urlopen(request, timeout=60) as response:
        page_text = response.read().decode("utf-8", "replace")
    page_text = re.sub(r"(?is)<(script|style|nav|header|footer).*?</\1>", " ", page_text)
    page_text = re.sub(r'(?i)<article[^>]*id=["\']elComment_(\d+)["\'][^>]*>',
                       lambda m: "\n\n[Link: %s#findComment-%s] " % (THREAD % number, m[1]), page_text)
    page_text = re.sub(r'(?i)<time[^>]*datetime=["\']([^"\']+)["\'][^>]*>', r"\n\n[Date: \1] ", page_text)
    page_text = re.sub(r"(?i)</(p|div|li|article|h\d)>|<br\s*/?>", "\n", page_text)
    page_text = html.unescape(re.sub(r"<[^>]+>", " ", page_text))
    return re.sub(r"\n\s*\n+", "\n\n", re.sub(r"[ \t]+", " ", page_text))


# ---------- The command line ----------
def main():
    """Reads what was typed in the terminal and does the matching job. See the list at the top of the file."""
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("files", nargs="*")
    parser.add_argument("--pages")
    parser.add_argument("--json")
    parser.add_argument("--items", action="store_true")
    parser.add_argument("--usage", nargs="?", const="", metavar="FILE")
    parser.add_argument("--sent", nargs="?", const="", metavar="FILE")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--source", help=argparse.SUPPRESS)
    parser.add_argument("--model", default="gemma4:12b")
    parser.add_argument("--ollama", default="http://localhost:11434")
    args = parser.parse_args()
    if args.items:
        items = build_items(args.source)
        # The usage numbers come from another place, so they are taken over from the old file.
        used = {(w["n"], w["s"]): w["u"] for w in read_js("items.js")["weapons"] if "u" in w}
        for weapon in items["weapons"]:
            if (weapon["n"], weapon["s"]) in used:
                weapon["u"] = used[weapon["n"], weapon["s"]]
        write_js("items.js", "ITEMS", items, ["frames", "weapons"])
        print("%d frames, %d weapons." % (len(items["frames"]), len(items["weapons"])))
        print("Now run: node tools/prints.js (so that screenshots with new items can be read)")
        return
    if args.usage is not None:
        items = read_js("items.js")
        unknown = add_usage(items, load_usage(args.usage))
        write_js("items.js", "ITEMS", items, ["frames", "weapons"])
        print("Usage numbers for %d of %d weapons." % (sum("u" in w for w in items["weapons"]), len(items["weapons"])))
        print("No weapon found for: %s" % (", ".join(unknown) or "none"))
        return
    if args.sent is not None:
        add_sent(load_sent(read_js("runs.js").get("sent", 0), args.sent))
        return
    rules = read_js("rules.js")
    mods = {x["n"] for x in rules["mods"]}
    if args.check:
        # The check: every Warframe needs trait letters in rules.js, every tip needs known names and links, and
        # every stored run must pass check_run without a message. Any problem is printed and makes the exit code fail.
        items, errors = read_js("items.js"), 0
        index = name_index(items)
        for frame in items["frames"]:
            if frame["n"] not in rules["frames"]:
                print("no traits in rules.js:", frame["n"])
                errors += 1
        for text in check_tips(rules, mods):
            print(text)
            errors += 1
        for run in read_js("runs.js")["runs"]:
            for text in check_run(run, index, mods)[1]:
                print(run["d"], text)
                errors += 1
        print("Errors:", errors)
        sys.exit(bool(errors))
    if args.json:
        raw = json.loads(Path(args.json).read_text(encoding="utf-8"))
        add_runs(raw["runs"] if isinstance(raw, dict) else raw)
        return
    # Otherwise: read text (files and/or downloaded pages), let the AI find the runs, and add them.
    texts = [(0, Path(name).read_text(encoding="utf-8")) for name in args.files]
    if args.pages:
        first, _, last = args.pages.partition("-")
        texts += [(n, load_page(n)) for n in range(int(first), int(last or first) + 1)]
    if not texts:
        parser.print_help()
        return
    found = []
    for page, text in texts:
        for i, part in enumerate(chunks(text), 1):
            print("Page %s, part %d ..." % (page or "file", i))
            found += ask_ollama(part, page, args, mods)
    add_runs(found)


if __name__ == "__main__":
    main()
