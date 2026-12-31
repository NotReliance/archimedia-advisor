// WHAT THIS FILE IS FOR
// In the game, the Archimedea screen shows the three offered Warframes and the nine offered weapons only as small
// gray pictures, without their names. This file looks at a screenshot of that screen and finds out which items they
// are, so that nobody has to pick twelve items from a list by hand.
//
// HOW IT WORKS
// The gray pictures are the normal item pictures of the game, only darker. We cannot compare colors or brightness,
// because every player can choose other colors for the menus. But the outlines stay the same. So for every picture
// we make a "fingerprint": a grid of 16 x 16 fields, and each field says how many outlines run through it.
// data/prints.js holds the fingerprints of all known items. For the screenshot we make fingerprints in the same way
// and look which known one is the most similar.
//
// WHEN IT RUNS
// Only when somebody chooses a screenshot. The screenshot is never sent anywhere, all of this happens on the
// device. The file knows nothing about the page, so it also runs in Node (test/scan.js, tools/prints.js).
//
// Word list: a "slot" is one of F (Warframe), P (primary), S (secondary) or M (melee). A "tile" is the place of one
// item on the screen: four rows with three tiles each. "Units" are pixels of a screen that is 1440 pixels high.
(function (root) {
  "use strict";
  const GRID = 16;     // a fingerprint has 16 x 16 fields
  const CELL = 6;      // each field is made from 6 x 6 pixels,
  const PIC = GRID * CELL; // so every picture is first brought to 96 x 96 pixels

  // Where the tiles are, in units. The game keeps this block at the left edge and only makes it bigger or smaller
  // with the height of the screen. Measured on screens of 21:9 and 16:9.
  const LAYOUT = { height: 1440, x: 192.5, y: 262.5, right: 150, down: 121.5, picture: 101 };
  const SLOTS = ["F", "P", "S", "M"];

  // ---------- Small picture tools ----------

  // Turns colored pixels (red, green, blue, alpha one after the other) into brightness values from 0 to 255.
  function toGray(rgba, count) {
    const gray = new Float32Array(count);
    for (let i = 0, p = 0; i < count; i++, p += 4) gray[i] = .299 * rgba[p] + .587 * rgba[p + 1] + .114 * rgba[p + 2];
    return gray;
  }

  // Cuts out a square and brings it to size x size pixels. (left, top) is the corner in the big picture, "step" says
  // how many pixels of the big picture become one pixel. Pixels outside of the picture repeat its edge.
  function cut(gray, width, height, left, top, step, size) {
    const out = new Float32Array(size * size), fine = Math.max(1, Math.round(step));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let sum = 0;
      // For big steps we look at several points and take the average, so that no detail is skipped.
      for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) {
        const px = Math.min(width - 1.001, Math.max(0, left + (x + (i + .5) / fine) * step - .5));
        const py = Math.min(height - 1.001, Math.max(0, top + (y + (j + .5) / fine) * step - .5));
        const x0 = px | 0, y0 = py | 0, fx = px - x0, fy = py - y0, k = y0 * width + x0;
        sum += (gray[k] * (1 - fx) + gray[k + 1] * fx) * (1 - fy) + (gray[k + width] * (1 - fx) + gray[k + width + 1] * fx) * fy;
      }
      out[y * size + x] = sum / (fine * fine);
    }
    return out;
  }

  // Softens the picture a little, so that single noisy pixels do not count as outlines.
  const SOFT = [.022, .2285, .499, .2285, .022];
  function soften(pic, size) {
    const pass = (from, dx, dy) => {
      const to = new Float32Array(size * size), last = size - 1;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        let sum = 0;
        for (let k = -2; k <= 2; k++)
          sum += SOFT[k + 2] * from[Math.min(last, Math.max(0, y + k * dy)) * size + Math.min(last, Math.max(0, x + k * dx))];
        to[y * size + x] = sum;
      }
      return to;
    };
    return pass(pass(pic, 1, 0), 0, 1);
  }

  // Finds the outlines: the more the brightness changes from one pixel to the next, the higher the value.
  function outlines(pic, size) {
    const out = new Float32Array(size * size), last = size - 1;
    for (let y = 0; y < size; y++) {
      const up = Math.max(0, y - 1) * size, mid = y * size, down = Math.min(last, y + 1) * size;
      for (let x = 0; x < size; x++) {
        const l = Math.max(0, x - 1), r = Math.min(last, x + 1);
        const across = pic[up + r] + 2 * pic[mid + r] + pic[down + r] - pic[up + l] - 2 * pic[mid + l] - pic[down + l];
        const along = pic[down + l] + 2 * pic[down + x] + pic[down + r] - pic[up + l] - 2 * pic[up + x] - pic[up + r];
        out[mid + x] = Math.sqrt(across * across + along * along);
      }
    }
    return out;
  }

  // A table of running sums. With it, the sum of any rectangle needs only four values. That makes it fast to try
  // many positions of the 16 x 16 grid.
  function runningSums(pic, size) {
    const wide = size + 1, sums = new Float64Array(wide * wide);
    for (let y = 0; y < size; y++) for (let x = 0, row = 0; x < size; x++) {
      row += pic[y * size + x];
      sums[(y + 1) * wide + x + 1] = sums[y * wide + x + 1] + row;
    }
    return sums;
  }

  // Reads the 16 x 16 fields of a fingerprint, with the grid starting at pixel (left, top).
  function fields(sums, size, left, top) {
    const out = new Float32Array(GRID * GRID), wide = size + 1;
    for (let y = 0; y < GRID; y++) {
      const a = (top + y * CELL) * wide + left, b = a + CELL * wide;
      for (let x = 0; x < GRID; x++) {
        const p = x * CELL, q = p + CELL;
        out[y * GRID + x] = sums[b + q] - sums[b + p] - sums[a + q] + sums[a + p];
      }
    }
    return out;
  }

  // Makes fingerprints comparable: the average becomes 0 and the length becomes 1. After that, multiplying two
  // fingerprints field by field and adding everything up gives 1 for "the same" and about 0 for "nothing alike".
  function level(print) {
    let mean = 0, length = 0;
    for (const v of print) mean += v / print.length;
    for (const v of print) length += (v - mean) * (v - mean);
    length = Math.sqrt(length) || 1;
    return print.map(v => (v - mean) / length);
  }

  // ---------- Fingerprints of the known items ----------

  // Makes the fingerprint of one item picture, as text for data/prints.js. Used by tools/prints.js.
  // The game shows the pictures dark and half see-through on a gray ground, so we do the same first.
  function fingerprint(rgba, width, height) {
    const gray = toGray(rgba, width * height);
    for (let i = 0; i < gray.length; i++) {
      const solid = rgba[i * 4 + 3] / 255;
      gray[i] = gray[i] * solid * .45 + 55 * (1 - solid * .6);
    }
    const pic = cut(gray, width, height, 0, 0, width / PIC, PIC);
    const print = fields(runningSums(outlines(soften(pic, PIC), PIC), PIC), PIC, 0, 0);
    // Every field becomes a number from 0 to 15, two of them fit into one character of the stored text.
    const top = Math.max(...print) || 1;
    let text = "";
    for (let i = 0; i < print.length; i += 2)
      text += String.fromCharCode(Math.round(print[i] / top * 15) * 16 + Math.round(print[i + 1] / top * 15));
    return btoa(text);
  }

  // The way back: from the text in data/prints.js to the 256 numbers.
  function unpack(text) {
    const bytes = atob(text), out = new Float32Array(bytes.length * 2);
    for (let i = 0; i < bytes.length; i++) {
      out[2 * i] = bytes.charCodeAt(i) >> 4;
      out[2 * i + 1] = bytes.charCodeAt(i) & 15;
    }
    return out;
  }

  // Unpacks all items once and keeps them for the next screenshot.
  const ready = new WeakMap();
  function known(prints) {
    if (!ready.has(prints)) ready.set(prints, Object.fromEntries(SLOTS.map(slot =>
      [slot, Object.entries(prints[slot]).map(([name, text]) => {
        const raw = unpack(text), print = level(raw);
        return { n: name, raw, print, sign: alike(print, SIGN) };   // sign: how much it looks like the warning sign
      })])));
    return ready.get(prints);
  }

  // ---------- The warning sign ----------

  // On some tiles the game draws a big triangle with an exclamation mark behind the item. Its outlines disturb the
  // comparison, so we draw the same sign here, make its fingerprint and take its part out of the tile.
  const CORNERS = [[2, -41], [45, 37], [-42, 37]];   // the corners of the triangle, in units from the middle of the tile
  const SIGN = (() => {
    const pic = new Float32Array(PIC * PIC);
    // Tells on which side of the line from a to b a point lies: a value above 0 means inside of the triangle.
    const inside = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) > 0;
    for (let j = 0; j < PIC; j++) for (let i = 0; i < PIC; i++) {
      const x = ((i + .5) / PIC - .5) * LAYOUT.picture, y = ((j + .5) / PIC - .5) * LAYOUT.picture;
      const mark = (x > -3 && x < 6 && y > -16 && y < 12) || Math.hypot(x - 1.5, y - 22) < 5;
      pic[j * PIC + i] = !mark && CORNERS.every((c, k) => inside(c, CORNERS[(k + 1) % 3], x, y)) ? 70 : 50;
    }
    return level(fields(runningSums(outlines(soften(pic, PIC), PIC), PIC), PIC, 0, 0));
  })();

  // While comparing, a tile is treated as marked when at least this much of the sign is left. Measured: 0.25 and more
  // on tiles where the item covers little of the sign, 0.08 and less without a sign.
  const SIGN_FROM = .16;

  // Multiplies two fingerprints field by field and adds everything up: 1 means the same, 0 nothing alike.
  function alike(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
  }

  // ---------- Reading a screenshot ----------

  // Looks at one tile and returns the best items, the most similar one first: [{n: name, v: 0 to 1, sign}, ...].
  // The tile can be a few pixels off, so many positions and a few sizes are tried and the best result counts.
  // With "near" (position and size that fitted the other tiles) only the places close to it are tried.
  const MOVE = 9, SIZES = [.94, .97, 1, 1.03, 1.06];
  function readTile(gray, width, height, centerX, centerY, unit, items, near) {
    const best = items.map(item => ({ n: item.n, v: -1, sign: false })), size = PIC + 2 * MOVE;
    for (const grow of near ? SIZES.filter(g => Math.abs(g - near[2]) < .04) : SIZES) {
      const step = LAYOUT.picture * grow * unit / PIC;
      const pic = cut(gray, width, height, centerX - size / 2 * step, centerY - size / 2 * step, step, size);
      const sums = runningSums(outlines(soften(pic, size), size), size);
      for (let y = 0; y <= 2 * MOVE; y += 2) for (let x = 0; x <= 2 * MOVE; x += 2) {
        if (near && (Math.abs(x - MOVE - near[0]) > 2 || Math.abs(y - MOVE - near[1]) > 2)) continue;
        const print = level(fields(sums, size, x, y)), sign = alike(print, SIGN);
        for (let i = 0; i < items.length; i++) {
          const plain = alike(print, items[i].print), shared = items[i].sign;
          // How much of the sign is left when the item is taken away? If it is a lot, the tile has a sign, and we
          // compare the item with what is left when the sign is taken away.
          const rest = (sign - plain * shared) / (1 - shared * shared), has = rest > SIGN_FROM;
          const v = has ? (plain - sign * shared) / Math.sqrt((1 - sign * sign) * (1 - shared * shared)) : plain;
          if (v > best[i].v) best[i] = { n: items[i].n, v, sign: has, at: [x - MOVE, y - MOVE, grow] };
        }
      }
    }
    return best.sort((a, b) => b.v - a.v);
  }

  // Fits a linear grid (a + b * col + c * row) to measured tile centers by least squares.
  // Recovers the exact scale and slight rotation/tilt from the clear tiles so outer rows and warning signs stay aligned.
  function fitPlane(points, pick) {
    let n = points.length, sc = 0, sr = 0, scc = 0, scr = 0, srr = 0, sv = 0, scv = 0, srv = 0;
    for (const p of points) {
      const c = p.col, r = p.row, v = pick(p);
      sc += c; sr += r; scc += c * c; scr += c * r; srr += r * r; sv += v; scv += c * v; srv += r * v;
    }
    const m = [[n, sc, sr, sv], [sc, scc, scr, scv], [sr, scr, srr, srv]];
    for (let col = 0; col < 3; col++) {
      let piv = col;
      for (let r = col + 1; r < 3; r++) if (Math.abs(m[r][col]) > Math.abs(m[piv][col])) piv = r;
      if (Math.abs(m[piv][col]) < 1e-6) return null;
      [m[col], m[piv]] = [m[piv], m[col]];
      for (let j = col + 1; j < 4; j++) m[col][j] /= m[col][col];
      for (let r = 0; r < 3; r++) if (r !== col) {
        const f = m[r][col];
        for (let j = col + 1; j < 4; j++) m[r][j] -= f * m[col][j];
      }
    }
    return [m[0][3], m[1][3], m[2][3]];
  }

  function fitGrid(clear, unit) {
    if (clear.length < 4) return null;
    const fx = fitPlane(clear, p => p.cx), fy = fitPlane(clear, p => p.cy);
    if (!fx || !fy) return null;
    const ux = fx[1], vx = fx[2], uy = fy[1], vy = fy[2];
    const expRight = LAYOUT.right * unit, expDown = LAYOUT.down * unit;
    if (ux < expRight * .86 || ux > expRight * 1.14 || vy < expDown * .86 || vy > expDown * 1.14) return null;
    if (Math.abs(vx) > ux * .22 || Math.abs(uy) > vy * .22) return null;
    const fitUnit = (Math.hypot(ux, uy) / LAYOUT.right + Math.hypot(vx, vy) / LAYOUT.down) / 2;
    const scaleDiff = Math.abs(fitUnit / unit - 1), skew = Math.max(Math.abs(vx) / ux, Math.abs(uy) / vy);
    const maxShift = Math.max(...clear.map(p => Math.max(Math.abs(p.at[0]), Math.abs(p.at[1]))));
    if (scaleDiff < .015 && skew < .015 && maxShift <= 2) return null;
    return {
      unit: fitUnit,
      at: (row, col) => [fx[0] + col * ux + row * vx, fy[0] + col * uy + row * vy]
    };
  }

  // Reads all twelve tiles. (left, top) is the corner of the picture where the block of tiles is measured from, and
  // "unit" says how many pixels of the screenshot one unit has.
  function readTiles(gray, width, height, left, top, unit, items) {
    const baseAt = (row, col) => [left + (LAYOUT.x + col * LAYOUT.right) * unit, top + (LAYOUT.y + row * LAYOUT.down) * unit];
    const tile = (row, col, cx, cy, u, near) => readTile(gray, width, height, cx, cy, u, items[SLOTS[row]], near);
    const all = SLOTS.map((slot, row) => [0, 1, 2].map(col => {
      const [cx, cy] = baseAt(row, col);
      return tile(row, col, cx, cy, unit);
    }));
    // All tiles lie on one regular grid. The clear ones show the exact position, size and any slight tilt for the rest.
    const clear = [];
    all.forEach((lists, row) => lists.forEach((list, col) => {
      if (list[0].v < CLEAR) return;
      const [bx, by] = baseAt(row, col), at = list[0].at, step = LAYOUT.picture * at[2] * unit / PIC;
      clear.push({ row, col, at, cx: bx + at[0] * step, cy: by + at[1] * step });
    }));
    if (clear.length >= 4) {
      const grid = fitGrid(clear, unit);
      if (grid) {
        all.forEach((list, row) => list.forEach((found, col) => {
          if (found[0].v < CLEAR) {
            const [cx, cy] = grid.at(row, col);
            list[col] = tile(row, col, cx, cy, grid.unit, [0, 0, 1]);
          }
        }));
        const center = (row, col) => [...grid.at(row, col), grid.unit];
        findSigns(gray, width, height, center, all);
      } else {
        const middle = k => clear.map(p => p.at[k]).sort((a, b) => a - b)[clear.length >> 1], near = [0, 1, 2].map(middle);
        all.forEach((list, row) => list.forEach((found, col) => {
          if (found[0].v < CLEAR) {
            const [cx, cy] = baseAt(row, col);
            list[col] = tile(row, col, cx, cy, unit, near);
          }
        }));
        const size = LAYOUT.picture * near[2] / PIC;
        const center = (row, col) => {
          const [bx, by] = baseAt(row, col);
          return [bx + near[0] * size * unit, by + near[1] * size * unit, unit];
        };
        findSigns(gray, width, height, center, all);
      }
    }
    return all;
  }

  // Finds out which tiles have a warning sign, and writes it to list.sign of each tile. Big items cover most of the
  // sign, so comparing outlines is not enough here. But the ground inside of the triangle is always a bit brighter
  // than the ground outside, and by the same amount ("step") on the whole screen. So we walk along the three sides of
  // the triangle and compare a point just inside with a point just outside. Pairs where the item covers the outer
  // point do not count. With a sign the inner points are brighter by exactly that step, without one they are as dark
  // as the outer ones.
  const SIDES = CORNERS.flatMap((from, k) => {
    const to = CORNERS[(k + 1) % 3], x = to[0] - from[0], y = to[1] - from[1], length = Math.hypot(x, y);
    // 48 pairs on each side, without the ends, because the corners are round. Each point is 3.5 units off the line.
    return Array.from({ length: 48 }, (_, i) => {
      const t = .09 + .82 * i / 47, off = 3.5 / length;
      return [1, -1].map(side => [from[0] + x * t - y * off * side, from[1] + y * t + x * off * side]);
    });
  });
  const SAME = 4;   // brightness values that differ by up to 4 of 255 count as the same
  function findSigns(gray, width, height, center, all) {
    const middle = list => list.sort((a, b) => a - b)[list.length >> 1];
    const tiles = all.flatMap((lists, row) => lists.map((list, column) => {
      const [cx, cy, u] = center(row, column, list);
      const bright = ([x, y]) => {
        const px = cx + x * u - .5, py = cy + y * u - .5;
        return gray[Math.min(height - 1, Math.max(0, Math.round(py))) * width + Math.min(width - 1, Math.max(0, Math.round(px)))];
      };
      // How bright is the ground? Items never reach the strips to the left and right of the tile.
      const beside = [];
      for (let y = -40; y <= 40; y += 3) for (let x = 56; x <= 72; x += 3) beside.push(bright([x, y]), bright([-x, y]));
      const ground = middle(beside);
      const inner = SIDES.map(pair => pair.map(point => bright(point) - ground))
        .filter(([, outside]) => Math.abs(outside) <= SAME).map(([inside]) => inside);
      // The number of inner points that are brighter than the ground by about this much.
      const count = (step, tol = SAME) => inner.filter(v => Math.abs(v - step) <= tol).length;
      return { list, count, dark: count(0) };
    }));
    // The step is taken from the tiles where it is easy to see.
    const steps = [];
    for (const tile of tiles) {
      let best = 0, step = 0;
      for (let test = 6; test <= 65; test++) if (tile.count(test) > best) { best = tile.count(test); step = test; }
      if (best >= 20 && best > 2 * tile.dark) steps.push(step);
    }
    const step = steps.length ? middle(steps) : 0;
    const tol = Math.min(SAME, Math.max(2, Math.floor(step * .35)));
    // Three bright pairs are enough, because Warframes cover nearly the whole edge. What counts more is that there are
    // hardly any dark ones: without a sign a tile has many of them.
    for (const { list, count } of tiles) {
      const brightCount = count(step, SAME), darkCount = count(0, tol);
      list.sign = step > 0 && brightCount >= 3 && brightCount > 2 * darkCount;
    }
  }

  // From this similarity on a tile is clear enough to tell where the others are.
  const CLEAR = .8;
  // An item counts as sure when it is very similar and clearly more similar than the second best. Measured: right
  // items reach 0.85 to 0.98. When the right item was missing in our list, the wrong one never got above 0.84.
  const SURE = .85, LEAD = .04;
  const isSure = list => list[0].v >= SURE && list[0].v - list[1].v >= LEAD;

  // Searches the block of tiles anywhere in the picture and in any size. Needed when the screenshot was cropped, when
  // the game runs in a window, or when the player chose another menu size. It works like the reading above, but
  // coarse, to stay fast: small pictures, 8 x 8 fields, big steps. For every size it first looks only for three
  // Warframes next to each other. The few best places are then checked with all twelve tiles.
  // Returns the best places as {sum, left, top, unit} for readTiles(), the best one first.
  const HALF = GRID / 2;                      // 8 x 8 fields,
  const SMALL = HALF * CELL;                  // made from pictures of 48 x 48 pixels
  function find(gray, width, height, items) {
    const lists = SLOTS.map(slot => coarseItems(items[slot])), print = new Float32Array(HALF * HALF), places = [];
    // From tiles that are 4.5 % of the height of the picture up to 24 %, each time 6 % bigger.
    for (let part = .045; part < .24; part *= 1.06) {
      const step = part * height / SMALL, unit = part * height / LAYOUT.picture;
      const cols = Math.floor(width / step / CELL), rows = Math.floor(height / step / CELL);
      const right = LAYOUT.right * unit / step / CELL, down = LAYOUT.down * unit / step / CELL;
      const across = cols - HALF + 1, along = rows - HALF + 1;
      if (across <= 2 * right || along <= 3 * down) continue;   // the block of tiles would not fit in
      const sums = coarseSums(gray, width, height, step, cols, rows);
      // How similar is the most similar item of a slot at field (x, y)?
      const similar = (row, x, y) => {
        if (x < 0 || y < 0 || x >= across || y >= along) return 0;
        for (let j = 0; j < HALF; j++) for (let i = 0; i < HALF; i++) print[j * HALF + i] = sums[(y + j) * cols + x + i];
        return mostAlike(print, lists[row]);
      };
      const high = Math.ceil(along - 3 * down), map = new Float32Array(across * high), good = [];
      for (let y = 0; y < high; y++) for (let x = 0; x < across; x++) map[y * across + x] = similar(0, x, y);
      for (let y = 0; y < high; y++) for (let x = 0; x + 2 * right < across; x++) {
        const k = y * across + x, sum = map[k] + map[k + Math.round(right)] + map[k + Math.round(2 * right)];
        if (good.length < 6 || sum > good[5].sum) {
          good.push({ sum, x, y });
          good.sort((a, b) => b.sum - a.sum).splice(6);
        }
      }
      for (const { x, y, sum } of good) {
        let all = sum;
        for (let r = 1; r < 4; r++) for (let c = 0; c < 3; c++) all += similar(r, Math.round(x + c * right), Math.round(y + r * down));
        places.push({ sum: all, unit, left: (x + HALF / 2) * CELL * step - LAYOUT.x * unit, top: (y + HALF / 2) * CELL * step - LAYOUT.y * unit });
      }
    }
    return places.sort((a, b) => b.sum - a.sum);
  }

  // The coarse fingerprints of all items of a slot, one after the other in a single long list. The computer gets
  // through one long list much faster than through many small ones.
  function coarseItems(items) {
    const size = HALF * HALF, all = new Float32Array(items.length * size);
    items.forEach((item, n) => {
      const out = new Float32Array(size);
      for (let i = 0; i < item.raw.length; i++) out[(i / GRID >> 1) * HALF + (i % GRID >> 1)] += item.raw[i];
      all.set(level(out), n * size);
    });
    return all;
  }

  // Compares one coarse fingerprint with such a long list and returns the highest similarity.
  function mostAlike(print, all) {
    const size = print.length;
    let mean = 0, length = 0, top = 0;
    for (let i = 0; i < size; i++) mean += print[i];
    mean /= size;
    for (let i = 0; i < size; i++) length += (print[i] - mean) * (print[i] - mean);
    if (!length) return 0;
    for (let n = 0; n < all.length; n += size) {
      let sum = 0;
      for (let i = 0; i < size; i++) sum += print[i] * all[n + i];
      if (sum > top) top = sum;
    }
    return top / Math.sqrt(length);
  }

  // Makes the whole picture smaller and returns how many outlines run through each field of 6 x 6 pixels.
  function coarseSums(gray, width, height, step, cols, rows) {
    const w = cols * CELL, h = rows * CELL, pic = new Float32Array(w * h), out = new Float32Array(cols * rows);
    const fine = Math.max(1, Math.round(step));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++)
        sum += gray[Math.min(height - 1, (y + (j + .5) / fine) * step | 0) * width + Math.min(width - 1, (x + (i + .5) / fine) * step | 0)];
      pic[y * w + x] = sum / (fine * fine);
    }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const k = y * w + x, a = pic[k + 1] - pic[k - 1], b = pic[k + w] - pic[k - w];
      out[(y / CELL | 0) * cols + (x / CELL | 0)] += Math.sqrt(a * a + b * b);
    }
    return out;
  }

  // Finds solid black bars (letterbox or pillarbox) along the edges so screenshots with bars still hit the fast path.
  function trimBars(gray, width, height) {
    const darkRow = y => { for (let x = 0; x < width; x += 4) if (gray[y * width + x] > 8) return false; return true; };
    const darkCol = x => { for (let y = 0; y < height; y += 4) if (gray[y * width + x] > 8) return false; return true; };
    let left = 0, right = width - 1, top = 0, bottom = height - 1;
    while (top < bottom && darkRow(top)) top++;
    while (bottom > top && darkRow(bottom)) bottom--;
    while (left < right && darkCol(left)) left++;
    while (right > left && darkCol(right)) right--;
    const w = right - left + 1, h = bottom - top + 1;
    const trimmed = left >= 16 || width - 1 - right >= 16 || top >= 16 || height - 1 - bottom >= 16;
    return trimmed && w >= 300 && h >= 300 ? { left, top, w, h } : { left: 0, top: 0, w: width, h: height };
  }

  // Reads the whole screen. "image" is {data, width, height}, the same form that a canvas gives (getImageData).
  // Returns {found, reason?, F, P, S, M}. "found" is false when this is probably not a picture of the Archimedea screen.
  // Every slot has three tiles: {n: name, sure, sign, others: [the next best names]}.
  //   sure  false: show it as "please check". The right name can be missing completely.
  //   sign  true: the item is not in the arsenal of the player (warning triangle in the game).
  function read(image, prints) {
    const { width, height } = image, gray = toGray(image.data, width * height), items = known(prints);
    const sure = tiles => tiles.flat().filter(isSure).length;
    const box = trimBars(gray, width, height);
    // First the normal place (after trimming any black bars). On 32:9 and 4:3, also try the game's centered safe zone
    // before falling back to the slower full-picture search.
    let tiles = readTiles(gray, width, height, box.left, box.top, box.h / LAYOUT.height, items);
    const ratio = box.w / box.h;
    if (sure(tiles) < ENOUGH && ratio > 2.4) {
      const other = readTiles(gray, width, height, box.left + (box.w - box.h * 16 / 9) / 2, box.top, box.h / LAYOUT.height, items);
      if (sure(other) > sure(tiles)) tiles = other;
    }
    if (sure(tiles) < ENOUGH && ratio < 1.5) {
      const other = readTiles(gray, width, height, box.left, box.top + (box.h - box.w * 9 / 16) / 2, box.w / 2560, items);
      if (sure(other) > sure(tiles)) tiles = other;
    }
    if (sure(tiles) < ENOUGH) {
      for (const place of find(gray, width, height, items).slice(0, 3)) {
        const other = readTiles(gray, width, height, place.left, place.top, place.unit, items);
        if (sure(other) > sure(tiles)) tiles = other;
        if (sure(tiles) >= ENOUGH) break;
      }
    }
    const sureCount = sure(tiles);
    const result = { found: sureCount >= ENOUGH };
    if (!result.found && sureCount >= 2) result.reason = "tilted";
    SLOTS.forEach((slot, row) => {
      result[slot] = tiles[row].map(list => ({ n: list[0].n, v: list[0].v, sure: isSure(list), sign: Boolean(list.sign),
        others: list.slice(1, 4).map(x => x.n) }));
    });
    return result;
  }
  const ENOUGH = 6;   // from this many sure items on, the picture counts as the Archimedea screen

  // Opens a picture (a chosen file, or one pasted from the clipboard) and returns its pixels for read(). Only works
  // in a browser. Very big pictures are made smaller first, because more than 1440 lines do not help.
  async function open(file) {
    const picture = await createImageBitmap(file), scale = Math.min(1, LAYOUT.height / picture.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    pen.imageSmoothingQuality = "high";
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    return pen.getImageData(0, 0, canvas.width, canvas.height);
  }

  // Loads another file of the app into the page, only when it is needed.
  const load = path => new Promise((done, fail) => {
    const script = document.createElement("script");
    script.src = path;
    script.onload = done;
    script.onerror = () => fail(Error("Could not load " + path));
    document.head.append(script);
  });

  // The one function the page needs: give it a picture file, get the result of read().
  // The reading can take a few seconds. So it runs in a second, invisible copy of this file next to the page (a
  // "worker"), and the page stays usable. Where the browser does not allow that, for example when index.html was
  // opened straight from the disk, the page does the work itself.
  async function fromFile(file) {
    const image = await open(file);
    try {
      return await new Promise((done, fail) => {
        const worker = new Worker("scan.js");
        worker.onmessage = answer => { worker.terminate(); done(answer.data); };
        worker.onerror = () => { worker.terminate(); fail(Error("no worker")); };
        worker.postMessage(image);
      });
    } catch (error) {
      if (!root.PRINTS) await load("data/prints.js");
      return read(image, root.PRINTS);
    }
  }

  const Scan = { fromFile, read, fingerprint, LAYOUT };
  if (typeof module === "object" && module.exports) module.exports = Scan;
  else root.Scan = Scan;

  // This part only runs in the invisible copy: load the fingerprints, wait for a picture, send back the result.
  if (typeof importScripts === "function") {
    root.window = root;
    importScripts("data/prints.js");
    root.onmessage = message => root.postMessage(read(message.data, root.PRINTS));
  }
})(typeof window === "object" ? window : globalThis);
