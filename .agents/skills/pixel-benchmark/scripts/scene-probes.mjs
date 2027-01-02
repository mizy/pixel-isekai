import { readFileSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { runnerImport } from 'vite';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { sample, draw } from 'mz-animate';
import { buildKit } from '../../../../tools/scenes/kit.mjs';
import { check, hash, pixels, decode } from './scene-metrics.mjs';

export function reader(root, record) {
  const base = realpathSync(root);
  return (path) => {
    const file = resolve(base, path);
    if (!file.startsWith(base + sep) || realpathSync(file) !== file) throw Error('unsafe scene input ' + path);
    const bytes = readFileSync(file);
    record[path] = hash(bytes);
    return bytes;
  };
}
export async function spaceProbe({ plan, asset, solid, route, sortY }) {
  const {
    module: { createWorldSpace },
  } = await runnerImport(resolve('src/world/index.ts'), { configFile: false });
  const world = createWorldSpace(plan);
  if (
    !asset ||
    !plan.placed.some((p) => p.asset === asset) ||
    !solid?.length ||
    !route?.length ||
    !Number.isFinite(sortY)
  )
    throw Error('incomplete spatial contract');
  const unit = world.width / plan.w,
    center = ([x, y]) => {
      if (![x, y].every(Number.isInteger) || x < 0 || x >= plan.w || y < 0 || y >= plan.h)
        throw Error('invalid tile probe');
      return { x: (x + 0.5) * unit, y: (y + 0.5) * unit };
    };
  const walls = solid.map((cell) => {
    const { x, y } = center(cell);
    return world.circleBlocked(x, y, 5) && !world.reachable(...cell);
  });
  const steps = [];
  let from = world.entry;
  for (const cell of route) {
    const goal = center(cell);
    for (let i = 0; i < plan.w * plan.h && Math.hypot(from.x - goal.x, from.y - goal.y) > 0.01; i++) {
      const next = world.waypoint(from, goal);
      if (!next) break;
      const p = world.move(from, next.x - from.x, next.y - from.y, 5);
      if (p.x === from.x && p.y === from.y) break;
      from = p;
    }
    steps.push(Math.hypot(from.x - goal.x, from.y - goal.y) < 0.01);
  }
  const matches = (rows) => rows.some((r) => r.traits.asset === asset);
  const order = [
    matches(world.paintOrder(sortY * unit - 1).front),
    matches(world.paintOrder(sortY * unit + 1).behind),
  ];
  const tests = [...walls, ...steps, ...order];
  return check(
    tests.filter(Boolean).length / tests.length,
    tests.every(Boolean),
    { walls, steps, order },
    'all solid, route and occlusion probes',
    '检查占地、门洞、交互站位和脚点排序',
  );
}
export const gateFixture = {
  asset: 'gate',
  plan: {
    id: 'probe',
    w: 7,
    h: 7,
    rows: ['.......', '.......', '.......', '###D###', '.......', '.......', '.......'],
    start: [3, 5],
    placed: [{ id: 'gate', asset: 'gate', x: 2, y: 3, w: 3, h: 1, entry: [3, 3] }],
  },
  solid: [
    [2, 3],
    [4, 3],
  ],
  route: [
    [3, 4],
    [3, 3],
    [3, 1],
  ],
  sortY: 4,
};
// Each trial uses Scene Kit's actual override path. Invalid replacements have to fail at compatibility.
export async function swaps(plan, id, valid, invalid) {
  if (!valid?.length || !invalid?.length) return;
  const rows = [];
  for (const [legal, cases] of [
    [true, valid],
    [false, invalid],
  ]) {
    for (const replace of cases) {
      const entries = Object.entries(replace);
      if (!entries.length || entries.some(([k]) => !k.startsWith(id + '/')))
        throw Error('wrong replacement target');
      const images = new Map();
      try {
        const parts = await buildKit({ ...plan, replace }, images, []);
        const mod = parts.find((p) => p.key === id);
        const active = entries.every(([k, v]) => mod.layers[Number(k.split('/')[1])]?.ref === v);
        rows.push({ legal, replace, ok: legal && active, hash: hash(images.get(mod.id)) });
      } catch (e) {
        if (!e.message.includes('不兼容的替换')) throw e;
        rows.push({ legal, replace, ok: !legal, error: e.message });
      }
    }
  }
  const unique = new Set(rows.filter((r) => r.legal && r.ok).map((r) => r.hash)).size;
  const positive = unique / valid.length,
    negative = rows.filter((r) => !r.legal && r.ok).length / invalid.length;
  return check(
    Math.min(positive, negative),
    positive >= 0.98 && negative === 1,
    { rows, positive, negative },
    '≥98% distinct legal renders and 100% rejected invalid swaps',
    '复核替换槽、层级与零变化组合',
  );
}
export function motionDelta(base, frame, masks) {
  let outside = 0,
    alpha = 0,
    changed = 0;
  for (let i = 0; i < base.length; i += 4) {
    if (frame[i + 3] !== base[i + 3]) alpha++;
    if (base[i] === frame[i] && base[i + 1] === frame[i + 1] && base[i + 2] === frame[i + 2]) continue;
    changed++;
    if (!masks.some((mask) => mask[i] > 0)) outside++;
  }
  return { outside, alpha, changed };
}
export async function motionProbe() {
  const inputs = {},
    read = reader('art-source/chapter-one/A-garden-fountain-motion-v2', inputs);
  const manifest = JSON.parse(read('manifest.json')),
    base = read(manifest.source);
  if (hash(base) !== manifest.sourceSha256) throw Error('changed fountain reference');
  const dir = 'projects/fountain/',
    project = JSON.parse(read(dir + 'project.json')),
    images = {};
  for (const p of project.parts) {
    const b = read(dir + p.texture);
    if (hash(b) !== p.hash) throw Error('changed motion layer ' + p.id);
    images[p.id] = await loadImage(b);
  }
  const masks = await Promise.all(
    ['pool', 'stream'].map(async (k) => (await decode(read('source/' + k + '-mask.png'))).data),
  );
  const canvas = createCanvas(...manifest.size),
    ctx = canvas.getContext('2d');
  function capture(clip, t) {
    const pose = sample(project, clip, t);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    draw(ctx, project, images, pose);
    if (pose.errors?.length || manifest.fixedAnchor.some((n, i) => pose.bones.root[i] !== n))
      throw Error('invalid motion anchor or pose');
    return pixels(canvas).data;
  }
  const still = (await decode(base)).data,
    truth = hash(still);
  const frames = [],
    distances = [];
  let previous, first;
  function delta(a, b) {
    let d = 0;
    for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
    return d;
  }
  for (let i = 0; i < 48; i++) {
    const data = capture('dynamic', Math.round((i * manifest.duration) / 48));
    if (previous) distances.push(delta(previous, data));
    else first = data;
    previous = data;
    frames.push({ hash: hash(data), ...motionDelta(still, data, masks) });
  }
  const restored = hash(capture('static', 999)) === truth;
  const seam = delta(first, previous),
    median = distances.sort((a, b) => a - b)[23];
  const loop = seam > 0 && seam <= 2 * median;
  const unique = new Set(frames.map((f) => f.hash)).size;
  return {
    id: 'carved-fountain',
    ok: restored && loop && unique === 48 && frames.every((f) => !f.alpha && !f.outside && f.changed),
    unique,
    restored,
    loop,
    seam,
    median,
    frames,
    inputs,
  };
}
