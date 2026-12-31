import { drawActor, sampleActorRig } from '../../../../src/animation/index.ts';
import { terrace } from './terrace.mjs';

const palette = [
  ['#276eff', '#62dfff', '#ecffff'],
  ['#234aff', '#6bfce3', '#fffee8'],
  ['#ff4616', '#ffad38', '#fff7b7'],
];
const sat = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
function bloom(c, p, r, color) {
  const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(p.x - r, p.y - r, r * 2, r * 2);
}
function shard(c, p, a, len, r, color) {
  const x = Math.cos(a),
    y = Math.sin(a);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(p.x - x * r, p.y - y * r);
  c.lineTo(p.x - y * r, p.y + x * r);
  c.lineTo(p.x + x * len, p.y + y * len);
  c.lineTo(p.x + y * r, p.y - x * r);
  c.fill();
}
function sweep(c, stage, phase, rig, u) {
  if (phase == null || phase <= -0.4 || phase >= 0.39) return;
  const fade = sat((phase + 0.4) * 4) * sat((0.39 - phase) * 4.2);
  const colors = palette[stage],
    heavy = stage === 2;
  const points = [];
  const end = Math.min(0.23, phase),
    start = Math.max(-0.48, phase - (heavy ? 0.51 : 0.36));
  for (let i = 0; i <= 12; i++) {
    const r = rig(start + ((end - start) * i) / 12);
    if (!r?.tip) return;
    points.push([r.tip, r.nearHand]);
  }
  // A tapered translucent fan with a hot edge. All stations come from the rig.
  c.save();
  c.globalCompositeOperation = 'lighter';
  function ribbon(outer, inner, color, opacity, from = 0, to = 12) {
    c.beginPath();
    for (let pass = 0; pass < 2; pass++) {
      let previous;
      for (let j = from; j <= to; j++) {
        const i = pass ? to + from - j : j;
        const [tip, grip] = points[i];
        const k = (i - from) / (to - from);
        const p = mix(tip, grip, outer + (pass ? inner * Math.sin(k * 2.65) : 0));
        if (previous) {
          const mid = mix(previous, p, 0.5);
          c.quadraticCurveTo(previous.x, previous.y, mid.x, mid.y);
        } else c.lineTo(p.x, p.y);
        previous = p;
      }
      c.lineTo(previous.x, previous.y);
    }
    c.closePath();
    c.fillStyle = color;
    c.globalAlpha = opacity * fade;
    c.fill();
  }
  ribbon(-0.08, 0.72, colors[0], 0.17);
  ribbon(0, heavy ? 0.6 : 0.4, colors[0], 0.38);
  ribbon(0, 0.23, colors[1], 0.55);
  ribbon(0, 0.064, colors[2], 0.98);
  ribbon(0.14, 0.024, colors[2], 0.8, 3, 11);
  ribbon(-0.09, 0.016, colors[1], 0.85, 1, 9);
  ribbon(0.39, 0.018, colors[1], 0.55, 6, 12);
  c.globalAlpha = fade;
  bloom(c, points[11][0], u * 15, colors[1] + 'a0');
  for (let i = 1; i < 11; i += 2) {
    const p = points[i][0],
      q = points[i + 1][0];
    shard(
      c,
      mix(p, points[i][1], -0.13 - 0.09 * (i % 3)),
      Math.atan2(q.y - p.y, q.x - p.x),
      u * (3 + i * 0.42),
      u * 0.55,
      colors[1],
    );
  }
  c.restore();
}
function impact(c, p, age, stage, dir, u) {
  const heavy = stage === 2;
  const v = age / (heavy ? 0.31 : 0.21);
  if (v < 0 || v >= 1) return;
  const [, accent, white] = palette[stage],
    force = heavy ? 1.14 : 0.86;
  const a = { right: 0, left: Math.PI, up: -Math.PI / 2, down: Math.PI / 2 }[dir];
  const aim = a + (dir === 'left' ? -1 : 1) * [0.08, -0.86, 0.74][stage];
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = (1 - v) ** 2;
  bloom(c, p, u * force * 26, accent + 'aa');
  const flash = sat(1 - v * 3.6);
  if (flash > 0) {
    for (let i = 0; i < 8; i++) {
      const angle = aim + (i * Math.PI) / 4;
      shard(c, p, angle, (i % 2 ? 11 : i % 4 ? 23 : 33) * force * flash * u, 2.05 * flash * u, white);
    }
  }
  c.globalAlpha = (1 - v * v) * sat(0.18 + v * 5);
  for (let i = 0; i < (heavy ? 32 : 18); i++) {
    const angle = aim + Math.sin(i * 34.74) * (i % 4 === 0 ? 3 : 1.35);
    const radius = force * (4 + (1 - (1 - v) ** 3) * (14 + 28 * (0.5 + 0.5 * Math.cos(i * 22.72))));
    const q = { x: p.x + u * radius * Math.cos(angle), y: p.y + u * (radius * Math.sin(angle) + v * v * 16) };
    const size = u * (1 - v) * (0.64 + (i % 3) * 0.3);
    if (i % 3 === 0) {
      c.fillStyle = accent;
      c.fillRect(q.x, q.y, size * 1.8, size * 1.8);
    } else shard(c, q, angle, size * (i % 2 ? 8 : 4), size, i % 5 ? accent : white);
  }
  c.restore();
}
export function createStage(c, actors) {
  let sky;
  return function stageFrame({ w, h, pose, clip, t, origin, scale, unit: u, hit }) {
    const { dir, stage } = pose;
    if (!sky || sky.width !== Math.round((144 * w) / h)) sky = terrace(w, h);
    c.drawImage(sky, 0, 0, w, h);
    const age = hit ? t - hit.elapsed : -1;
    const sign = dir === 'left' ? -1 : 1;
    const side = dir === 'right' || dir === 'left';
    const rig = (strike) => sampleActorRig(actors, 0, { ...pose, strike }, origin, scale)?.live;
    const contact = hit ? rig(0)?.tip : null;
    const target = () => {
      if (!contact) return;
      const recoil = age < 0 ? 0 : Math.sin(Math.PI * sat(age / 0.25)) * (stage === 2 ? 10 : 5);
      const point = {
        x: origin.x + (side ? sign * (62 + recoil) : 0) * u,
        y: side ? origin.y : origin.y + (dir === 'up' ? -1 : 1) * (49 + recoil) * u,
      };
      const opposite = { right: 'left', left: 'right', up: 'down', down: 'up' }[dir];
      drawActor(
        c,
        1,
        point.x,
        point.y,
        {
          sheets: actors,
          dir: opposite,
          time: pose.time,
          moving: false,
          stride: 0,
          phase: 0,
          hurt: age < 0 ? 0 : sat(1 - age / 0.23),
          flash: age >= 0 && age < 0.024,
        },
        scale,
      );
    };
    if (dir !== 'down') target();
    if (side) sweep(c, stage, pose.strike, rig, u);
    if (stage === 2 && pose.strike < -0.1 && pose.strike > -0.66) {
      const tip = rig(pose.strike)?.tip;
      if (tip) {
        const strength = Math.sin((Math.PI * (pose.strike + 0.66)) / 0.56);
        bloom(c, tip, u * 22 * strength, '#ff9c42b0');
        for (let i = 0; i < 4; i++) shard(c, tip, (i * Math.PI) / 2, 14 * strength * u, u, '#fffaba');
      }
    }
    // Back-foot dust drifts opposite the cut. It is not a hit cue.
    const drift = (t - clip.contact + 0.035) / 0.29;
    if (side && drift >= 0 && drift < 1) {
      c.save();
      c.globalAlpha = 0.62 * (1 - drift);
      for (let i = 0; i < (stage === 2 ? 15 : 7); i++) {
        const k = ((i * 7) % 13) / 13;
        const x = origin.x - sign * u * (9 + drift * (14 + 31 * k));
        const y = origin.y - u * (2 + Math.sin(Math.PI * drift) * ((i % 5) + 1) * 2);
        c.fillStyle = i % 3 ? '#98bace' : '#fcdd91';
        c.fillRect(x, y, u * (2 + 5 * k), u * 1.1);
      }
      c.restore();
    }
    return () => {
      if (dir === 'down') target();
      if (!side) sweep(c, stage, pose.strike, rig, u);
      if (hit && contact) impact(c, contact, age, stage, dir, u);
    };
  };
}
