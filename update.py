#!/usr/bin/env python3
"""Update the data files of the Archimedea Advisor (Python standard library only).

  python update.py thread.txt          extract runs from copied thread text with a local LLM
  python update.py --pages 10-12       download pages of the forum thread and extract runs
  python update.py --json new.json     check finished JSON (Claude, Antigravity) and add it
  python update.py --items             reload frames and weapons from GitHub (WFCD)
  python update.py --check             validate the existing data

Options: --model gemma4:12b   --ollama http://localhost:11434
"""
import argparse, datetime, html, json, re, shutil, sys, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE / "data"
THREAD = "https://forums.warframe.com/topic/1517346-your-edaeta-experience-this-week/page/%d/"
WFCD = "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/"
NATIVE_INCARNON = {"Felarx", "Innodem", "Laetum", "Phenmor", "Praedos", "Onos", "Ruvox", "Thalys"}
PREFIX = re.compile(r"^(Kuva|Tenet|Coda|Prisma|Dex|Mara|Rakta|Sancti|Secura|Synoid|Telos|Vaykor|Carmine|Ceti) ")
SUFFIX = re.compile(r" (Prime|Vandal|Wraith|Umbra)$")
FRAME_CATEGORIES = {"Suits", "SpecialItems"}  # leaves out Necramechs and Helminth
# Links the app shows as a source. components.js has the same list.
SOURCE = re.compile(r"https://(forums\.warframe\.com|wiki\.warframe\.com|(www\.|old\.)?reddit\.com)/[^\s\"'<>]+")


def read_js(name):
    text = (DATA / name).read_text(encoding="utf-8")
    return json.loads(text[text.index("=") + 1:].strip().rstrip(";"))


def write_js(name, var, value, by_line):
    """Writes window.VAR=<JSON>; with one entry per line for the keys in by_line."""
    target = DATA / name
    if target.exists():
        shutil.copy(target, target.with_suffix(".js.bak"))

    def dump(x):
        return json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    parts = [dump({k: v for k, v in value.items() if k not in by_line})[1:-1]]
    parts += ['"%s":[\n%s\n]' % (k, ",\n".join(dump(x) for x in value[k])) for k in by_line]
    target.write_text("window.%s={%s};\n" % (var, ",\n".join(parts)), encoding="utf-8")


# ---------- Frames and weapons ----------
def load_wfcd(filename, source):
    if source:
        return json.loads((Path(source) / filename).read_text(encoding="utf-8"))
    with urllib.request.urlopen(WFCD + filename, timeout=120) as r:
        return json.load(r)


def picture_and_page(name, entries):
    """Image file and wiki page of a family, taken from the base item or else from its first variant."""
    x = next((e for e in entries if e["name"] == name), entries[0])
    page = urllib.parse.unquote((x.get("wikiaUrl") or "").partition("/w/")[2]).replace("_", " ") or x["name"]
    return {**({"img": x["imageName"]} if x.get("imageName") else {}), **({"wiki": page} if page != name else {})}


def build_items(source=None):
    genesis = {x["name"][:-len(" Incarnon Genesis")] for x in load_wfcd("Misc.json", source)
               if x.get("name", "").endswith(" Incarnon Genesis")} | NATIVE_INCARNON
    frames, frame_entries = {}, {}
    for x in load_wfcd("Warframes.json", source):
        if x.get("productCategory") not in FRAME_CATEGORIES:
            continue
        base = SUFFIX.sub("", x["name"])
        base = "Sirius & Orion" if base == "Orion & Sirius" else base
        f = frames.setdefault(base, {"n": base, "v": [], "hp": 0, "sh": 0, "ar": 0, "en": 0})
        f["v"].append(x["name"])
        frame_entries.setdefault(base, []).append(x)
        for key, field in (("hp", "health"), ("sh", "shield"), ("ar", "armor"), ("en", "power")):
            f[key] = max(f[key], x.get(field) or 0)
    for base, entries in frame_entries.items():
        frames[base].update(picture_and_page(base, entries))
    weapons = []
    for filename, slot in (("Primary.json", "P"), ("Secondary.json", "S"), ("Melee.json", "M")):
        entries = [x for x in load_wfcd(filename, source)
                   if "Component" not in x.get("type", "") and not x["name"].startswith(("Mk1", "MK1"))]
        known, families = {x["name"] for x in entries}, {}

        def family(n):
            for m in (SUFFIX.sub("", n), PREFIX.sub("", n), re.sub(r"^Dual Coda ", "Dual ", n)):
                if m != n and (m in known or m == SUFFIX.sub("", n)):
                    return m
            return n
        for x in entries:
            families.setdefault(family(x["name"]), []).append(x)
        for base, variants in families.items():
            area = slot != "M" and any(
                a.get("shot_type") == "AoE" for x in variants for a in (x.get("attacks") or [])[:3])
            weapons.append({"n": base, "s": slot, "v": sorted({x["name"] for x in variants}),
                            "i": int(base in genesis), "a": int(area), **picture_and_page(base, variants)})
    weapons += [{"n": n, "s": s, "v": [n], "i": 0, "a": 0, **({"wiki": "Kitgun"} if "Kitgun" in n else {})}
                for n, s in (("Kitgun (Primary)", "P"), ("Kitgun (Secondary)", "S"), ("Zaw", "M"))]
    return {"updated": datetime.date.today().isoformat(), "frames": sorted(frames.values(), key=lambda f: f["n"]),
            "weapons": sorted(weapons, key=lambda w: (w["s"], w["n"]))}


# ---------- Name checks ----------
def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower().replace(" and ", ""))


def name_index(items):
    index = {}
    for f in items["frames"]:
        for n in [f["n"], *f["v"]]:
            index[norm(n)] = (n, "F")
    for w in items["weapons"]:
        for n in [w["n"], *w["v"]]:
            index[norm(n)] = (n, w["s"])
    return index


def check_run(raw, index, mods):
    """Cleans one run. Returns (run, messages); run is None if it is unusable."""
    messages, run = [], {"m": str(raw.get("m", "")).upper(), "d": str(raw.get("d", "")), "p": int(raw.get("p") or 0)}
    if run["m"] not in ("ETA", "EDA") or not re.fullmatch(r"\d{4}-\d\d-\d\d", run["d"]):
        return None, ["mode or date missing"]
    for key, slot in (("f", "F"), ("P", "P"), ("S", "S"), ("M", "M")):
        if raw.get(key):
            hit = index.get(norm(str(raw[key])))
            if hit and hit[1] == slot:
                run[key] = hit[0]
            else:
                messages.append("unknown (%s): %s" % (slot, raw[key]))
    for key, slot in (("of", "F"), ("oP", "P"), ("oS", "S"), ("oM", "M")):
        good = []
        for n in raw.get(key) or []:
            hit = index.get(norm(str(n)))
            if hit and hit[1] == slot:
                good.append(hit[0])
            else:
                messages.append("unknown (%s): %s" % (slot, n))
        if good:
            run[key] = good
    restrictions = [n for n in raw.get("r") or [] if n in mods]
    if restrictions:
        run["r"] = restrictions
    for key in ("flex", "solo"):
        if raw.get(key):
            run[key] = 1
    if raw.get("pt") in range(1, 38):
        run["pt"] = raw["pt"]
    run["e"] = raw["e"] if raw.get("e") in ("g", "h", "f") else "g"
    for key in ("skip", "note"):
        if raw.get(key):
            run[key] = str(raw[key])[:160]
    if raw.get("u"):
        if SOURCE.fullmatch(str(raw["u"])):
            run["u"] = str(raw["u"])
        else:
            messages.append("source link left out: %s" % raw["u"])
    return (run if any(k in run for k in ("f", "P", "S", "M", "of")) else None), messages


def run_key(run):
    return tuple(run.get(k, "") for k in ("m", "d", "f", "P", "S", "M"))


def add_runs(candidates):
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


# ---------- Local LLM ----------
def schema(mods):
    text, names = {"type": "string"}, {"type": "array", "items": {"type": "string"}}
    return {"type": "object", "required": ["runs"], "properties": {"runs": {"type": "array", "items": {
        "type": "object", "required": ["m", "d", "e", "note"], "properties": {
            "m": {"type": "string", "enum": ["ETA", "EDA"]}, "d": text, "f": text, "flex": {"type": "boolean"},
            "P": text, "S": text, "M": text, "of": names, "oP": names, "oS": names, "oM": names,
            "r": {"type": "array", "items": {"type": "string", "enum": sorted(mods)}}, "skip": text,
            "pt": {"type": "integer"}, "solo": {"type": "boolean"},
            "e": {"type": "string", "enum": ["g", "h", "f"]}, "note": text, "u": text}}}}}


def ask_ollama(text, page, args, mods):
    body = {"model": args.model, "stream": False, "format": schema(mods),
            "options": {"temperature": 0, "num_ctx": 16384},
            "messages": [{"role": "system", "content": read_js("prompt.js")}, {"role": "user", "content": text}]}
    request = urllib.request.Request(args.ollama + "/api/chat", json.dumps(body).encode(),
                                     {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=900) as r:
        runs = json.loads(json.load(r)["message"]["content"])["runs"]
    for run in runs:
        run["p"] = page
    return runs


def chunks(text, size=9000):
    part = ""
    for paragraph in re.split(r"\n\s*\n", text):
        if part and len(part) + len(paragraph) > size:
            yield part
            part = ""
        part += paragraph + "\n\n"
    if part.strip():
        yield part


def load_page(number):
    request = urllib.request.Request(THREAD % number, headers={"User-Agent": "Mozilla/5.0 (Archimedea Advisor)"})
    with urllib.request.urlopen(request, timeout=60) as r:
        s = r.read().decode("utf-8", "replace")
    s = re.sub(r"(?is)<(script|style|nav|header|footer).*?</\1>", " ", s)
    s = re.sub(r'(?i)<article[^>]*id=["\']elComment_(\d+)["\'][^>]*>',
               lambda m: "\n\n[Link: %s#findComment-%s] " % (THREAD % number, m[1]), s)
    s = re.sub(r'(?i)<time[^>]*datetime=["\']([^"\']+)["\'][^>]*>', r"\n\n[Date: \1] ", s)
    s = re.sub(r"(?i)</(p|div|li|article|h\d)>|<br\s*/?>", "\n", s)
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    return re.sub(r"\n\s*\n+", "\n\n", re.sub(r"[ \t]+", " ", s))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("files", nargs="*")
    p.add_argument("--pages")
    p.add_argument("--json")
    p.add_argument("--items", action="store_true")
    p.add_argument("--check", action="store_true")
    p.add_argument("--source", help=argparse.SUPPRESS)
    p.add_argument("--model", default="gemma4:12b")
    p.add_argument("--ollama", default="http://localhost:11434")
    args = p.parse_args()
    if args.items:
        items = build_items(args.source)
        write_js("items.js", "ITEMS", items, ["frames", "weapons"])
        print("%d frames, %d weapons." % (len(items["frames"]), len(items["weapons"])))
        return
    rules = read_js("rules.js")
    mods = {x["n"] for x in rules["mods"]}
    if args.check:
        items, errors = read_js("items.js"), 0
        index = name_index(items)
        for f in items["frames"]:
            if f["n"] not in rules["frames"]:
                print("no traits in rules.js:", f["n"])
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
    texts = [(0, Path(name).read_text(encoding="utf-8")) for name in args.files]
    if args.pages:
        first, _, last = args.pages.partition("-")
        texts += [(n, load_page(n)) for n in range(int(first), int(last or first) + 1)]
    if not texts:
        p.print_help()
        return
    found = []
    for page, text in texts:
        for i, part in enumerate(chunks(text), 1):
            print("Page %s, part %d ..." % (page or "file", i))
            found += ask_ollama(part, page, args, mods)
    add_runs(found)


if __name__ == "__main__":
    main()
