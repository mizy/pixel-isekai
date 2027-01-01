import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { load } from '../../tools/workbench/frames.mjs';

const { bindHero, bindResidentLibrary, loadAssembly, withRecipe, residentLooks, residentCell } =
  await load('assets');
const { createWorldQuery } = await load('world');
const { sampleActorRig, assembleStory, paintChapterFrame } = await load('animation');
const image = (path) => loadImage('public/assets/' + path);
const data = (path) => JSON.parse(readFileSync('public/assets/' + path, 'utf8'));
const previous = globalThis.document;
let skins;
try {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  skins = bindResidentLibrary(bindHero(await image('web/dawn-hero.webp')));
} finally {
  if (previous === undefined) delete globalThis.document;
  else globalThis.document = previous;
}
const pose = { dir: 'down', phase: 0, time: 0.3, stride: 0.25, moving: true };
const assembly = await loadAssembly(image, data);
const sheets = { skins, assembly, production: await image('actors/production.webp') };
test('全部地图居民按身份绑定，八向行走共用正式分件，单独校验各图层边界', () => {
  const npcs = createWorldQuery().npcSpawns;
  assert.deepEqual(new Set(npcs.map((n) => n.id)), new Set(residentLooks.map((r) => r.actorId)));
  assert.equal(new Set(npcs.map((n) => residentCell(sheets, n))).size, npcs.length);
  assert.equal(new Set(skins.slice(2).map((s) => s.sheet)).size, 1);
  assert.equal(bindResidentLibrary(undefined).length, 0);
  for (const npc of npcs)
    for (let i = 0; i < 8; i++) {
      const cell = residentCell(sheets, npc);
      const { live } = sampleActorRig(sheets, cell, { ...pose, aimAngle: (i * Math.PI) / 4 }, { x: 0, y: 0 }, 1);
      assert(
        live.layers.some((l) => l.name === 'head'),
        npc.id,
      );
      for (const { part: p, x, y, source } of live.layers) {
        assert(Number.isFinite(x + y));
        assert(
          source && p.x >= 0 && p.y >= 0 && p.x + p.width <= source.width && p.y + p.height <= source.height,
          npc.id,
        );
      }
    }
});
test('正式配置缺件用默认，主动写错槽、部件和身份仍拒绝', async () => {
  const lib = await loadAssembly(image, (p) => {
    const obj = data(p);
    if (p === 'actors/cast.json') obj.roland.slots.coat = 'unmade';
    if (p === 'actors/catalog.json') delete obj.views.ne.hat.roland;
    return obj;
  });
  assert.equal(lib.cast.roland.slots.coat, undefined);
  assert.equal(lib.cast.roland.slots.hat, undefined);
  assert.equal(lib.cast.roland.slots.shoes, 'roland');
  const live = sampleActorRig({ ...sheets, assembly: lib }, 3, pose, { x: 0, y: 0 }, 1).live;
  assert(live.layers.some((l) => l.name === 'body' && l.source === lib.bases.male.source));
  for (const slots of [{ coat: 'unmade' }, { misc: 'luna' }])
    assert.throws(() => withRecipe(lib, 3, { ...lib.cast.roland, slots }));
  assert.throws(() => withRecipe(lib, 3, lib.cast.mira));
});
test('高清骨架按槽换头，保留身体、挂点与原始角色', () => {
  for (const cell of [2, 4]) {
    const sample = (a) => sampleActorRig({ ...sheets, assembly: a }, cell, pose, { x: 0, y: 0 }, 1).live;
    const row = assembly.cells[cell],
      a = sample(assembly);
    const b = sample(withRecipe(assembly, cell, { ...row, slots: { ...row.slots, hair: 'bob', hat: 'none' } }));
    assert.notDeepEqual(
      a.layers.filter((l) => l.name === 'hair').map((l) => l.part),
      b.layers.filter((l) => l.name === 'hair').map((l) => l.part),
    );
    assert.deepEqual(a.nearHand, b.nearHand);
    assert.deepEqual(a.layers.find((l) => l.name === 'body').part, b.layers.find((l) => l.name === 'body').part);
    assert.equal(row, assembly.cells[cell]);
  }
});
test('所有具名剧情动作复用正式角色，逐帧保留道具矩阵和遮挡顺序', async () => {
  const book = JSON.parse(readFileSync('src/assets/atlases/chapter-one.json'));
  const props = await image('chapter-one/story-props.png');
  const projects = Object.values(book.projects)
    .flat()
    .filter((e) => e.texture);
  assert.equal(projects.length, 26);
  let total = 0;
  for (const { key, texture } of projects) {
    assert.equal(texture, 'story-props.png');
    const project = data('chapter-one/' + key + '.json');
    assert.equal(Object.keys(project.poses).length, 8);
    for (const [view, clips] of Object.entries(project.poses)) {
      const joints = project.joints[view];
      for (const [action, clip] of Object.entries(clips)) {
        assert.equal(clip.frames.length, Math.ceil(clip.duration / 40));
        for (const frame of clip.frames) {
          const raw = { actor: project.actor, view, joints, image: props, cuts: project.cuts, frame };
          const result = assembleStory(sheets, raw);
          const label = key + '/' + view + '/' + action + '/' + total++;
          assert(result && Object.keys(result.sources).length >= 6, label);
          assert.deepEqual(
            result.frame.filter(([i]) => !result.sources[i]),
            frame.filter(([i]) => !joints[i]),
            label,
          );
          for (const row of result.frame) {
            const i = row[0],
              src = result.sources[i] ?? props,
              [x, y, w, h] = result.cuts[i];
            assert(
              row.every(Number.isFinite) &&
                w > 0 &&
                h > 0 &&
                x >= 0 &&
                y >= 0 &&
                x + w <= src.width + 0.01 &&
                y + h <= src.height + 0.01,
              label,
            );
          }
        }
      }
    }
  }
  console.log(total, 'story frames');
});

test('动态头像复用表情底图，正式目录不再发布旧居民资源', async () => {
  const { existsSync } = await import('node:fs');
  const { chapterPortrait, dialogueFaces } = await load('assets');
  const root = 'public/assets/';
  for (const id of Object.keys(dialogueFaces)) {
    for (const expression of ['speak', 'think', 'surprise']) {
      const key = id + '-' + expression;
      assert.equal(chapterPortrait(key), '../actors/expressions/' + id + '-dialogue.webp');
      assert(existsSync(root + 'chapter-one/' + chapterPortrait(key)));
      assert(!existsSync(root + 'chapter-one/' + key + '.png'));
    }
  }
  for (const file of [
    'web/cast.webp',
    'web/dawn-cast.webp',
    'web/dawn-cast-back.webp',
    ...['villager', 'mage', 'innkeeper', 'merchant', 'guard', 'awakened'].map((id) => 'sprites/' + id + '.png'),
  ]) {
    assert(!existsSync(root + file), file);
  }
  for (let cell = 2; cell <= 15; cell++) {
    assert(!existsSync(root + 'actors/residents/' + cell + '.png'));
    assert(!existsSync(root + 'actors/residents/' + cell + '-parts.png'));
    assert(!existsSync('src/assets/atlases/resident' + cell + '.json'));
  }
});
