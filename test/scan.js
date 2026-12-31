// WHAT THIS FILE IS FOR
// It checks that scan.js finds the right items on a screenshot. Real screenshots and the pictures of the game are not
// part of this project. So the test draws its own items (random lines), makes their fingerprints, paints a dark
// screen with them, just like the game does, and lets scan.js read it.
//
// WHEN IT RUNS
// With all other checks: node test/check.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const Scan = require("../scan.js"), { LAYOUT } = Scan, SLOTS = ["F", "P", "S", "M"];

// Random numbers that are the same in every run, so that a failing test fails again.
let seed = 7;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

// Draws one item: a few thick lines on a see-through ground, 128 x 128 pixels with red, green, blue and alpha.
const SIZE = 128;
function draw() {
  const rgba = new Uint8Array(SIZE * SIZE * 4);
  for (let n = 0; n < 9; n++) {
    const [x1, y1, x2, y2] = [0, 0, 0, 0].map(() => 14 + random() * 100), thick = 2 + random() * 6, light = 60 + random() * 190;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const along = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2)));
      if (Math.hypot(x - x1 - along * (x2 - x1), y - y1 - along * (y2 - y1)) < thick) rgba.set([light, light, light, 255], (y * SIZE + x) * 4);
    }
  }
  return rgba;
}

// Draws an item that covers most of its tile and with it most of the warning sign: a gray disc with a hole.
function drawBig() {
  const rgba = draw();
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const far = Math.hypot(x - 64, y - 64);
    if (far > 20 && far < 54) rgba.set([150 + (x + y) % 9, 150, 150, 255], (y * SIZE + x) * 4);
  }
  return rgba;
}

const pictures = {}, prints = {};
for (const slot of SLOTS) {
  prints[slot] = {};
  for (let n = 0; n < 40; n++) {
    const name = slot + n;
    pictures[name] = name === "S17" ? drawBig() : draw();
    prints[slot][name] = Scan.fingerprint(pictures[name], SIZE, SIZE);
  }
}

// Paints a screen. "unit" is the size of the menu, (left, top) moves it, "sign" lists tiles with a warning sign.
// The colors of the menu are blue and yellow here and the picture is a bit noisy, as after saving it as JPG.
function screen(width, height, offered, { unit = height / LAYOUT.height, left = 0, top = 0, sign = [],
  scaleV = 1, lift = 0, barX = 0, barY = 0, angle = 0 } = {}) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const put = (x, y, v) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const k = (y * width + x) * 4, c = Math.max(0, Math.min(255, v * scaleV + lift));
    data[k] = c * .8; data[k + 1] = c; data[k + 2] = c * 1.3;
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (x < barX || x >= width - barX || y < barY || y >= height - barY) {
      const k = (y * width + x) * 4; data[k] = data[k + 1] = data[k + 2] = 0;
    } else put(x, y, 50 + 4 * random());
  }
  offered.forEach((name, n) => {
    const size = LAYOUT.picture * unit, row = n / 3 | 0;
    const x0 = barX + left + (LAYOUT.x + n % 3 * LAYOUT.right) * unit - size / 2;
    const y0 = barY + top + (LAYOUT.y + row * LAYOUT.down) * unit - size / 2;
    for (let y = Math.ceil(y0); y < y0 + size; y++) for (let x = Math.ceil(x0); x < x0 + size; x++) {
      const u = (x - x0) / size, v = (y - y0) / size, k = ((v * SIZE | 0) * SIZE + (u * SIZE | 0)) * 4, p = pictures[name];
      const px = (u - .5) * LAYOUT.picture, py = (v - .5) * LAYOUT.picture;
      // The sign: a triangle, 87 units wide and 78 units high, with an exclamation mark cut out.
      const mark = (px > -3 && px < 6 && py > -16 && py < 12) || Math.hypot(px - 1.5, py - 22) < 5;
      const ground = sign.includes(name) && !mark && py > -41 && py < 37 && Math.abs(px - 1.5) < (py + 41) * .558 ? 75 : 52;
      put(x, y, (p[k + 3] ? p[k] * .45 + 20 : ground) + 4 * random());
    }
    // The thin line above and below every row.
    for (const y of [y0 - 4 * unit, y0 + size + 4 * unit]) for (let x = Math.max(0, x0 | 0); x < x0 + size; x++) if (y > 0 && y < height) put(x, y | 0, 110);
  });
  if (!angle) return { data, width, height };
  const rad = angle * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad), cx = width / 2, cy = height / 2;
  const rot = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const sx = Math.round(cx + (x - cx) * cos + (y - cy) * sin), sy = Math.round(cy - (x - cx) * sin + (y - cy) * cos);
    const dst = (y * width + x) * 4;
    if (sx < 0 || sy < 0 || sx >= width || sy >= height) { rot[dst] = rot[dst + 1] = rot[dst + 2] = 12; continue; }
    const src = (sy * width + sx) * 4;
    rot[dst] = data[src]; rot[dst + 1] = data[src + 1]; rot[dst + 2] = data[src + 2];
  }
  return { data: rot, width, height };
}
const offered = SLOTS.flatMap(slot => [3, 17, 31].map(n => slot + n));
const names = result => SLOTS.flatMap(slot => result[slot].map(x => x.n));
function reads(text, image, signs = []) {
  const result = Scan.read(image, prints);
  assert.ok(result.found, text);
  assert.deepEqual(names(result), offered, text);
  assert.deepEqual(SLOTS.flatMap(slot => result[slot]).filter(x => x.sign).map(x => x.n), signs, text + ": signs");
}
reads("21:9", screen(3440, 1440, offered));
reads("16:9 with 1080 pixels", screen(1920, 1080, offered));
reads("16:10", screen(1920, 1200, offered));
reads("32:9 centered 16:9 UI", screen(5120, 1440, offered, { left: 1280, sign: ["F17", "S31"] }), ["F17", "S31"]);
reads("4:3 width-scaled", screen(1440, 1080, offered, { unit: 1440 / 2560, top: (1080 - 1440 * 9 / 16) / 2, sign: ["F17", "S31"] }), ["F17", "S31"]);
reads("small screenshot", screen(1280, 720, offered));
reads("two warning signs", screen(1920, 1080, offered, { sign: ["F17", "S31"] }), ["F17", "S31"]);
reads("a sign behind a big item", screen(1920, 1080, offered, { sign: ["P3", "S17"] }), ["P3", "S17"]);
reads("a warning sign on every tile", screen(1920, 1080, offered, { sign: offered }), offered);
reads("washed out HDR", screen(1920, 1080, offered, { scaleV: .45, lift: 75, sign: ["F17", "S31"] }), ["F17", "S31"]);
reads("black bars pillarboxed", screen(2560, 1080, offered, { barX: 320, unit: 1080 / LAYOUT.height, sign: ["F17", "S31"] }), ["F17", "S31"]);
reads("black bars letterboxed", screen(1920, 1440, offered, { barY: 180, unit: 1080 / LAYOUT.height, sign: ["F17", "S31"] }), ["F17", "S31"]);
// The search: cropped screenshot, scaled menus (85% and 125%), and a slightly rotated photo.
reads("only the tiles", screen(560, 520, offered, { unit: 1, left: -100, top: -180, sign: ["F17", "S31"] }), ["F17", "S31"]);
reads("UI scale 85%", screen(1920, 1080, offered, { unit: 1080 / LAYOUT.height * .85, sign: ["F17", "S31"] }), ["F17", "S31"]);
reads("UI scale 125%", screen(1920, 1080, offered, { unit: 1080 / LAYOUT.height * 1.25, sign: ["F17", "S31"] }), ["F17", "S31"]);
reads("smaller menu", screen(1920, 1080, offered, { unit: .55, left: 140, top: 90 }));
reads("slightly rotated (2 deg)", screen(1920, 1080, offered, { angle: 2 }));

// A picture of something else or a steeply tilted photo must not be taken for the Archimedea screen.
assert.equal(Scan.read(screen(1280, 720, []), prints).found, false);
assert.equal(Scan.read(screen(1920, 1080, offered, { angle: 12 }), prints).found, false);
// An item we do not know must not be reported as sure.
const less = { ...prints, P: { ...prints.P } };
delete less.P.P17;
assert.equal(Scan.read(screen(1920, 1080, offered), less).P[1].sure, false);

// Every item with a picture needs a fingerprint. If this fails: node tools/prints.js
const read = name => { const t = fs.readFileSync(path.join(__dirname, "../data", name), "utf8"); return JSON.parse(t.slice(t.indexOf("=") + 1).trim().replace(/;$/, "")); };
const items = read("items.js"), real = read("prints.js");
for (const item of [...items.frames.map(x => ({ ...x, s: "F" })), ...items.weapons])
  if (item.img) assert.ok(real[item.s][item.n], "no fingerprint for " + item.n + ", run: node tools/prints.js");
console.log("scan ok");
