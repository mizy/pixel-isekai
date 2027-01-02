// Static measurement study. Source contours remain in the image's coordinate space.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('.', import.meta.url));
const dirs = ['down', 'se', 'right', 'ne', 'up'];
const modelNames = ['three-half', 'four'];
// crop bounds, neck axis, skull/chin/floor, arm boundaries at shoulder/armpit/elbow/hip/wrist, crotch, knee, leg split, footwear axes.
const views = [
  [
    [0, 395, 228, 78, 289, 809, [174, 173, 174, 160, 144], [282, 282, 283, 295, 313], 523, 626, 229, [185, 275]],
    [395, 713, 555, 78, 287, 809, [499, 486, 506, 475, 470], [583, 589, 598, 609, 634], 520, 625, 563, [529, 588]],
    [713, 1045, 889, 79, 287, 808, [854, 850, 857, 854, 853], [900, 903, 893, 895, 902], 511, 619, 0, [883]],
    [
      1045,
      1375,
      1200,
      79,
      283,
      806,
      [1143, 1147, 1148, 1138, 1134],
      [1219, 1221, 1239, 1246, 1255],
      531,
      622,
      1205,
      [1170, 1240],
    ],
    [
      1375,
      1774,
      1546,
      78,
      284,
      810,
      [1490, 1489, 1478, 1466, 1449],
      [1603, 1603, 1616, 1630, 1641],
      527,
      620,
      1547,
      [1500, 1590],
    ],
  ],
  [
    [0, 395, 222, 97, 276, 812, [169, 169, 172, 154, 143], [274, 276, 271, 292, 308], 509, 612, 225, [182, 272]],
    [395, 713, 536, 98, 277, 812, [527, 521, 495, 491, 478], [599, 611, 606, 624, 637], 511, 614, 551, [510, 576]],
    [713, 1045, 891, 98, 276, 811, [851, 848, 854, 854, 853], [893, 894, 893, 893, 900], 506, 618, 0, [892]],
    [
      1045,
      1375,
      1197,
      98,
      275,
      810,
      [1144, 1152, 1162, 1149, 1140],
      [1220, 1221, 1232, 1245, 1251],
      513,
      615,
      1202,
      [1164, 1230],
    ],
    [
      1375,
      1760,
      1544,
      96,
      273,
      812,
      [1490, 1490, 1478, 1462, 1448],
      [1600, 1600, 1614, 1629, 1643],
      516,
      613,
      1545,
      [1501, 1588],
    ],
  ],
];
const mix = (a, b, u) => a + (b - a) * u;
function at(t, ys, xs) {
  for (let i = 1; i < ys.length; i++)
    if (t <= ys[i]) return mix(xs[i - 1], xs[i], Math.max(0, (t - ys[i - 1]) / (ys[i] - ys[i - 1])));
  return xs.at(-1);
}
async function split(k) {
  const folder = root + modelNames[k] + '/',
    im = await loadImage(folder + 'source.png');
  const c = createCanvas(im.width, im.height),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  const pixels = g.getImageData(0, 0, im.width, im.height).data;
  const atlas = createCanvas(2048, 2048),
    a = atlas.getContext('2d');
  const manifest = { source: 'source.png', type: 'visible-static', views: {} };
  let U = 2,
    V = 2,
    maxH = 0;
  for (let i = 0; i < 5; i++) {
    const [l, r, cx, t, ch, b, L, R, hip, knee, divide, boots] = views[k][i];
    const flip = i === 1 && !k,
      sign = flip ? -1 : 1,
      h = ch - t;
    const shoulder = ch + 28,
      elbow = ch + 111,
      wrist = hip - 38;
    const group = (manifest.views[dirs[i]] = {
      headHeight: h,
      bodyHeight: b - t,
      axis: cx,
      chin: ch,
      top: t,
      floor: b,
      mirror: flip,
      boots: boots.map((x) => sign * (x - cx)).sort((a, b) => a - b),
      parts: {},
    });
    const raw = new Map(),
      width = r - l;
    const mask = new Uint8Array(width * im.height),
      q = [0];
    for (let j = 0; j < q.length; j++) {
      const n = q[j],
        x = n % width,
        y = Math.floor(n / width);
      if (mask[n]) continue;
      const idx = 4 * (im.width * y + x + l),
        red = pixels[idx],
        green = pixels[idx + 1],
        blue = pixels[idx + 2];
      if (green < 182 || red - blue > 32 || blue < 181) continue;
      mask[n] = 1;
      if (x > 0) q.push(n - 1);
      if (x + 1 < width) q.push(n + 1);
      if (y > 0) q.push(n - width);
      if (y + 1 < im.height) q.push(n + width);
    }
    let count = 0;
    for (let y = 0; y < im.height; y++)
      for (let x = l; x < r; x++) {
        if (mask[y * width + x - l]) continue;
        const idx = 4 * (im.width * y + x);
        if (y > ch && pixels[idx + 1] > 180 && pixels[idx] - pixels[idx + 2] < 23 && pixels[idx + 2] > 180) continue;
        const z = sign * (x - cx),
          ys = [shoulder - 5, shoulder + 42, elbow, hip - 65, wrist + 41];
        const left = at(y, ys, L) - (i === 0 && y < elbow ? 4 : 0),
          right = at(y, ys, R) + (i === 0 && y < elbow ? 4 : 0);
        const jaw =
          ch -
          (i === 0
            ? Math.max(0, Math.abs(z) - 4) * 0.24
            : i === 1
              ? Math.max(0, 40 - z) * 0.26
              : i === 2
                ? Math.max(0, 50 - z) * 0.16
                : 0);
        let id;
        if (y < jaw && y <= ch) id = 'head';
        else if (y >= shoulder - 5 && y < hip + 35 && (i === 2 ? x >= left && x < right : x < left || x > right)) {
          const near = i === 2 || (i === 1 ? z < 0 : z > 0);
          id = (near ? 'near' : 'far') + (y < elbow ? 'Arm' : 'Hand');
        } else if (y >= hip - 64 + Math.max(0, 62 - Math.abs(z)) * 0.96) {
          const near = i === 2 || (i === 1 ? sign * (x - divide) < 0 : sign * (x - divide) > 0);
          id = (near ? 'near' : 'far') + (y >= knee ? 'Boot' : '');
        } else id = 'body';
        if (!raw.has(id)) raw.set(id, []);
        raw.get(id).push([z, y, idx]);
        count++;
      }
    for (const [id, pts] of raw) {
      let x = Infinity,
        y = Infinity,
        end = -Infinity,
        last = -Infinity;
      for (const [m, n] of pts) {
        x = Math.min(x, m);
        y = Math.min(y, n);
        end = Math.max(end, m);
        last = Math.max(last, n);
      }
      const w = end + 1 - x,
        h = last + 1 - y;
      if (U + w >= atlas.width) {
        U = 2;
        V += maxH + 4;
        maxH = 0;
      }
      assert(V + h <= atlas.height);
      const cut = a.createImageData(w, h);
      for (const [m, n, p] of pts) cut.data.set(pixels.subarray(p, p + 4), 4 * ((n - y) * w + m - x));
      a.putImageData(cut, U, V);
      group.parts[id] = { uv: [U, V, w, h], offset: [x, y - b] };
      U += w + 4;
      maxH = Math.max(maxH, h);
    }
    group.pixels = count;
  }
  const packed = createCanvas(atlas.width, V + maxH + 2);
  packed.getContext('2d').drawImage(atlas, 0, 0);
  writeFileSync(folder + 'parts.png', packed.toBuffer('image/png'));
  writeFileSync(folder + 'parts.json', JSON.stringify(manifest, null, 2) + '\n');
}
for (let k = 0; k < 2; k++) await split(k);
const library = [];
for (const id of modelNames) {
  const folder = root + id + '/',
    meta = JSON.parse(readFileSync(folder + 'parts.json'));
  const page = await loadImage(folder + 'parts.png');
  library.push(dirs.map((d) => ({ ...meta.views[d], page })));
}
function paint(g, v, ids = Object.keys(v.parts), spread = 0) {
  if (!spread && ids.length === Object.keys(v.parts).length && v.composite) {
    g.drawImage(v.composite, -200, -850);
    return;
  }
  for (const id of ids) {
    const p = v.parts[id];
    if (!p) continue;
    const [x, y] = p.offset;
    let dx = 0,
      dy = 0;
    if (spread) {
      if (id === 'head') dy = -45;
      if (id.endsWith('Arm') || id.endsWith('Hand')) dx = (id.startsWith('far') ? -1 : 1) * 90;
      if (id.endsWith('Hand')) dy = 30;
      if (['near', 'far', 'nearBoot', 'farBoot'].includes(id)) {
        dy = id.endsWith('Boot') ? 75 : 40;
        dx = id.startsWith('far') ? -25 : 25;
      }
    }
    g.drawImage(v.page, ...p.uv, x + dx, y + dy, p.uv[2], p.uv[3]);
  }
}
function board(w, h, bg = '#eeeae6') {
  const c = createCanvas(w, h),
    g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  return { c, g, save: (name) => writeFileSync(root + name + '.png', c.toBuffer('image/png')) };
}
function place(g, x, y, s, draw) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  draw();
  g.restore();
}
const rawBoard = board(1250, 1040);
for (const [k, list] of library.entries())
  for (const [i, v] of list.entries()) {
    const c = createCanvas(400, 880),
      ctx = c.getContext('2d');
    ctx.translate(200, 850);
    paint(ctx, v);
    const data = ctx.getImageData(0, 0, 400, 880).data;
    let count = 0;
    for (let a = 3; a < data.length; a += 4) if (data[a]) count++;
    assert.equal(count, v.pixels);
    v.composite = c;
    place(rawBoard.g, 125 + i * 250, 495 + 520 * k, 470 / v.bodyHeight, () => paint(rawBoard.g, v));
  }
rawBoard.save('assembled-bases');
const detail = board(1080, 720);
for (let k = 0; k < 2; k++) {
  const v = library[k][0];
  place(detail.g, 150 + k * 540, 653, 0.665, () => paint(detail.g, v, undefined, 1));
  place(detail.g, 412 + k * 540, 653, 0.665, () => paint(detail.g, v));
}
detail.save('split-proof');
const cache = '.verify/atoms/fit-preview/';
const gear = [];
for (let i = 0; i < 5; i++) {
  const desc = JSON.parse(readFileSync(cache + 'gear-' + i + '.json'));
  const pieces = {};
  for (const [name, rect] of Object.entries(desc))
    pieces[name] = { rect, im: await loadImage(cache + 'gear-' + i + '-' + name + '.png') };
  gear.push(pieces);
}
function wear(g, v, k, i, stage = 2) {
  const a = gear[i],
    bottom = v.chin - v.floor;
  const mid = [0, k ? 8 : 0, 0, 0, 0][i];

  const dressX = [0.88, 0.87, 0.78, 0.84, 0.88][i],
    dressY = (-bottom - 5) / 570;
  const put = (slot, x, y, w, h) => {
    const im = a[slot]?.im;
    if (im) g.drawImage(im, x, y, w, h);
  };
  const outfit = (slot) => {
    const p = a[slot];
    if (!p) return;
    const [x, y, r, b] = p.rect;
    const torso = slot === 'body',
      skirt = slot === 'skirt',
      arm = slot.includes('Arm'),
      hand = slot.includes('Hand');
    const sx = dressX * (torso ? 1.02 : 1);
    const lift = skirt ? -12 : arm ? -1 : hand ? 8 : 0;
    const dx = i === 0 && (arm || hand) ? (slot.startsWith('near') ? -10 : 10) : 0;
    put(
      slot,
      mid + dx + (x - 400) * sx,
      bottom + 7 + lift + (y - 434) * dressY,
      (r - x) * sx,
      (b - y) * dressY + (skirt ? 10 : 0),
    );
  };
  const headgear = (slot) => {
    const [x, y, r, b] = a[slot].rect;
    const hx = [0, k ? 48 : 33, k ? 52 : 59, 26, 0][i];
    const origin = [400, 439, 512, 431, 408][i];
    const sx = v.headHeight / (i === 1 ? 270 : 255),
      sy = v.headHeight / 236;
    const yBase = bottom - ([88, 93, 80, 80, 80][i] * v.headHeight) / 211;
    put(slot, hx + (x - origin) * sx, yBase + (y - 350) * sy, (r - x) * sx, (b - y) * sy);
  };
  if (stage) {
    g.save();
    g.beginPath();
    g.rect(-200, -v.bodyHeight, 400, v.bodyHeight - 144);
    g.clip();
    paint(g, v, ['near', 'far', 'nearBoot', 'farBoot']);
    g.restore();
    g.save();
    g.beginPath();
    g.rect(-39, bottom - 75, 78, 127);
    g.clip();
    paint(g, v, ['body']);
    g.restore();
    for (const side of ['far', 'near']) {
      const slot = side + 'Shoe';
      const j = i === 2 ? 0 : (side === 'near') !== (i === 1) ? 1 : 0;
      const width = i === 0 || i === 4 ? 83 : 98;
      const height = i === 0 ? 208 : 172;
      put(slot, v.boots[j] - width / 2, -height, width, height);
    }
    const jacket = i > 0 ? ['farHand', 'farArm'] : [],
      last = i === 0 ? ['farHand', 'farArm'] : [];
    [...jacket, 'skirt', 'body', ...last, 'nearHand', 'nearArm'].forEach(outfit);
    paint(g, v, ['head']);
    if (stage === 2) {
      headgear('hair');
      headgear('hat');
    }
  } else paint(g, v);
}
const looks = board(1500, 1340, '#dce3ec');
for (const [k, list] of library.entries())
  for (const [i, v] of list.entries())
    place(looks.g, 150 + i * 300, 643 + k * 670, 522 / v.bodyHeight, () => wear(looks.g, v, k, i));
looks.save('mira-outfit');
const palette = ['#146e68', '#465798'],
  ink = '#203247';
function label(g, s, x, y, size, col = ink) {
  g.fillStyle = col;
  g.textAlign = 'center';
  g.font = size + 'px "Heiti SC"';
  g.fillText(s, x, y);
}
function line(g, x, y, X, Y, col, dashed = false) {
  g.setLineDash(dashed ? [5, 6] : []);
  g.strokeStyle = col;
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(X, Y);
  g.stroke();
  g.setLineDash([]);
}
function ruler() {
  const b = board(1320, 845, '#f5f3f0'),
    g = b.g;
  const group = [[2.94, 'direct-3h/female-bald-five.png', 228, 29, 295, 810], [3.5], [4]];
  const y0 = 119,
    height = 642,
    foot = y0 + height;
  return loadImage(root + group[0][1]).then((src) => {
    for (const [j, x] of [240, 675, 1110].entries()) {
      const v = j ? library[j - 1][0] : null;
      const h = v ? v.bodyHeight : 781,
        head = v ? v.headHeight : 266,
        s = height / h,
        color = ['#705858', ...palette][j];
      g.fillStyle = j ? '#eeeae6' : '#ede8e5';
      g.fillRect(x - 161, 104, 322, 673);
      if (j) place(g, x, foot, s, () => paint(g, v));
      else g.drawImage(src, 48, 29, 360, 781, x - 180 * s, y0, 360 * s, height);
      label(g, ['3 头身', '3.5 头身', '4 头身'][j], x, 44, 27, color);
      label(g, '实测 ' + (h / head).toFixed(2) + '   /   头高占 ' + ((100 * head) / h).toFixed(1) + '%', x, 79, 18);
      const step = s * head,
        ax = x - 162;
      line(g, ax, y0, ax, foot, color);
      for (let i = 0; i <= Math.floor((h / head) * 10); i++) {
        const y = y0 + (i * step) / 10;
        line(g, ax, y, ax + (i % 10 === 0 ? 20 : i % 5 === 0 ? 13 : 6), y, color);
        if (i % 10 === 0) {
          label(g, String(i / 10), ax - 16, y + 6, 19, color);
          line(g, ax, y, x + 158, y, color, true);
        }
      }
      label(g, '头高 ' + head + ' px   /   身高 ' + h + ' px', x, 812, 18);
    }
    line(g, 58, foot, 1282, foot, '#b75a3a');
    b.save('ruler');
  });
}
await ruler();
const pair = board(1710, 838, '#eeeae6'),
  p = pair.g;
for (let k = 0; k < 2; k++) {
  const v = library[k][0],
    x = 427 + 855 * k;
  const s = 552 / v.bodyHeight;
  label(
    p,
    (k ? '4' : '3.5') + ' 头身    /    实测 ' + (v.bodyHeight / v.headHeight).toFixed(2),
    x,
    47,
    28,
    palette[k],
  );
  for (let stage = 0; stage < 3; stage++) {
    const X = x + 278 * (stage - 1);
    place(p, X, 750, s, () => wear(p, v, k, 0, stage));
    label(p, ['素体重组', '衣装', '衣装与发帽'][stage], X, 801, 19);
  }
  line(p, x - 404, 750, x + 404, 750, palette[k]);
}
line(p, 855, 20, 855, 816, '#cdc4bb');
pair.save('comparison');
const game = board(924, 450, '#20304a');
const mira = await loadImage(cache + 'mira.png');
for (let j = 0; j < 3; j++) {
  const c = createCanvas(104, 128),
    g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  if (!j) g.drawImage(mira, 0, 0);
  else {
    const v = library[j - 1][0];
    const scale = (164 - 105.6) / (v.floor - v.chin);
    place(g, 52, 117, scale, () => wear(g, v, j - 1, 0));
  }
  const x = 154 + j * 308,
    ctx = game.g;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(c, x - 156, 0, 312, 384);
  label(ctx, ['当前米拉', '3.5 头身试装', '4 头身试装'][j], x, 405, 23, '#e7edf5');
}
line(game.g, 38, 352, 886, 352, '#687895');
game.save('game-size');
