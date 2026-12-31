import { createCanvas, loadImage } from '@napi-rs/canvas';
import { command, checkFrontWalk } from 'mz-animate';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { runnerImport } from 'vite';
export const load = async (domain) =>
  (await runnerImport(resolve('src', domain, 'index.ts'), { configFile: false })).module;
export const json = (p) => JSON.parse(readFileSync(p));
export const canvas = (w, h) => createCanvas(w, h).getContext('2d');
export const uri = (c) => 'data:image/webp;base64,' + c.canvas.toBuffer('image/webp', 92).toString('base64');
export function film(total, fps, paint) {
  const frames = [];
  for (let i = 0; i < total; i++) {
    const c = canvas(540, 340);
    paint(c, i);
    const data = c.getImageData(0, 0, 540, 340).data;
    let count = 0;
    for (let j = 3; j < data.length; j += 4) if (data[j] > 50) count++;
    assert(count > 20, '空帧 ' + i);
    frames.push(uri(c));
  }
  if (total > 1) assert(new Set(frames).size > 1, '静止序列');
  return { frames, fps };
}
async function actor(v, out) {
  if (v === 'hero-four') return (await import('../art/hero-four/build.mjs')).heroFour(out);
  const root = resolve('art-source/hd-pair/front-walk-v5', v);
  const project = join(out, 'edit'),
    dest = join(out, 'atlas');
  const input = json(join(root, 'input.json'));
  for (const [op, options] of [
    ['new', { root, input }],
    ['bind', { base: 1 }],
    ['inspect', {}],
    ['export', { format: 'atlas', revision: 2, out: dest }],
  ]) {
    const r = await command(op, { project, ...options });
    assert(r.ok, JSON.stringify(r.issues));
    if (op === 'inspect') assert(checkFrontWalk(r.data).ok, '正面步态异常');
  }
  for (const f of ['atlas.png', 'frames.json'])
    assert(readFileSync(join(root, f)).equals(readFileSync(join(dest, f))), 'V5 差异 ' + f);
  const image = await loadImage(join(dest, 'atlas.png')),
    list = json(join(dest, 'frames.json')).frames;
  return {
    ...film(list.length, input.fps, (c, i) => c.drawImage(image, ...list[i].rect, 165, 7, 210, 325)),
    summary: 'V5 · 20 帧 · 25 FPS',
    check: '逐帧步态与定稿图集、帧清单比对通过',
  };
}
async function dress(v, out) {
  const folder = join(out, 'fitting');
  execFileSync(process.execPath, ['tools/art/hero-motion/build.mjs', folder], { timeout: 90000 });
  const { sets, slots } = json(join(folder, 'wardrobe.json'));
  const rig = json(join(folder, 'runtime/runtime.json'));
  const { sample, draw, createWardrobe } = await import(pathToFileURL(join(folder, 'runtime/player.mjs')));
  for (const pack of Object.values(sets)) for (const key in pack) pack[key] = await loadImage(pack[key]);
  const equip = createWardrobe(rig, sets, slots);
  const looks = ['base', v, v].map((coat, i) => equip({ coat, legs: i === 2 ? v : 'base' }));
  assert(looks.every((pack) => pack.head === looks[0].head));
  const sprite = canvas(512, 512);
  sprite.scale(4, 4);
  sprite.imageSmoothingEnabled = false;
  return {
    ...film(22, 25, (c, i) => {
      const pose = sample(rig, 'walk', i * 40);
      assert(!pose.errors.length);
      c.imageSmoothingEnabled = false;
      looks.forEach((pack, k) => {
        draw(sprite, rig, pack, pose);
        c.drawImage(sprite.canvas, 90 + k * 180 - 256, -143);
      });
    }),
    summary: '原装  /  换上装  /  换全套',
    check: '共用同一姿势和头部纹理，已检查 22 帧',
  };
}
async function weapon(v) {
  const { bindHero } = await load('assets'),
    { articulateHumanoid, drawSkin } = await load('animation');
  const image = await loadImage('public/assets/web/dawn-hero.webp');
  const previous = globalThis.document;
  let skin;
  try {
    globalThis.document = { createElement: () => createCanvas(1, 1) };
    skin = bindHero(image);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
  const tips = [];
  const movie = film(48, 24, (c, i) => {
    const pose = articulateHumanoid(
      skin,
      {
        dir: 'right',
        time: i / 24,
        phase: 0,
        stride: 0,
        moving: false,
        stage: Math.floor(i / 16),
        strike: ((i % 16) - 8) / 8,
        weapon: v,
      },
      { x: 208, y: 300 },
      326,
    );
    assert(pose.tip && Number.isFinite(pose.tip.x) && Number.isFinite(pose.tip.y), '缺少剑尖');
    assert(pose.tip.x > 6 && pose.tip.x < 534 && pose.tip.y > 6 && pose.tip.y < 334, '武器超出预览');
    tips.push(pose.tip);
    c.strokeStyle = '#ffce75';
    c.lineWidth = 3;
    c.beginPath();
    for (const p of tips.slice(-Math.min(4, (i % 16) + 1))) c.lineTo(p.x, p.y);
    c.stroke();
    drawSkin(c, pose);
  });
  assert(new Set(tips.map((p) => Math.round(p.x))).size > 5);
  return { ...movie, tips, summary: '三段连击 · 48 帧', check: '游戏持握姿势与剑尖轨迹，未判定伤害' };
}
async function skill(v) {
  const { impact, sigil } = await load('effects');
  const color = { ice: '#58deff', fire: '#ff8d42', lilac: '#ac88ff' }[v];
  return {
    ...film(32, 24, (c, i) => {
      c.translate(270, 170);
      c.scale(2, 2);
      sigil(c, 0, 0, 30 + Math.min(i, 16) * 2, i / 33, color);
      if (i >= 12) impact(c, 0, 0, 44, (i - 12) / 21, color);
    }),
    timeline: [
      { tick: 0, op: 'sigil', color },
      { tick: 12, op: 'impact', color },
    ],
    summary: '蓄力 → 爆发 → 消散',
    check: '游戏特效函数合成 · 第 13 帧触发冲击',
  };
}
async function scene(v) {
  const paths = ['buildings/' + v + '.png', 'props/bush.png', 'props/barrel.png', 'props/crate.png'];
  const images = await Promise.all(paths.map((p) => loadImage('public/assets/ai/env/' + p)));
  const placements = [
    [270, 273, 302],
    [119, 292, 86],
    [407, 288, 60],
    [446, 313, 50],
  ];
  return {
    ...film(1, 1, (c) => {
      images.forEach((im, i) => {
        const [x, y, s] = placements[i],
          k = s / Math.max(im.width, im.height);
        c.drawImage(im, x - (im.width * k) / 2, y - im.height * k, im.width * k, im.height * k);
      });
    }),
    layers: paths.map((path, i) => ({ path, anchor: placements[i] })),
    summary: '建筑 × 1 · 街景道具 × 3',
    check: '四层素材解码与合成，碰撞由地图负责',
  };
}
export const art = { actor, dress, weapon, skill, scene };
