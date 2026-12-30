// WHAT THIS FILE IS FOR
// It makes data/prints.js: one fingerprint for every Warframe and weapon in data/items.js, so that scan.js can
// recognise the items on a screenshot. The pictures themselves are not stored in the project.
//
// WHEN IT RUNS
// By hand, after "python update.py --items" has added new items:
//   node tools/prints.js                 downloads the pictures from the WFCD project on GitHub
//   node tools/prints.js folder          takes the pictures from a folder on this computer
//
// WHAT COMES OUT
// The file data/prints.js, and a message for every item without a picture. Kitguns and Zaws have none, because
// players build them from parts.
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const Scan = require("../scan.js");
const DATA = path.join(__dirname, "../data"), FOLDER = process.argv[2];
const SOURCE = "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/img/";

// Opens a PNG file and returns its pixels as {rgba, width, height}. All item pictures are PNGs with a color table
// of up to 256 colors, so only this kind is supported. Anything else stops with a message.
function readPng(file) {
  const width = file.readUInt32BE(16), height = file.readUInt32BE(20);
  if (file.toString("latin1", 1, 4) !== "PNG" || file[24] !== 8 || file[25] !== 3 || file[28]) throw Error("other kind of picture");
  let colors, clear = [], packed = [];
  // A PNG is a chain of blocks: 4 bytes length, 4 letters for the kind, the content, 4 bytes check sum.
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at), kind = file.toString("latin1", at + 4, at + 8), body = file.subarray(at + 8, at + 8 + length);
    if (kind === "PLTE") colors = body;        // the color table
    if (kind === "tRNS") clear = body;         // how see-through each color is
    if (kind === "IDAT") packed.push(body);    // the packed pixels
    at += length + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(packed)), rgba = new Uint8Array(width * height * 4);
  let before = new Uint8Array(width);
  // Every line starts with a number from 0 to 4. It says how the line was changed to make the file smaller, and
  // we undo that with the help of the pixel to the left (a), above (b) and above left (c).
  for (let y = 0; y < height; y++) {
    const way = raw[y * (width + 1)], line = new Uint8Array(width);
    for (let x = 0; x < width; x++) {
      const a = x ? line[x - 1] : 0, b = before[x], c = x ? before[x - 1] : 0, p = a + b - c;
      const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      line[x] = raw[y * (width + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][way];
      const color = line[x], to = (y * width + x) * 4;
      rgba.set(colors.subarray(color * 3, color * 3 + 3), to);
      rgba[to + 3] = color < clear.length ? clear[color] : 255;
    }
    before = line;
  }
  return { rgba, width, height };
}

// Gets one picture, from the folder or from the internet.
async function load(name) {
  if (FOLDER) return fs.readFileSync(path.join(FOLDER, name));
  const answer = await fetch(SOURCE + encodeURIComponent(name));
  if (!answer.ok) throw Error("download failed: " + answer.status);
  return Buffer.from(await answer.arrayBuffer());
}

(async () => {
  const text = fs.readFileSync(path.join(DATA, "items.js"), "utf8");
  const items = JSON.parse(text.slice(text.indexOf("=") + 1).trim().replace(/;$/, ""));
  const prints = { F: {}, P: {}, S: {}, M: {} };
  let count = 0;
  for (const item of [...items.frames.map(x => ({ ...x, s: "F" })), ...items.weapons]) {
    if (!item.img) { console.log("no picture:", item.n); continue; }
    try {
      const { rgba, width, height } = readPng(await load(item.img));
      prints[item.s][item.n] = Scan.fingerprint(rgba, width, height);
      count++;
    } catch (error) { console.log(item.n + ":", error.message); }
  }
  // One item per line, so that a review shows which items are new.
  const lines = Object.entries(prints).map(([slot, list]) =>
    JSON.stringify(slot) + ":{\n" + Object.entries(list).map(([n, p]) => JSON.stringify(n) + ":" + JSON.stringify(p)).join(",\n") + "\n}");
  fs.writeFileSync(path.join(DATA, "prints.js"), "window.PRINTS={" + lines.join(",\n") + "};\n");
  console.log(count + " fingerprints.");
})();
