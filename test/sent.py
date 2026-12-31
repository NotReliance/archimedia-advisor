# python3 test/sent.py
# Tests "update.py --sent" (runs that players sent in) without the internet, on a copy of the data files. Whatever the
# server answers, update.py must neither hang nor crash nor write nonsense into data/runs.js.
import contextlib, io, json, shutil, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True
import update

GOOD = {"d": "2026-12-30", "m": "EDA", "of": ["Saryn", "Koumei", "Excalibur"], "f": "Saryn", "P": "Latron",
        "r": ["Hypersensitive", "Untreatable"], "skip": "Untreatable", "pt": 34, "e": "g"}


def run(number, **change):
    return {"id": number, **GOOD, **change}


def fetch(pages, after=0):
    """load_sent with a stand-in for the server that answers with these pages, the last one again and again."""
    asked = []

    def answer(request, timeout):
        asked.append(request.full_url)
        assert len(asked) < 50, "does not stop"
        page = pages[min(len(asked), len(pages)) - 1]
        return contextlib.closing(io.BytesIO(page if isinstance(page, bytes) else json.dumps(page).encode()))

    update.urllib.request.urlopen, real = answer, update.urllib.request.urlopen
    try:
        return update.load_sent(after, ""), asked
    finally:
        update.urllib.request.urlopen = real


def add(runs):
    """add_sent on the copy. Answer: the new runs in the file, the highest number, and what was printed."""
    before, out = update.read_js("runs.js")["runs"], io.StringIO()
    with contextlib.redirect_stdout(out):
        update.add_sent(runs)
    data = update.read_js("runs.js")
    return [r for r in data["runs"] if r not in before], data.get("sent", 0), out.getvalue()


# 1. Fetching: page by page, with the last number of the page before.
runs, asked = fetch([{"runs": [run(5), run(8)], "more": True}, {"runs": [run(9)], "more": False}], after=4)
assert [r["id"] for r in runs] == [5, 8, 9] and [a.split("=")[1] for a in asked] == ["4", "8"], asked
assert fetch([{"runs": [], "more": False}])[0] == []
for name, pages in {
    "empty but more": [{"runs": [], "more": True}],
    "the same page again": [{"runs": [run(1)], "more": True}],
    "old numbers": [{"runs": [run(3)], "more": False}],
    "wrong order": [{"runs": [run(9), run(8)], "more": False}],
    "number twice": [{"runs": [run(9), run(9)], "more": False}],
    "number as text": [{"runs": [run("9")], "more": False}],
    "no number": [{"runs": [GOOD], "more": False}],
    "no run": [{"runs": [None], "more": False}],
    "no list": [{"error": "x"}], "other list": [[]], "no JSON": [b"<html>"],
    "too long": [b" " * (update.MAX_ANSWER + 5)],
}.items():
    try:
        fetch(pages, after=3 if name == "old numbers" else 0)
    except SystemExit as stop:
        assert "Nothing was changed" in str(stop.code), (name, stop.code)
    else:
        raise AssertionError(name + " was accepted")

# 2. Adding: on a copy of the data files.
with tempfile.TemporaryDirectory() as folder:
    shutil.copytree(ROOT / "data", Path(folder) / "data")
    update.DATA = Path(folder) / "data"
    start = update.read_js("runs.js").get("sent", 0)
    n = start + 1
    # Refused, with a message, and the number is not remembered.
    for change in [
        {"skip": "FREE TEXT <script>"}, {"skip": "Dropped Guard"}, {"skip": 5}, {"r": ["Hypersensitive"] * 5000}, {"r": [{}]},
        {"r": ["Nonsense"], "skip": ""}, {"r": "Untreatable"}, {"of": 123}, {"of": ["Saryn"] * 2}, {"of": ["Bob"]}, {"f": "Bob"},
        {"f": ""}, {"f": ["Saryn"]}, {"P": "Nukor"}, {"m": "BOGUS"}, {"d": "bad"}, {"d": None}, {"e": "x"},
    ]:
        new, sent, text = add([run(n + 999999, **change)])
        assert new == [] and sent == start and "left out" in text, (change, new, sent, text)
    # A good one in between is added, without texts and other fields. "pt" has to be a number.
    new, sent, text = add([run(n, m="BOGUS"), run(n + 1, note="my name", u="https://example.com", x=1, pt=True), run(n + 2, e="z")])
    assert new == [{"m": "EDA", "d": "2026-12-30", "p": 0, "f": "Saryn", "P": "Latron", "of": GOOD["of"], "r": GOOD["r"],
                    "a": 1, "e": "g", "skip": "Untreatable"}], new
    assert sent == n + 1 and "1 of 3 sent runs" in text, (sent, text)
    # The same answer again adds nothing twice.
    assert add([run(n + 1)])[0] == []
print("sent ok")
