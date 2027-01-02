import { roundKnees } from './seams.mjs';
import { contour } from './male-contours.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
export async function buildMale(moduleUrl, sturdy, dst) {
  const anatomy = sturdy ? await import('./sturdy-male/anatomy.mjs') : null;
  const path = (p) => new URL(p, moduleUrl),
    read = (p) => JSON.parse(readFileSync(path(p)));
  const root = '../../../../../../public/assets/actors/bodies/',
    out = sturdy ? '../candidate/S1/' : '../candidate/M1/';
  mkdirSync(path(out), { recursive: true });
  const basePath = sturdy ? '../candidate/S0/' : '../candidate/M0/';
  const { views } = read(basePath + 'rig.json'),
    motion = read(root + 'male-base.json');
  const old = await loadImage(path(root + 'male-base.webp').pathname);
  const atlas = createCanvas(old.width, old.height),
    runtime = atlas.getContext('2d');
  const preview = createCanvas(1250, 390),
    s = preview.getContext('2d');
  s.fillStyle = '#23344a';
  s.fillRect(0, 0, 1250, 390);
  const skin = sturdy ? '#f3ad70' : '#fdd8b4';
  const segments = {
    neck: ['torso', 0, 0.3],
    body: ['torso', 0.11, 0.78],
    pelvis: ['torso', 0.7, sturdy ? 0.935 : 1],
    Thigh: ['leg', 0, 0.47],
    Shin: ['leg', 0.35, 0.9],
    Foot: ['leg', 0.84, 1],
    Arm: ['arm', 0, 0.49],
    Forearm: ['arm', 0.37, 0.83],
    Hand: ['arm', 0.75, 1],
  };
  function spans(ctx, w, h) {
    const px = ctx.getImageData(0, 0, w, h).data;
    return Array.from({ length: h }, (_, y) => {
      let l = 0,
        r = w - 1;
      while (l < r && px[(y * w + l) * 4 + 3] < 75) l++;
      while (r > l && px[(y * w + r) * 4 + 3] < 75) r--;
      return [l, r + 1];
    });
  }
  // Project each strip onto the existing joint track. Retain the joint caps behind overlaps.
  function project(template, uv, source, range, flip, live = null) {
    const [u, v, w, h] = uv,
      a = createCanvas(w, h),
      c = a.getContext('2d');
    c.drawImage(template, u, v, w, h, 0, 0, w, h);
    const mask = c.getImageData(0, 0, w, h);
    const bounds = spans(c, w, h),
      [kind, start, end] = range,
      im = source[kind],
      rows = source[kind + 'Rows'];
    const first = live ? 0 : bounds.findIndex(([l, r]) => r - l > 2),
      last = live ? h - 1 : bounds.findLastIndex(([l, r]) => r - l > 2);
    c.clearRect(0, 0, w, h);
    for (let y = first; y <= last; y++) {
      let [l, r] = bounds[y];

      const t = (y - first) / Math.max(1, last - first),
        p = start + (end - start) * t,
        sy = Math.min(im.height - 1, Math.floor(im.height * p));
      if (live) [l, r] = contour(live.id, live.dir, live.pivot, t, sturdy);
      if (r - l <= 1) continue;
      if (!live && source.side && kind === 'torso' && start === 0.11) {
        const half = w * (0.42 - 0.12 * Math.min(1, t * 1.4) + 0.015 * t);
        l = Math.max(l, w / 2 - half);
        r = Math.min(r, w / 2 + half);
      }
      if (!live && kind === 'torso' && start === 0.7) {
        const edge = source.side ? 0.35 : 0.485;
        const k = Math.min(1, t * 1.6);
        const half = w * (edge - 0.055 * (1 - k) - 0.06 * Math.max(0, (t - 0.68) / 0.32) ** 2);
        l = w / 2 - half;
        r = w / 2 + half;
      }
      let [left, right] = rows[sy];
      if (p < 0.73) {
        left++;
        right--;
      }
      const size = r - l;
      const x = l;
      if (sturdy && right - left > 7) {
        left += 2;
        right -= 2;
      }
      c.fillStyle = skin;
      c.fillRect(x, y, size, 1);
      if (right - left < 3) continue;
      c.save();
      c.translate(x + (flip ? size : 0), y);
      if (flip) c.scale(-1, 1);
      c.drawImage(im, left, sy, right - left, 1, 0, 0, size, 1);
      c.restore();
    }
    const pixels = c.getImageData(0, 0, w, h),
      px = pixels.data;
    for (let j = 0; j < px.length; j += 4) {
      if (!px[j + 3]) continue;
      if (!live && !(kind === 'torso' && start === 0.7)) px[j + 3] = mask.data[j + 3];
      if (sturdy && live && live.id === 'body') {
        const weight = Math.max(0, 1 - Math.floor(j / 4 / w) / (h * 0.29));
        for (const [i, value] of [255, 198, 154].entries()) px[j + i] += (value - px[j + i]) * weight;
      }
      if (px[j] < (sturdy ? 152 : 188) || px[j + 1] > px[j] * 0.92) {
        px[j] = sturdy ? 202 : 229;
        px[j + 1] = sturdy ? 123 : 164;
        px[j + 2] = sturdy ? 68 : 119;
      }
      if (live && kind === 'torso' && start >= 0.7) {
        const t = Math.floor(j / 4 / w) / h,
          dx = Math.abs(((j / 4) % w) / w - 0.5) * 2;
        px[j + 3] *= Math.min(1, Math.max(0, (1 - t - 0.22 * dx) * 3.3));
      }
    }
    c.putImageData(pixels, 0, 0);
    return a;
  }
  for (const [i, dir] of ['down', 'se', 'right', 'ne', 'up'].entries()) {
    const base = await loadImage(path(basePath + dir + '.png').pathname),
      view = views[dir];
    const page = createCanvas(sturdy ? 2048 : base.width, sturdy ? 536 : base.height),
      ctx = page.getContext('2d'),
      source = { side: i === 2 };
    for (const kind of sturdy ? ['arm'] : ['torso', 'arm', 'leg']) {
      const im = await loadImage(path(dir + '/' + kind + '.png').pathname),
        a = createCanvas(im.width, im.height),
        c = a.getContext('2d');
      c.drawImage(im, 0, 0);
      const rows = spans(c, im.width, im.height);
      // Restrict the sample to the central torso, omitting both hanging arms.
      for (let y = 0; y < im.height; y++) {
        let [l, r] = rows[y];
        if (kind === 'torso') {
          const t = y / im.height,
            k = [0.5, 0.53, 0.5, 0.5, 0.5][i];
          const radius = sturdy ? 0.5 : t < 0.1 ? 0.14 : t < 0.25 ? 0.41 : t < 0.6 ? 0.34 : 0.34 + (t - 0.6) * 0.5;
          l = Math.max(l, Math.round((k - radius) * im.width));
          r = Math.min(r, Math.round((k + radius) * im.width));
        }
        if (kind === 'leg' && (i === 1 || i === 3)) {
          const row = c.getImageData(0, y, im.width, 1).data;
          let start = 0,
            max = 0;
          for (let x = 0; x <= im.width; x++)
            if (x === im.width || row[x * 4 + 3] < 80) {
              if (x - start > max) {
                l = start;
                r = x;
                max = r - l;
              }
              start = x + 1;
            }
        }
        rows[y] = [l, r];
      }
      if (kind === 'torso' && i === 2) {
        // The side arm hides the torso. Reuse the M0 contour and bridge the occlusion.
        const g = c.createLinearGradient(0, 0, im.width, 0);
        g.addColorStop(0, sturdy ? '#ca7644' : '#e6aa84');
        g.addColorStop(0.35, sturdy ? '#e69956' : '#fdd6b2');
        g.addColorStop(0.8, sturdy ? '#ffb875' : '#ffdcbb');
        g.addColorStop(1, sturdy ? '#ce7839' : '#f4bf93');
        c.fillStyle = g;
        c.fillRect(0, 0, im.width, im.height);
        for (let y = 0; y < im.height; y++) rows[y] = [0, im.width];
      }
      source[kind] = a;
      source[kind + 'Rows'] = rows;
    }
    view.layers = view.layers.filter((l) => !l.overlay && l.name !== 'head' && !l.name.endsWith('Shorts'));
    function mirrored(id, kind) {
      if (kind === 'torso') return false;
      if (kind === 'leg') return (i === 0 || i === 4) && id.startsWith(i === 0 ? 'near' : 'far');
      return id.startsWith(i === 0 || i === 3 ? 'near' : 'far');
    }
    let u = 2,
      v = 2;
    for (const l of view.layers) {
      const range = segments[l.name.replace(/^(near|far)/, '')];
      const original = l.uv;
      if (sturdy) {
        anatomy.layout(l, view);
        if (u + l.uv[2] > page.width) {
          u = 2;
          v += 260;
        }
        l.uv = [u, v, l.uv[2], l.uv[3]];
        u += l.uv[2] + 4;
      }
      const piece =
        anatomy?.paint(dir, l, false) ?? project(base, original, source, range, mirrored(l.name, range[0]));
      const tile = piece.getContext('2d');
      if (!sturdy && l.name === 'neck') tile.clearRect(0, 0, piece.width, 48);
      if (!sturdy && l.name === 'pelvis') {
        const fade = tile.createLinearGradient(0, piece.height - 14, 0, piece.height);
        fade.addColorStop(0, '#fff');
        fade.addColorStop(1, '#fff0');
        tile.globalCompositeOperation = 'destination-in';
        tile.fillStyle = fade;
        tile.fillRect(0, 0, piece.width, piece.height);
      }
      ctx.drawImage(piece, l.uv[0], l.uv[1]);
      s.drawImage(
        piece,
        125 + i * 250 + (l.origin[0] - 303) * 0.49,
        32 + (l.origin[1] - 324) * 0.49,
        piece.width * 0.49,
        piece.height * 0.49,
      );
      if (dst) {
        const folder = dst + '/layers/' + dir;
        mkdirSync(folder, { recursive: true });
        writeFileSync(folder + '/' + l.name + '.png', piece.toBuffer('image/png'));
      }
    }
    writeFileSync(path(out + dir + '.png'), page.toBuffer('image/png'));
    for (const { id, uv, pivot } of motion.views[dir].layers) {
      if (id === 'head') continue;
      const split = i > 0 && i < 4;
      const range =
        id === 'body'
          ? ['torso', 0, 0.83]
          : id === 'skirt'
            ? ['torso', 0.75, 0.945]
            : id.endsWith('Arm')
              ? segments.Arm
              : id.endsWith('Hand')
                ? ['arm', 0.39, 1]
                : id.endsWith('Boot')
                  ? ['leg', 0.41, 1]
                  : ['leg', 0, split ? 0.53 : 1];
      const part =
        anatomy?.paint(dir, { id, uv, pivot }, true) ??
        project(old, uv, source, range, mirrored(id, range[0]), { id, dir, pivot });
      // Bridge the narrowed sleeve contours at the animated shoulder pivots.
      const joint = part.getContext('2d');
      joint.save();
      joint.globalCompositeOperation = 'destination-over';
      joint.fillStyle = sturdy ? skin : '#ffdab8';
      joint.translate(...pivot);
      if (id === 'body' && dir !== 'right') {
        const { body, nearArm, farArm } = motion.views[dir].bones;
        for (const arm of [nearArm, farArm]) {
          const dx = arm[1] - body[1],
            dy = arm[2] - body[2];
          const inset = dir === 'ne' && arm === farArm ? 21 : 0;
          joint.save();
          joint.scale(Math.sign(dx), 1);
          joint.translate(Math.abs(dx) - inset, dy);
          joint.beginPath();
          joint.moveTo(-75, -46);
          joint.bezierCurveTo(-37, -38, 7, -40, 9, 0);
          joint.bezierCurveTo(11, 28, -23, 26, -35, 70);
          joint.lineTo(-75, 70);
          joint.fill();
          joint.restore();
        }
      } else if (id.endsWith('Arm')) {
        joint.beginPath();
        joint.arc(0, 0, 23, 0, Math.PI * 2);
        joint.fill();
      }
      joint.restore();
      runtime.drawImage(part, uv[0], uv[1]);
    }
    if (sturdy && i > 0 && i < 4) roundKnees(runtime, motion.views[dir], 14);
  }
  writeFileSync(path(out + 'rig.json'), JSON.stringify({ views }) + '\n');
  writeFileSync(
    path(root + (sturdy ? 'sturdy-male.webp' : 'standard-male.webp')),
    atlas.toBuffer('image/webp', 98),
  );
  if (dst) {
    writeFileSync(dst + '/preview.png', preview.toBuffer('image/png'));
    writeFileSync(dst + '/rig.json', JSON.stringify({ views }) + '\n');
  }
}
