import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { withStudio } from './verify.mjs';

const read = (file) => JSON.parse(readFileSync(file));
const json = (value) => JSON.stringify(value, null, 2) + '\n';
export function checkIdentity(profile, registry, actor, pack) {
  const { id, cell } = profile;
  assert(Number.isInteger(cell) && cell >= 2 && actor.actorId === id, '未登记该角色槽位');
  assert(pack.cell === cell && pack.id === id, '角色包身份不匹配');
  assert(!registry[cell] || registry[cell] === id, '角色槽位冲突');
  assert(!Object.entries(registry).some(([k, v]) => v === id && Number(k) !== cell), '重复角色');
}
export async function install(profile, source, run, root) {
  const { id, cell, body } = profile;
  const { residentLooks, loadAssembly, withRecipe } = await (
    await import('../../../../tools/workbench/frames.mjs')
  ).load('assets');
  const registry = Object.fromEntries(residentLooks.map((r) => [r.cell, r.actorId]));
  const faceFile = 'src/assets/atlases/dialogue-faces.json';
  checkIdentity(
    profile,
    registry,
    residentLooks.find((r) => r.cell === cell) ?? {},
    read(join(run, id + '.json')),
  );
  const updates = new Map(),
    actors = 'public/assets/actors/expressions/' + id;
  const original = 'art-source/characters/' + id + '/';
  if (body !== 'quadruped') {
    assert(profile.standing?.pieces && profile.standing.concept, '缺少本轮原画和标注');
    mkdirSync(original + 'standing', { recursive: true });
    for (const file of ['concept.png', 'front.png', 'back.png', 'under.png', 'pieces.json']) {
      updates.set(original + 'standing/' + file, readFileSync(join(source, 'standing', file)));
    }
    updates.set(original + 'profile.json', json(profile));
  } else updates.set(original + 'turnaround.png', readFileSync(join(source, 'turnaround.png')));
  if (body !== 'quadruped') {
    const root = 'public/assets/',
      file = root + 'actors/cast.json';
    const lib = await loadAssembly(
      (path) => readFileSync(root + path),
      (path) => read(root + path),
    );
    const recipe = lib.cast[id];
    const next = withRecipe(lib, cell, { ...recipe, slots: profile.slots ?? recipe.slots });
    if (profile.slots) updates.set(file, json({ ...read(file), [id]: next.cast[id] }));
    mkdirSync('art-source/actor-parts/expressions/'+id,{recursive:true});
    if(profile.slots)updates.set('art-source/characters/cast.json',updates.get(file));
    updates.set('art-source/actor-parts/expressions/'+id+'/dialogue.png', readFileSync(join(source, 'dialogue.png')));
    updates.set(actors + '-dialogue.webp', readFileSync(join(run, 'dialogue.webp')));
    updates.set(faceFile, json({ ...read(faceFile), [id]: read(join(run, 'face.json')) }));
  }

  const old = new Map();
  const put = (file, data) => {
    const tmp = file + '.' + process.pid + '.tmp';
    try {
      writeFileSync(tmp, data);
      renameSync(tmp, file);
    } finally {
      rmSync(tmp, { force: true });
    }
  };
  try {
    for (const [file, data] of updates) {
      old.set(file, existsSync(file) ? readFileSync(file) : null);
      put(file, data);
    }
    const results = await withStudio((check) => ({
      actor: check('check.mjs', [id]),
      faces: body === 'quadruped' ? null : check('check-faces.mjs', [id]),
    }));
    writeFileSync(join(root, 'install.json'), json(results));
  } catch (error) {
    for (const [file, data] of [...old].reverse()) {
      if (data === null) rmSync(file, { force: true });
      else put(file, data);
    }
    throw error;
  }
}
