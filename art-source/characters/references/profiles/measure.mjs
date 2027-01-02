import { readFileSync, writeFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
const api = async (file) => (await runnerImport(resolve(file), { configFile: false })).module;
const { loadAssembly, bindHero, bindResidentLibrary, withRecipe } = await api('src/assets/index.ts');
const { sampleActorRig, drawSkin } = await api('src/animation/index.ts');

const image = (p) => loadImage('public/assets/' + p),
  json = (p) => JSON.parse(readFileSync('public/assets/' + p));
const hero = await image('web/dawn-hero.webp'),
  lib = await loadAssembly(image, json);
const prev = globalThis.document;
let skin;
try {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  skin = bindHero(hero);
} finally {
  if (prev === undefined) delete globalThis.document;
  else globalThis.document = prev;
}
const skins = bindResidentLibrary(skin);
skins[0] = skin;
const sheets = {
  hero,
  skill: hero,
  production: await image('actors/production.webp'),
  assembly: lib,
  skins,
};
const idle = { dir: 'down', moving: false, phase: 0, stride: 0, time: 0 };
const directions = ['down', 'right', 'right', 'right', 'up', 'left', 'left', 'left'];
function sample(key, r, i) {
  const assembly = withRecipe(lib, +key, { ...r, slots: {} });
  const pose = {
    ...idle,
    dir: directions[i],
    aimAngle: ((2 - i) * Math.PI) / 4,
  };
  return sampleActorRig({ ...sheets, assembly }, +key, pose, { x: 96, y: 164 }, 3).live;
}
import assert from 'node:assert/strict';
import { rasterizer } from '../../../../.agents/skills/pixel-benchmark/scripts/atom-layers.mjs';
import { proportions } from '../../../../.agents/skills/pixel-benchmark/scripts/atom-body.mjs';
import { targetHeads } from '../../../../.agents/skills/pixel-character-factory/scripts/proportions.mjs';
const profiles = JSON.parse(readFileSync('art-source/actor-parts/bodies/profiles.json'));
assert.deepEqual(profiles, JSON.parse(readFileSync('src/assets/atlases/bodies.json')));
const raster = rasterizer(drawSkin);
const actors = Object.entries(lib.cells);
const names = ['down', 'se', 'right', 'ne', 'up', 'nw', 'left', 'sw'];
const dir = process.argv[2];
const rows = [];
const samples = [];
import { runtimeProfiles } from './standards/registry.mjs';
const order = ['female', 'male', 'sturdy', 'child', 'tall'];
const hosts = runtimeProfiles().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
const colors = ['#ffb89c', '#74d7c6', '#90b8f8', '#f8d78b'];
for (const [index, { id: body, accent }] of hosts.entries()) {
  const members = actors.filter(([, r]) => r.body === body);
  const [key, r] = members.find(([id]) => +id >= 2);
  const views = names.map((direction, i) => {
    const rig = sample(key, r, i);
    const frame = raster(rig);
    const result = proportions(frame, frame);
    assert(result && !result.hair && !result.hat);
    const { height, skull, ratio, joints, floor } = result;
    const errors = {};
    for (const side of ['near', 'far'])
      for (const [joint, layer] of [
        ['Shoulder', 'Arm'],
        ['Elbow', 'Hand'],
        ['Hip', ''],
      ]) {
        const point = rig.joints[side + joint];
        const [x, y] = joints[side + layer];
        errors[side + joint] = +Math.hypot(point.x - x, point.y - y).toFixed(2);
      }
    if (i === 0) samples.push({ rig, result, body, color: colors[index] ?? accent });
    return {
      direction,
      height,
      head: skull.h,
      ratio,
      floor,
      shoulderSpan: +Math.abs(joints.farArm[0] - joints.nearArm[0]).toFixed(2),
      pivotDistances: errors,
    };
  });
  rows.push({
    body,
    profile: profiles[body],
    legacyTarget: targetHeads(body),
    actor: r.id,
    members: members.map(([, r]) => r.id),
    views,
  });
  console.log(body, r.id, members.length, views[0]);
}
const save = (name, data) => writeFileSync(dir ? resolve(dir, name) : new URL(name, import.meta.url), data);
save(
  'snapshot.json',
  JSON.stringify(
    {
      scope: 'NPC, empty slots, 192 px, idle, scale 3',
      rows,
      ...(dir
        ? {
            catalog: Object.fromEntries(
              Object.entries(lib.catalog).map(([slot, ids]) => [slot, Object.keys(ids)]),
            ),
          }
        : {}),
    },
    null,
    2,
  ) + '\n',
);
const board = createCanvas(samples.length * 300, 670),
  p = board.getContext('2d');
p.fillStyle = '#162539';
p.fillRect(0, 0, samples.length * 300, 670);
function label(str, x, y, size = 16, color = '#edf4fa') {
  p.fillStyle = color;
  p.font = 'bold ' + size + 'px sans-serif';
  p.textAlign = 'center';
  p.fillText(str, x, y);
}
label('RUNTIME    /    NPC BASES     •     SAME SCALE     •     EMPTY SLOTS', board.width / 2, 38, 20);
const z = 4.6,
  base = 535;
for (const [i, { rig, result, body, color }] of samples.entries()) {
  const x = 150 + i * 300;
  const layer = createCanvas(300, 510),
    g = layer.getContext('2d');
  g.translate(150, base - 41);
  g.scale(z, z);
  g.translate(-96, -164);
  drawSkin(g, rig);
  g.resetTransform();
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, 300, 510);
  p.drawImage(layer, x - 150, 41);
  for (const y of [result.skull.y, result.skull.bottom]) {
    p.fillStyle = '#ffffff66';
    p.fillRect(x - 130, base + (y - 164) * z, 260, 1);
  }
  for (const id of ['nearArm', 'farArm', 'nearHand', 'farHand', 'near', 'far']) {
    const [u, v] = result.joints[id];
    p.beginPath();
    p.arc(x + (u - 96) * z, base + (v - 164) * z, 4.5, 0, Math.PI * 2);
    p.fillStyle = '#162539';
    p.fill();
  }
  label(body.toUpperCase(), x, 574, 19, color);
  label(
    result.height + ' px   /   ' + result.skull.h + ' px   =   ' + result.ratio.toFixed(2) + ' H',
    x,
    608,
  );
  label('BASE   ' + profiles[body].base.toUpperCase(), x, 638, 14, '#adc2da');
}
p.fillStyle = '#dee9f5aa';
p.fillRect(28, base, board.width - 56, 2);
save('lineup.png', board.toBuffer('image/png'));
