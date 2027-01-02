import { createCanvas } from '@napi-rs/canvas';
import { axis, ground } from '../registry.mjs';
export const padding = 160;
const W = 600,
  H = 1024 + padding;
const round = (v) => +v.toFixed(3);
const index = (x, y) => ((y + padding) * W + x) * 4;
const opaque = (data, x, y) => data[index(x, y) + 3] >= 128;
function bounds(a) {
  let l = W,
    r = 0,
    t = H,
    b = -padding;
  for (let k = 3; k < a.length; k += 4)
    if (a[k] >= 128) {
      const p = k >> 2,
        x = p % W,
        y = Math.floor(p / W) - padding;
      l = Math.min(x, l);
      r = Math.max(x + 1, r);
      t = Math.min(y, t);
      b = Math.max(y + 1, b);
    }
  return { l, t, r, b, w: r - l, h: b - t };
}
export function meter() {
  const g = createCanvas(W, H).getContext('2d'),
    layers = new Map();
  g.translate(0, padding);
  function observe(id, draw) {
    g.clearRect(0, -padding, W, H);
    draw(g);
    const a = g.getImageData(0, 0, W, H).data;
    layers.set(id, a);
  }
  function read(host, dir, look, result) {
    const v = host.views[dir],
      bones = v.bones,
      chin = bones.neck.xy[1],
      H0 = host.spec.head;
    const face = layers.get('head'),
      hair = layers.get('hair');
    const skull = bounds(face),
      wig = bounds(hair);
    const issues = [];
    const all = result.getImageData(0, 0, W, H).data,
      box = bounds(all);
    if (box.t <= -padding || box.l <= 0 || box.r >= W) issues.push('clip');
    if (box.b !== ground) issues.push('ground');
    const expected = v.layers.find((l) => l.name === 'head').bounds[2];
    if (Math.abs(skull.w - expected) > 3 || Math.abs(skull.h - H0) > 2 || Math.abs(skull.b - chin) > 2)
      issues.push('face.size');
    let scalp = 0,
      leak = 0;
    const eyes = [[], []],
      ears = [0, 0],
      uncovered = [0, 0],
      seen = [0, 0];
    for (let y = skull.t; y < skull.b; y++)
      for (let x = skull.l; x < skull.r; x++) {
        if (!opaque(face, x, y)) continue;
        const covered = opaque(hair, x, y);
        const u = (x - axis) / skull.w,
          r = (y - skull.t) / skull.h,
          s = Number(u > 0),
          n = index(x, y);
        if (r < 0.28) {
          scalp++;
          if (!covered) leak++;
        }
        if (dir === 'down' && Math.abs(u) > 0.41 && r > 0.62 && r < 0.84) {
          ears[s]++;
          if (!covered) uncovered[s]++;
        }
        if (
          r > 0.48 &&
          r < 0.83 &&
          face[n + 1] > 72 &&
          face[n + 1] - face[n] > 27 &&
          face[n + 2] - face[n] > 19
        ) {
          eyes[s].push(x);
          if (!covered) seen[s]++;
        }
      }
    const eyeVisibility = eyes.map((e, s) => (e.length ? round(seen[s] / e.length) : null));
    const earVisibility = ears.map((n, s) => (n ? round(uncovered[s] / n) : null));
    const centers = eyes.map((e) => e.reduce((a, b) => a + b, 0) / e.length);
    const eyeGap = dir === 'down' ? round(centers[1] - centers[0]) : null;
    if (leak / Math.max(1, scalp) > 0.02) issues.push('hair.scalp');
    if (
      ['down', 'se', 'right'].includes(dir) &&
      (eyes[0].length + eyes[1].length < 20 || eyeVisibility.some((v) => v !== null && v < 0.9))
    )
      issues.push('hair.eye');
    if (dir === 'down' && earVisibility.some((v) => v === null || v < 0.18)) issues.push('hair.ear');
    const cheekY = chin - Math.round((45 * H0) / 240);
    const skin = (x) => {
      const k = index(x, cheekY);
      return all[k] > 165 && all[k + 1] > 90 && all[k + 2] > 65 && all[k + 3] >= 128;
    };
    let l = axis,
      r = axis;
    while (l > 0 && skin(l - 1)) l--;
    while (r < W - 1 && skin(r + 1)) r++;
    const head = {
      width: wig.w,
      height: chin - wig.t,
      faceWidth: skull.w,
      eyeGap,
      eyeVisibility,
      earVisibility,
      cheeks: dir === 'down' ? r - l + 1 : null,
      scalpLeak: round(leak / Math.max(1, scalp)),
    };
    if (dir === 'down') {
      // Equal weighting of the guild and modern portraits, normalized to chin-to-sole 600.
      const ratio = host.spec.reference === 'M0' ? 1 : expected / 281;
      const mean = (guild, modern) => (guild + modern) / 2;
      if (
        Math.abs(head.width - mean(436, 367) * ratio) > 7 ||
        Math.abs(head.height - (mean(383, 325) * H0) / 240) > 9
      )
        issues.push('hair.volume');
      if (
        !Number.isFinite(eyeGap) ||
        Math.abs(eyeGap - mean(111, 94) * ratio) > 5 ||
        Math.abs(head.cheeks - mean(170, 151) * ratio) > 10
      )
        issues.push('face.landmarks');
    }
    const coat = layers.get(look + '-coat'),
      neck = layers.get('neck');
    const neckTop = chin - Math.round(0.13 * H0);
    let visible = 0,
      broken = false,
      last = -1;
    for (let y = neckTop; y < bones.chest.xy[1]; y++) {
      if (opaque(neck, axis, y) && ![coat, face, hair].some((a) => opaque(a, axis, y))) {
        if (last >= 0 && last !== y - 1) broken = true;
        last = y;
        visible++;
      }
    }
    const shoulder = bones.chest.xy[1] - chin;
    if (visible < shoulder * 0.12 || visible > shoulder * 0.8 || broken) issues.push('neck');
    const pants = layers.get(look + '-pants'),
      waist = bones.waist.xy[1];
    const waistGap = bounds(pants).t - waist;
    if (waistGap > 0 || waistGap < -(ground - waist) * 0.08 || !opaque(coat, axis, Math.round(waist)))
      issues.push('waist');
    // Sample the open side seam between the two coat edges, below the glove.
    if (dir === 'right' && look === 'guild') {
      const ankle = bones.nearAnkle.xy[1];
      const lining = layers.get('guild-lining');
      let gaps = 0,
        samples = 0;
      for (let y = Math.round(waist + (ankle - waist) * 0.4); y < waist + (ankle - waist) * 0.6; y++) {
        let x = axis,
          end = W - 1;
        while (x < W && !opaque(coat, x, y)) x++;
        while (end > x && !opaque(coat, end, y)) end--;
        for (; x < end; x++)
          if (!opaque(coat, x, y)) {
            samples++;
            if (!opaque(all, x, y)) gaps++;
          }
      }
      if (!lining || !samples || gaps / samples > 0.02) issues.push('coat.lining');
    }
    const contact = {};
    for (const side of ['near', 'far']) {
      const sleeve = layers.get(look + '-' + side + 'Sleeve'),
        shoe = layers.get(look + '-' + side + 'Shoe');
      const overlap = (joint, a, b, radius) => {
        const [x, y] = bones[side + joint].xy.map(Math.round);
        let n = 0;
        for (let u = x - radius; u < x + radius; u++)
          for (let v = y - radius; v < y + radius; v++) if (opaque(a, u, v) && opaque(b, u, v)) n++;
        return n;
      };
      const seam = overlap('Shoulder', sleeve, coat, Math.ceil(host.spec.widths.arm * 0.9));
      const boot = overlap('Ankle', pants, shoe, Math.ceil(host.spec.widths.leg * 1.25));
      const hand = layers.get(look === 'modern' ? side + 'Hand' : 'guild-' + side + 'Glove');
      const cuff = hand ? overlap('Wrist', sleeve, hand, Math.ceil(host.spec.widths.arm * 0.6)) : 0;
      const sole = bounds(shoe).b;
      contact[side] = { seam, boot, cuff, sole };
      if (seam < 100) issues.push(side + '.shoulder');
      if (boot < 40 || sole !== ground) issues.push(side + '.shoe');
      if (cuff < 10) issues.push(side + '.wrist');
    }
    layers.clear();
    return {
      host: host.spec.reference,
      dir,
      look,
      head,
      visible,
      waistGap: round(waistGap),
      contact,
      issues,
    };
  }
  return { observe, read };
}
