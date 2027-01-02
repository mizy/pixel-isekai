import { createCanvas, Path2D } from '@napi-rs/canvas';

// Cuff boundaries in the five independent guild sleeve tiles, before mirroring.
const cuffs = {
  down: (x) => 183 + 0.004 * (x - 42) ** 2,
  se: (x) => 202 + 0.007 * (x - 63) ** 2,
  right: (x) => 209 + 0.005 * (x - 75) ** 2,
  ne: (x) => 212 - 0.32 * (x - 42),
  up: () => 197,
};

function profile(g, x, y, turn) {
  g.translate(x, y);
  g.rotate(turn);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const shape = new Path2D(
    'M-15 -14 L15 -14 C17 4 25 18 17 35 Q12 53 -3 55 Q-14 56 -11 46 L-6 36 Q-17 24 -15 -14Z',
  );
  const leather = g.createLinearGradient(-15, 0, 20, 0);
  for (const [k, color] of [
    [0, '#21192f'],
    [0.46, '#4d3b53'],
    [0.75, '#47334c'],
    [1, '#21182b'],
  ])
    leather.addColorStop(k, color);
  g.fillStyle = leather;
  g.fill(shape);
  g.lineWidth = 5;
  g.strokeStyle = '#100e1d';
  g.stroke(shape);
  g.lineWidth = 3;
  g.stroke(new Path2D('M-8 46 Q2 46 5 35 M-3 53 Q6 51 10 42'));
  g.strokeStyle = '#644e64';
  g.stroke(new Path2D('M7 10 Q13 22 10 28'));
}

export function gloves(tile, dir, flip, item, bones) {
  const { width: w, height: h } = tile;
  const sleeve = tile.getContext('2d'),
    hand = createCanvas(w, h).getContext('2d');
  const pixels = sleeve.getImageData(0, 0, w, h);
  const rear = dir === 'up' || dir === 'ne';
  const edge = cuffs[dir];
  for (let x = 0; x < w; x++) {
    const y = Math.round(edge(flip ? w - 1 - x : x));
    sleeve.clearRect(x, y, 1, h - y);
    if (!rear) hand.putImageData(pixels, 0, 0, x, y, 1, h - y);
  }
  if (flip) {
    hand.translate(w, 0);
    hand.scale(-1, 1);
  }
  if (rear) {
    if (dir === 'up') profile(hand, 42, 194, 0.17);
    else profile(hand, 0.72 * w, 199, -0.09);
  } else {
    const mid = { down: 42, se: 50, right: 56 }[dir];
    hand.globalCompositeOperation = 'destination-over';
    hand.fillStyle = '#21182c';
    hand.fillRect(mid - 16, edge(mid) - 14, 32, 24);
  }
  // Express the glove in wrist space while retaining the sleeve's original rotation.
  const pivot = item.pivot.replace('Shoulder', 'Wrist');
  const [x, y] = bones[item.pivot].xy,
    [u, v] = bones[pivot].xy;
  const c = Math.cos(item.angle),
    s = Math.sin(item.angle);
  const px = item.localPivot[0] + c * (u - x) + s * (v - y);
  const py = item.localPivot[1] - s * (u - x) + c * (v - y);
  const top = Math.floor(py) - 32;
  const out = createCanvas(w, h - top);
  out.getContext('2d').drawImage(hand.canvas, 0, -top);
  return { tile: out, binding: { slot: 'glove', pivot, localPivot: [px, py - top], angle: item.angle } };
}

export function lining() {
  // Work on a coarse grid to match the painted hem and its stepped gold piping.
  const g = createCanvas(54, 90).getContext('2d');
  g.scale(1 / 3, 1 / 3);
  const satin = g.createLinearGradient(74, 0, 145, 0);
  for (const [stop, colour] of [
    [0, '#131426'],
    [0.45, '#292942'],
    [0.86, '#172235'],
    [1, '#0d101e'],
  ])
    satin.addColorStop(stop, colour);
  for (const [fill, d] of [
    ['#0d0c19', 'M4 6 H118 Q143 117 153 236 L132 245 L48 255 L4 190Z'],
    [satin, 'M33 20 H115 Q130 130 147 231 L62 247Z'],
    ['#111423', 'M84 64 Q97 165 119 227 L96 228 Q100 218 84 64'],
    ['#33334a', 'M107 95 Q124 175 130 217 L124 223Z'],
    ['#16172c', 'M112 71 L140 222 L135 220Z'],
    ['#51392d', 'M67 232 L148 216 L148 228 L69 243Z'],
    ['#a26e43', 'M67 234 L145 220 L146 225 L68 240Z'],
  ]) {
    g.fillStyle = fill;
    g.fill(new Path2D(d));
  }
  return g.canvas;
}
