import { styleFit } from './adapt.mjs';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { axis, ground, skeleton } from './registry.mjs';

function paint(g, path, color, stroke = '#282136', width = 2.6) {
  const line = new Path2D(path);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (color) {
    g.fillStyle = color;
    g.fill(line);
  }
  if (stroke) {
    g.lineWidth = width;
    g.strokeStyle = stroke;
    g.stroke(line);
  }
}
function shade(g, w, colors) {
  const grad = g.createLinearGradient(-w / 2, 0, w / 2, 0);
  colors.forEach((col, i) => grad.addColorStop([0, 0.19, 0.57, 0.89, 1][i], col));
  return grad;
}
function cloth(g, w) {
  return shade(g, w, ['#202038', '#343959', '#42486d', '#303253', '#23273e']);
}
const edge = '#653c36';
function flesh(g, w, skin) {
  return shade(g, w, ['#cc795a', skin, skin, '#edaa81', '#d98266']);
}
function limb(g, a, b) {
  const x = b[0] - a[0],
    y = b[1] - a[1];
  g.translate(...a);
  g.rotate(-Math.atan2(x, y));
  return Math.hypot(x, y);
}
export function draw(p, dir, face) {
  const sk = skeleton(p, dir),
    { bones, c, s, top } = sk;
  const w = p.widths,
    L = p.levels,
    skin = p.skin,
    side = Math.abs(c);
  const mix = (a, b) => Math.hypot(a * c, b * s);
  const athletic = p.contour === 'athletic';
  const output = [];
  function layer(name, pivot, tip, fn) {
    const tile = createCanvas(600, 1024),
      g = tile.getContext('2d');
    fn(g, bones[pivot].xy, bones[tip].xy);
    output.push({ name, pivot, tip, tile });
  }
  function arms(id) {
    const shoulder = id + 'Shoulder',
      elbow = id + 'Elbow',
      wrist = id + 'Wrist';
    const sign = id === 'far' ? 1 : -1;
    const r = w.arm / 2;
    layer(id + 'Arm', shoulder, elbow, (g, a, b) => {
      const h = limb(g, a, b);
      if (athletic) {
        g.scale(r / 24, h / 91);
        paint(
          g,
          'M-17 92 C-18 71 -23 59 -22 37 C-28 15 -24 -16 -7 -19 C9 -25 26 -11 25 14 C22 34 24 43 20 58 L17 92 Q1 109 -17 92Z',
          flesh(g, 51, skin),
          edge,
          2,
        );
        paint(g, 'M-19 12 Q-10 -16 6 -12 Q-8 -4 -9 20Z', '#fff4de66', null);
        paint(
          g,
          c < 0 ? 'M-17 40 Q-8 62 -15 85 L-18 63Z' : 'M18 32 Q12 61 2 70 Q18 62 18 32Z',
          '#bc654633',
          null,
        );
        return;
      }
      if (p.id === 'tall') {
        // Extend the inner seam under the clavicle, taper the outer deltoid into the arm.
        const outward = Math.sign(a[0] - axis) || sign;
        g.scale(outward * r / 21, h / 110);
        paint(g, 'M-26 -13 L5 -10 Q19 -8 20 9 C21 39 16 71 15 110 Q0 127 -15 110 L-19 33Z',
          flesh(g, 42, skin), edge);
        return;
      }
      paint(
        g,
        `M${-r} 0 Q0 ${-1.5 * r} ${r} 0 L${r * 0.74} ${h} Q0 ${h + r} ${-r * 0.74} ${h} Z`,
        flesh(g, 2 * r, skin),
        edge,
      );
    });
    layer(id + 'Sleeve', shoulder, elbow, (g, a, b) => {
      const h = limb(g, a, b);
      const t = h * 0.62,
        bw = r * 1.14;
      paint(
        g,
        `M${-bw} ${t} L${-bw} 0 C${-bw} ${-r * 1.6} ${bw} ${-r * 1.6} ${bw} 0 L${bw} ${t} Q0 ${t + r * 0.27} ${-bw} ${t}Z`,
        cloth(g, 2 * bw),
      );
      paint(g, `M${-bw} ${t - 7} Q0 ${t + r * 0.27 - 7} ${bw} ${t - 7}`, null, p.accent, 3);
    });
    layer(id + 'Forearm', elbow, wrist, (g, a, b) => {
      const h = limb(g, a, b);
      g.scale(r / 24, h / 100);
      if (athletic) {
        paint(
          g,
          'M-16 -6 C-25 17 -20 40 -15 69 L-12 103 Q0 111 12 103 C13 69 26 38 17 -6',
          flesh(g, 43, skin),
          edge,
          2,
        );
        paint(g, 'M-16 -7 Q0 -13 16 -7 L15 9 Q0 16 -16 9Z', skin, null);
        paint(g, c < 0 ? 'M-9 5 Q0 16 8 5' : 'M-9 1 Q-3 5 3 3', null, '#d58b69', 1.6);
        return;
      }
      paint(
        g,
        'M-17 -5 Q0 -14 17 -5 C24 33 13 59 12 99 Q0 109 -12 99 C-14 65 -26 25 -17 -5Z',
        flesh(g, 40, skin),
        edge,
      );
      paint(g, 'M-16 -3 Q-5 3 16 -5 L9 13 Q-4 10 -16 -3', skin, null);
    });
    layer(id + 'Hand', wrist, id + 'Grip', (g, a, b) => {
      limb(g, a, b);
      g.scale((sign * (c < 0 ? -1 : 1) * r) / 24, r / 24);
      if (p.handPose === 'relaxed') {
        if (dir === 'up' || dir === 'ne') {
          // Rear view exposes the little-finger edge, with the thumb facing the thigh.
          g.rotate(-0.12);
          paint(
            g,
            'M-12 -4 C-15 10 -10 23 -6 32 L-11 44 Q-14 54 -4 53 Q10 52 15 35 C20 22 13 8 12 -4',
            flesh(g, 32, skin),
            '#341a27',
            3,
          );
          paint(g, 'M-8 45 Q0 43 3 34 M-3 50 Q5 48 9 39', null, '#ca735d', 2);
          return;
        }
        g.rotate(-0.18);
        paint(
          g,
          'M-12 -4 Q-26 10 -23 28 Q-20 36 -14 32 L-10 20 Q-6 17 -6 24 Q-5 36 -13 41 Q-19 46 -12 51 Q1 56 15 41 Q27 25 12 -4',
          flesh(g, 45, skin),
          '#341a27',
          3,
        );
        paint(g, 'M-10 48 Q-1 47 3 39 M15 22 Q19 32 10 39', null, '#db8667', 2.5);
        return;
      }
      paint(
        g,
        'M-12 -4 Q-20 7 -19 24 Q-19 33 -13 31 L-10 21 Q-10 48 -2 51 Q7 53 12 42 Q21 18 12 -4',
        flesh(g, 35, skin),
        edge,
      );
      paint(g, 'M-3 49 L-5 34 M4 47 L3 33 M11 40 L10 29', null, '#af6652', 1.6);
    });
  }
  function legs(id) {
    const hip = id + 'Hip',
      knee = id + 'Knee',
      ankle = id + 'Ankle',
      r = w.leg / 2;
    layer(id + 'Thigh', hip, knee, (g, a, b) => {
      const h = limb(g, a, b);
      g.scale(r / 32, h / 130);
      if (athletic) {
        paint(
          g,
          'M-38 -12 C-42 47 -29 81 -24 131 Q0 155 24 131 C28 99 42 39 35 -12Z',
          flesh(g, 74, skin),
          edge,
          2,
        );
        paint(g, 'M-24 69 Q-16 102 -21 127 Q-30 93 -24 69', '#b55b4238', null);
        return;
      }
      paint(g, 'M-36 -12 Q-42 26 -26 130 Q-17 154 24 135 C27 94 41 51 36 -12 Z', flesh(g, 72, skin), edge);
    });
    layer(id + 'Shin', knee, ankle, (g, a, b) => {
      const h = limb(g, a, b);
      g.scale(r / 32, h / 160);
      if (athletic) {
        paint(
          g,
          'M-23 -7 C-23 23 -38 37 -31 75 C-27 108 -18 128 -18 163 Q0 174 18 163 C17 113 39 75 29 35 Q24 11 23 -7',
          flesh(g, 65, skin),
          edge,
          2,
        );
        paint(g, 'M-23 -8 Q0 -16 23 -8 L21 11 Q0 24 -21 11Z', skin, null);
        paint(
          g,
          c < 0 ? 'M-17 4 Q-5 -4 16 3' : 'M-15 1 Q-7 24 11 9 L2 18Z',
          '#c7775240',
          c < 0 ? '#c97e6266' : null,
          2,
        );
        paint(g, 'M-26 51 Q-22 91 -11 110 L-14 42Z', '#fff6cd4d', null);
        return;
      }
      paint(
        g,
        'M-25 -4 C-24 20 -39 34 -30 82 Q-20 124 -19 164 Q0 175 19 164 C19 114 39 60 29 29 Q25 11 25 -4',
        flesh(g, 62, skin),
        edge,
      );
      paint(g, 'M-24 -8 Q-8 6 24 -8 Q19 19 2 24 Q-16 16 -24 -8', c < 0 ? '#db886456' : '#cc755338', null);
    });
    layer(id + 'Foot', ankle, id + 'Sole', (g, a) => {
      g.translate(...a);
      g.scale((id === 'near' ? -1 : 1) * (c < 0 ? -1 : 1), 1);
      const d = (id === 'near' ? -1 : 1) * (c < 0 ? -1 : 1) * s;
      const h = ground - a[1];
      g.scale(r / 32, h / 48);
      if (s > 0.1) {
        g.scale((id === 'near' ? -1 : 1) * (c < 0 ? -1 : 1), 1);
        const length = 29 + 51 * s;
        paint(
          g,
          `M-19 -4 C-19 8 -29 23 -21 41 Q-18 47 -8 47 L${length - 10} 47 Q${length + 3} 46 ${length} 36 C${length - 6} 24 24 19 19 -4`,
          flesh(g, 118, skin),
          edge,
          2,
        );
        paint(
          g,
          `M-22 40 Q10 44 ${length - 1} 41 Q${length - 1} 46 ${length - 10} 46 L-8 46 Q-19 46 -22 40`,
          '#c87b6055',
          null,
        );
        return;
      }
      const shift = d * 59;
      paint(
        g,
        `M-19 -4 Q-20 12 ${shift - 28} 33 Q${shift - 30} 47 ${shift - 17} 47 L${Math.max(14, shift + 17)} 47 Q${Math.max(23, shift + 31)} 43 ${Math.max(22, shift + 26)} 30 Q21 10 19 -4`,
        flesh(g, 57, skin),
        edge,
        2,
      );
      if (side > 0.5 && c > 0)
        for (const x of [-13, -2, 9, 18]) paint(g, `M${x + shift} 46 q-2 -5 1 -10`, null, '#b7684a', 1.5);
    });
  }
  function shorts(id) {
    layer(id + 'Shorts', id + 'Hip', id + 'Knee', (g, a, b) => {
      const h = limb(g, a, b),
        r = mix(w.hips / 4, w.depth * 0.47);
      g.scale(r / 50, h / 130);
      paint(g, 'M-40 -32 Q-53 -8 -52 70 Q-12 81 51 70 Q57 5 46 -30 Z', cloth(g, 108));
      paint(g, 'M-51 63 Q0 74 50 63', null, '#555c83', 3);
    });
  }
  const [rear, front] = ['far', 'near'];
  if (side < 0.99) arms(rear);
  for (const id of [rear, front]) {
    legs(id);
    shorts(id);
  }
  layer('pelvis', 'root', 'waist', (g, a, b) => {
    const width = mix(w.hips, w.depth),
      belt = mix(w.waist * 1.1, w.depth * 0.92);
    const h = a[1] - b[1];
    g.translate(...b);
    paint(
      g,
      `M${-belt / 2} -7 L${belt / 2} -7 Q${width / 2} ${h * 0.56} ${width / 2} ${h} Q0 ${h * 1.48} ${-width / 2} ${h}Z`,
      cloth(g, width),
    );
    paint(g, `M${-belt / 2} -7 H${belt / 2} V11 Q0 21 ${-belt / 2} 11Z`, p.accent);
  });
  layer('neck', 'chest', 'neck', (g, a, b) => {
    g.translate(...b);
    const width = w.neck / 2,
      h = L.shoulder;
    paint(
      g,
      `M${-width} -55 H${width} V${h * 0.32} L${width * 1.7} ${h} Q0 ${h * 1.52} ${-width * 1.7} ${h} L${-width} ${h * 0.32}Z`,
      flesh(g, width * 2, skin),
      edge,
    );
    paint(g, `M${-width} -48 H${width} V8 Q0 24 ${-width} 15Z`, '#b5554540', null);
  });
  layer('body', 'waist', 'chest', (g, a, b) => {
    const t = mix(w.chest, w.depth) * 0.94,
      shoulder = Math.max(t * 0.46, (side * w.shoulders) / 2),
      wa = mix(w.waist, w.depth * 0.87),
      h = a[1] - b[1],
      n = w.neck * 0.6;
    g.translate(...b);
    if (p.id === 'tall') {
      const cap = shoulder + 3;
      paint(g, `M${-n} -23 Q0 -3 ${n} -23 Q${cap + 3} -12 ${cap - 5} 20
        Q${wa * .46} 72 ${wa * .52} ${h + 4} H${-wa * .52}
        Q${-wa * .46} 72 ${5 - cap} 20 Q${-cap - 3} -12 ${-n} -23 Z`, cloth(g, t));
      return;
    }
    if (athletic) {
      g.scale(t / 156, h / 129);
      const cap = (shoulder * 156) / t;
      paint(
        g,
        `M-32 -22 Q0 13 32 -22 Q${cap - 9} -17 ${cap} -4 C${cap - 21} 27 87 46 72 72 Q61 103 69 129 Q0 141 -69 129 Q-61 103 -72 72 C-87 46 ${21 - cap} 27 ${-cap} -4 Q${9 - cap} -17 -32 -22Z`,
        cloth(g, 166),
      );
      paint(g, 'M-71 36 Q-48 66 0 60 Q48 66 71 36 Q45 81 0 68 Q-45 81 -71 36Z', '#15152942', null);
      paint(g, 'M-32 -19 Q0 16 32 -19', null, '#627299', 3);
      paint(g, 'M-56 103 Q-25 119 14 110 L-24 121Z', '#15152950', null);
      return;
    }
    paint(
      g,
      `M${-n} ${-h * 0.16} Q0 ${h * 0.15} ${n} ${-h * 0.16} L${shoulder} ${-h * 0.06} C${t * 0.65} ${h * 0.32} ${wa * 0.43} ${h * 0.65} ${wa * 0.53} ${h} Q0 ${h + 10} ${-wa * 0.53} ${h} C${-wa * 0.43} ${h * 0.65} ${-t * 0.65} ${h * 0.28} ${-shoulder} ${-h * 0.06} Z`,
      cloth(g, t),
    );
  });
  layer('shirt', 'waist', 'chest', (g, a, b) => {
    const t = mix(w.chest, w.depth),
      wa = mix(w.waist, w.depth * 0.87),
      h = a[1] - b[1],
      n = w.neck * 0.62,
      off = s * w.depth * 0.13;
    g.translate(...b);
    paint(
      g,
      `M${-n + off} ${-h * 0.17} Q${off} ${c > 0 ? h * 0.16 : 0} ${n + off} ${-h * 0.17} L${t * 0.48} ${-h * 0.07} C${t * 0.68} ${h * 0.34} ${wa * 0.43} ${h * 0.65} ${wa * 0.55} ${h} Q0 ${h + 11} ${-wa * 0.55} ${h} C${-wa * 0.43} ${h * 0.65} ${-t * 0.65} ${h * 0.28} ${-t * 0.48} ${-h * 0.07} Z`,
      cloth(g, t),
    );
    paint(
      g,
      `M${-n + off} ${-h * 0.15} Q${off} ${c > 0 ? h * 0.2 : h * 0.04} ${n + off} ${-h * 0.15}`,
      null,
      p.accent,
      4,
    );
    paint(
      g,
      `M${-wa * 0.44} ${h * 0.79} q${wa * 0.21} -8 ${wa * 0.6} 7 Q0 ${h * 0.69} ${-wa * 0.44} ${h * 0.79}`,
      '#18183277',
      null,
    );
  });
  if (side >= 0.99) arms(rear);
  arms(front);
  layer('head', 'neck', 'crown', (g) => {
    const fit = styleFit(p.face, 'face', dir);
    const width = mix(w.faceWidth, p.head * 1.01) * fit.scaleX;
    g.translate(fit.offsetX, fit.offsetY);

    const left = Math.round(axis - width / 2);
    const jaw = p.jaw?.[dir];
    if (!jaw) {
      g.drawImage(face, left, top + p.head * (1 - fit.scaleY), Math.round(width), p.head * fit.scaleY);
      return;
    }
    // Exclude a baked neck tab in the library head. The chin is the measurement endpoint.
    const [chinY, cx, ear] = jaw;
    const h = p.head / chinY;
    g.translate(left, top);
    g.scale(width, h);
    const curve = `M0 ${ear - 0.15} C0 ${ear + 0.06} ${cx * 0.72} ${chinY} ${cx} ${chinY} Q1 ${chinY} 1 ${ear - 0.1}`;
    const path = new Path2D(curve + ' L1 0 H0 Z');
    g.clip(path);
    g.drawImage(face, 0, 0, 1, 1);
    g.globalCompositeOperation = 'source-atop';
    paint(g, curve, null, '#472329', 0.014);
  });
  return { sk, output };
}
