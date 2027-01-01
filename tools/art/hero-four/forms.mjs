import { sample } from 'mz-animate/core';
import { swordClip } from './sword.mjs';
import { swingPose } from '../../../art-source/animation/combat/sword/starfall.mjs';
import rigs from '../../../art-source/animation/rigs/sword-rigs.json' with { type: 'json' };
import { readFileSync, writeFileSync } from 'node:fs';
import { runnerImport } from 'vite';
import assert from 'node:assert/strict';
const actorProduction = JSON.parse(readFileSync('src/assets/atlases/production.json'));
function compile(step, stage, dir) {
  const poses = Array.from({ length: 21 }, (_, i) => swingPose(step, (i - 10) / 10).body);
  const rig = { ...rigs[dir], clips: { cut: swordClip(dir, stage, poses) } };
  const parts = new Map(
    actorProduction.clips[dir + '-cut0'][0].map(([id]) => [actorProduction.parts[id].id, id]),
  );
  return poses.map((_, i) => {
    const pose = sample(rig, 'cut', 40 * i);
    if (pose.errors.length) throw Error(pose.errors.join(', '));
    return pose.layers.map((layer) => {
      const id = parts.get(layer.id);
      if (id === undefined) throw Error(dir + ' 未绑定 ' + layer.id);
      const frame = [
        id,
        ...layer.m,
        layer.matrix[0],
        layer.matrix[3],
        layer.px / 2,
        layer.py / 2,
        layer.color[3],
      ].map((n) => Math.round(n * 10000) / 10000);
      assert(frame.every(Number.isFinite), dir + ' 非有限矩阵');
      return frame;
    });
  });
}

const load = async (path) => (await runnerImport('./' + path, { configFile: false })).module;
const { WEAPONS, heavyProfile, canEquipShield } = await load('src/data/index.ts');
const { templates } = await load('art-source/animation/combat/templates.mjs');
const { weaponForm } = await load('art-source/animation/combat/weapon-moves.mjs');
const { heavyForm } = await load('art-source/animation/combat/heavy.mjs');
const index = {},
  encoded = [],
  known = new Map();
function add(template, id = template.track) {
  const list = template.steps.map((step, stage) => {
    const signature = JSON.stringify(
      Array.from({ length: 21 }, (_, i) => swingPose(step, (i - 10) / 10).body),
    );
    if (known.has(signature)) return known.get(signature);
    const entry = Object.fromEntries(
      Object.keys(rigs).map((dir) => [dir, JSON.stringify(compile(step, stage, dir))]),
    );
    known.set(signature, encoded.length);
    return encoded.push(entry) - 1;
  });
  if (Object.hasOwn(index, id)) assert.deepEqual(index[id], list, id + ' 动作引用冲突');
  index[id] = list;
}
for (const [id, form] of Object.entries(templates)) add(form, 'study/' + id);
for (const def of WEAPONS) {
  const kind = canEquipShield(def.id)
    ? 'single'
    : ['staff', 'spear'].includes(def.family)
      ? 'polearm'
      : def.family;
  for (const id of kind === 'single' ? ['base', ...Object.keys(templates)] : ['base'])
    add(weaponForm(def, kind, id));
  for (const shield of kind === 'single' ? [false, true] : [false])
    add(heavyForm(def, kind, heavyProfile(def.id, shield)));
}
writeFileSync('src/assets/atlases/weapon-tracks.json', JSON.stringify({ index, encoded }));
console.log('武器模板', Object.keys(index).length, '独立片段', encoded.length);
