import { loadImage, createCanvas } from '@napi-rs/canvas';
import { createWardrobe, sample, draw, attachment, plant, retargetMotion, cuePlayer } from 'mz-animate';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { build } from '../art/hero-four/rig.mjs';
import { validateCreature } from '../../scripts/art-factory/creatures.mjs';
import { checkSamples, load, json } from './frames.mjs';

export async function monster(id) {
  const dir = join('art-source/creatures', id);
  const rig = json(join(dir, 'creature.json'));
  validateCreature(rig);
  const skin = { kind: id, rig, image: await loadImage(join(dir, 'parts.png')) };
  const { paintCreature } = await load('animation');
  const clips = [];
  let samples = 0;
  for (const { id: clip, frames: count, fps } of rig.clips) {
    const n = Math.max(2, Math.round((25 * count) / fps));
    clips.push({ id: clip, name: clip, start: samples, count: n });
    checkSamples(n, 25, (ctx, i) => {
      for (const [k, dir] of ['down', 'up', 'left', 'right'].entries()) {
        paintCreature(
          ctx,
          skin,
          { clip, dir, frame: Math.floor((i * count) / n) },
          135 + 270 * (k % 2),
          149 + 165 * Math.floor(k / 2),
          3,
        );
      }
    });
    samples += n;
  }
  return {
    samples,
    clips,
    fps: 25,
    rig,
    summary: id + ' · ' + clips.length + ' 组',
    check: '四向骨骼采样 · 游戏绘制器',
  };
}
export async function studio(out) {
  const folder = join(out, 'side');
  await build('right', folder);
  const rig = json(join(folder, 'runtime/runtime.json'));
  const images = {};
  for (const { id } of rig.parts) images[id] = await loadImage(join(folder, id + '.png'));
  return { rig, images };
}
export async function stride(out) {
  const { rig, images } = await studio(out);
  const alt = structuredClone(rig);
  // Longer legs, same upper body. Move hips up and extend both boot segments.
  for (const [id, bone] of Object.entries(alt.bones)) {
    bone[2] -= id.endsWith('Boot') ? 18 : 34;
  }
  alt.clips.walk = retargetMotion(rig.bones, alt.bones, rig.clips.walk);
  const frame = createCanvas(1152, 1408),
    errors = [],
    positions = [];
  const starts = [[], []];
  const validation = checkSamples(40, 25, (c, i) => {
    for (const [row, r] of [rig, alt].entries()) {
      const phase = i % 20,
        pose = sample(r, 'walk', phase * 40);
      if (row)
        for (const layer of pose.layers)
          if (['near', 'far', 'nearBoot', 'farBoot'].includes(layer.id)) layer.matrix[3] *= 1.1;
      const id = phase < 10 ? 'nearBoot' : 'farBoot';
      const local = [53, 190],
        p = attachment(pose, id, ...local);
      if (i % 10 === 0) starts[row].push(p.x + i * 24);
      const world = [starts[row].at(-1), 1320];
      const [x, y] = plant(pose, id, local, world);
      errors.push(Math.hypot(p.x + x - world[0], p.y + y - world[1]));
      positions.push({ row, i, id, x, y });
      draw(frame.getContext('2d'), r, images, pose);
      c.fillStyle = '#52708a';
      c.fillRect(0, 155 + row * 165, 540, 1);
      c.drawImage(frame, 5 + x * 0.12, 155 + row * 165 + (y - 1320) * 0.12, 1152 * 0.12, 1408 * 0.12);
    }
  });
  assert(Math.max(...errors) < 0.01);
  writeFileSync(
    join(out, 'stride.json'),
    JSON.stringify({ bones: alt.bones, walk: alt.clips.walk, positions }),
  );
  return {
    ...validation,
    positionsByFrame: positions,
    maxSlip: Math.max(...errors),
    summary: '原体型 / 长腿 · 双周期',
    check: '追踪承重脚局部锚点 · 世界坐标残差 < 0.01 px',
  };
}
export function playStrike({ cancel = -1, contact = true } = {}) {
  const advance = cuePlayer([
    { tick: 0, op: 'windup' },
    { tick: 7, op: 'swing' },
    { tick: 12, op: 'contact' },
    { tick: 17, op: 'recover' },
    { tick: 24, op: 'clear' },
  ]);
  let phase = 'idle',
    hits = 0;
  return Array.from({ length: 26 }, (_, tick) => {
    for (const e of advance(tick, tick === cancel)) {
      phase = e.op;
      if (e.op === 'contact' && contact) hits++;
    }
    return { tick, phase, hits, flash: phase === 'contact' && contact };
  });
}
function outfit(rig, images, coat) {
  if (coat === 'base') return images;
  const pieces = ['body', 'nearArm', 'farArm', 'scarf'];
  const variant = { ...images };
  for (const id of pieces) {
    const source = images[id],
      c = createCanvas(source.width, source.height),
      g = c.getContext('2d');
    g.drawImage(source, 0, 0);
    const pixels = g.getImageData(0, 0, c.width, c.height),
      data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if ((b > r && g > r) || id === 'scarf') {
        const v = (r + g + b) / 3;
        data.set(coat === 'ember' ? [v * 1.65, v * 0.45, v * 0.54] : [v * 1.2, v * 1.45, v * 1.7], i);
      }
    }
    g.putImageData(pixels, 0, 0);
    variant[id] = c;
  }
  const apply = createWardrobe(rig, { base: images, [coat]: variant }, { coat: pieces });
  const dressed = apply({ coat });
  assert(dressed.head === images.head && dressed.body !== images.body);
  return dressed;
}
export async function strike(out, inputs) {
  const { rig, images } = await studio(out);
  const { impact, sigil } = await load('effects');
  const { bindHero } = await load('assets');
  const source = await loadImage('public/assets/web/dawn-hero.webp');
  const prev = globalThis.document;
  let skin;
  try {
    globalThis.document = { createElement: () => createCanvas(1, 1) };
    skin = bindHero(source);
  } finally {
    if (prev === undefined) delete globalThis.document;
    else globalThis.document = prev;
  }
  const weapon = inputs.find((d) => d.id === 'weapon')?.value ?? 'iron_sword';
  const coat = inputs.find((d) => d.id === 'dress')?.value ?? 'ember';
  const equipped = outfit(rig, images, coat);
  const blade = skin.side.weapons[weapon];
  const { contactTime } = await load('world');
  const targets = [
    { x: 1110, y: 863 },
    { x: 1480, y: 863 },
    { x: 1110, y: 863 },
  ];
  const tracks = [];
  const size = 11;
  const at = (t, clear) => {
    const pose = sample(rig, clear ? 'idle' : 'attack', Math.min(15, Math.floor(t * 0.57)) * 40);
    const hand = attachment(pose, 'nearHand', 51, 121);
    const turn = clear
      ? 2.25
      : t < 7
        ? 2.25 - (2.7 * t) / 7
        : t < 13
          ? -0.45 + (2.2 * (t - 7)) / 5
          : 1.75 + (0.5 * (t - 12)) / 12;
    const tip = {
      x: hand.x + Math.sin(turn) * blade.tipLength * size,
      y: hand.y - Math.cos(turn) * blade.tipLength * size,
    };
    return { pose, hand, tip, turn };
  };
  const impactPose = at(12, false);
  for (const [k, target] of targets.entries()) {
    const collision = contactTime(impactPose.hand, impactPose.tip, target, 62);
    tracks.push(playStrike({ contact: collision >= 0 && collision <= 1, cancel: k === 2 ? 10 : -1 }));
  }
  assert.deepEqual(
    tracks.map((t) => t.at(-1).hits),
    [1, 0, 0],
  );
  const sheet = createCanvas(1152, 1408);
  const points = [];
  const validation = checkSamples(78, 25, (ctx, i) => {
    const k = Math.floor(i / 26),
      t = i % 26,
      f = tracks[k][t];
    const { pose, hand, tip, turn } = at(t, f.phase === 'clear');
    points.push({ hand, tip });
    const g = sheet.getContext('2d');
    draw(g, rig, equipped, pose);
    g.save();
    g.translate(hand.x, hand.y);
    g.rotate(turn);
    g.imageSmoothingEnabled = false;
    g.drawImage(
      skin.sheet,
      blade.x,
      blade.y,
      blade.width,
      blade.height,
      -blade.pivotX * size,
      -blade.pivotY * size,
      blade.width * size,
      blade.height * size,
    );
    g.restore();
    ctx.save();
    ctx.translate(-15, -17);
    ctx.scale(0.25, 0.25);
    ctx.drawImage(sheet, 0, 0);
    const target = targets[k];
    ctx.beginPath();
    ctx.arc(target.x, target.y, 62, 0, Math.PI * 2);
    ctx.strokeStyle = f.flash ? '#ffb260' : '#81b8c6';
    ctx.lineWidth = 6;
    ctx.stroke();
    if (f.phase === 'windup') sigil(ctx, hand.x, hand.y, 75, t / 10, '#edaa64');
    if (f.flash) impact(ctx, tip.x, tip.y, 130, (t - 11) / 6, '#ff9956');
    ctx.restore();
    ctx.fillStyle = '#a0f5d4';
    ctx.font = 'bold 21px "Heiti SC", sans-serif';
    ctx.fillText(['命中', '挥空', '中断'][k], 397, 120);
    ctx.fillStyle = 'white';
    ctx.fillText('HIT   ' + f.hits, 397, 164);
    ctx.fillText(f.phase, 397, 206);
  });
  return {
    ...validation,
    weapon,
    coat,
    points,
    tracks,
    summary: '铁剑 · 命中 / 挥空 / 中断',
    check: '命中事件 1 / 0 / 0 · 候选时间轴，未写入游戏存档',
  };
}
