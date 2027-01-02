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

test('罗莎的剧情动作保留正式颈层、袖子和前臂', async () => {
  const project = data('chapter-one/D06-D07-rosa.json');
  const image = await loadImage('public/assets/chapter-one/story-props.png');
  const { live } = sampleActorRig(sheets, 6, { ...pose, moving: false, time: 0 }, { x: 0, y: 0 }, 2.35);
  for (const [action, clip] of Object.entries(project.poses.down)) {
    for (const frame of clip.frames) {
      const take = assembleStory(sheets, {
        actor: project.actor, view: 'down', joints: project.joints.down, cuts: project.cuts, frame, image,
      });
      for (const name of ['neck', 'nearSleeve', 'nearForearm']) {
        const { x, y } = live.layers.find(l => l.name === name).part;
        assert(take.frame.some(([i]) => take.sources[i] === sheets.production &&
          take.cuts[i][0] === x && take.cuts[i][1] === y), action + '/' + name);
      }
    }
  }
});

test('成年女性五向站立、行走和跑步均使用各自的脸，不能回退到底模头层', () => {
  const faces = new Set();
  const dirs = ['down', 'se', 'right', 'ne', 'up'];
  for (const [cell, { body, slots, id }] of Object.entries(assembly.cells)) {
    if (body !== 'female' && body !== 'tall') continue;
    assert(slots.face && slots.face !== 'none' && !faces.has(slots.face), id);
    faces.add(slots.face);
    for (const [i, view] of dirs.entries()) {
      for (const [moving, sprint] of [[false, false], [true, false], [true, true]]) {
        const dir = i === 0 ? 'down' : i === 4 ? 'up' : 'right';
        const frame = { ...pose, dir, moving, sprint, aimAngle: ((2 - i) * Math.PI) / 4 };
        const { live } = sampleActorRig(sheets, +cell, frame, { x: 0, y: 0 }, 3);
        const head = live.layers.find(l => l.name === 'head');
        const part = assembly.items[view].face[slots.face].head;
        assert(head && part, id + '/' + view);
        if (head.source === sheets.production) continue;
        assert.equal(head.source === part.source, true, id + '/' + view);
        const { x, y, width, height } = head.part;
        assert.deepEqual([x, y, width, height], part.uv, id + '/' + view);
      }
    }
  }
  assert(faces.size >= 10);
});

test('T1 手绘底模仅替换选中的高挑女性，八向动作复用同一张纹理', async () => {
  const { withTallHandBase, tallHandTexture } = await load('assets');
  const texture = await image(tallHandTexture);
  const cell = Number(Object.keys(assembly.cells).find(k => assembly.cells[k].body === 'tall'));
  const base = withRecipe(assembly, cell, { ...assembly.cells[cell], slots: {} });
  const selected = withTallHandBase(base, cell, texture);
  assert.throws(() => withTallHandBase(base, 2, texture), /高挑女性/);
  assert.equal(base.bodyTextures, undefined);
  for (let i = 0; i < 8; i++) {
    const sample = (library) => sampleActorRig({ ...sheets, assembly: library }, cell,
      { ...pose, aimAngle: i * Math.PI / 4 }, { x: 0, y: 0 }, 1).live.layers;
    assert(sample(selected).some(layer => layer.source === texture), '方向 ' + i);
    assert(!sample(base).some(layer => layer.source === texture));
  }
});

test('标准女性扣除角色比例后，正面裸头高度与米拉相差不超过 5%，帽子和发量不计入', async () => {
  const { drawSkin } = await load('animation');
  const ctx = createCanvas(400, 650).getContext('2d');
  function height(cell) {
    const { live } = sampleActorRig(sheets, cell, { ...pose, moving: false, time: 0 }, { x: 200, y: 600 }, 12);
    ctx.clearRect(0, 0, 400, 650);
    drawSkin(ctx, { ...live, layers: live.layers.filter(l => l.name === 'head') });
    const pixels = ctx.getImageData(0, 0, 400, 650).data;
    let top = 650, bottom = -1;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] < 128) continue;
      const y = Math.floor(i / 1600);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    assert(bottom > top);
    return bottom - top + 1;
  }
  const mira = height(2);
  for (const [cell, recipe] of Object.entries(assembly.cells)) {
    if (recipe.body !== 'female') continue;
    const { scale, head } = recipe.proportions ?? { scale: 1, head: 1 };
    assert(Math.abs(height(+cell) / (mira * scale * head) - 1) <= 0.05, recipe.id);
  }
});

test('标准女性 F1 仅替换指定角色，保留共享图集并拒绝跨体型', async () => {
  const { withBodyVariant, bodyVariants } = await load('assets');
  const texture = await image(bodyVariants.female.texture);
  const cell = Number(Object.keys(assembly.cells).find(k => assembly.cells[k].body === 'female'));
  const tall = Number(Object.keys(assembly.cells).find(k => assembly.cells[k].body === 'tall'));
  assert.throws(() => withBodyVariant(assembly, tall, 'F1', texture), /标准女性/);
  const selected = withBodyVariant(withRecipe(assembly, cell, { ...assembly.cells[cell], slots: {} }), cell, 'F1', texture);
  assert.equal(assembly.bodyTextures, undefined);
  for (let i = 0; i < 8; i++) {
    const rig = sampleActorRig({ ...sheets, assembly: selected }, cell,
      { ...pose, aimAngle: i * Math.PI / 4 }, { x: 0, y: 0 }, 1);
    assert(rig.live.layers.some(l => l.source === texture && l.name === 'head'));
  }
});

test('露娜沿用女性骨架，个体比例随动作和换装保留，错误比例被拒绝', () => {
  const cell = residentLooks.find(r => r.actorId === 'luna').cell;
  const recipe = assembly.cells[cell];
  assert.equal(recipe.body, 'female');
  assert.deepEqual(recipe.proportions, { scale: 1.1, head: 0.56, stance: 0.6 });
  for (const bad of [{ scale: 0 }, { head: NaN }, { stance: -1 }]) {
    assert.throws(() => withRecipe(assembly, cell, {
      ...recipe, proportions: { ...recipe.proportions, ...bad },
    }), /无效角色比例/);
  }
  for (const slots of [recipe.slots, assembly.cast.aila.slots]) {
    const sample = (proportions, frame) => {
      const lib = withRecipe(assembly, cell, { ...recipe, slots, proportions });
      return sampleActorRig({ ...sheets, assembly: lib }, cell, frame, { x: 100, y: 200 }, 3).live.layers;
    };
    for (const frame of [{ ...pose, moving: false }, pose, { ...pose, sprint: true }]) {
      const actual = sample(recipe.proportions, frame);
      const base = sample(undefined, frame);
      assert.deepEqual(actual.map(l => l.name), base.map(l => l.name));
      for (const [i, l] of actual.entries()) {
        const factor = ['head', 'hair', 'hat'].includes(l.name) ? recipe.proportions.scale * recipe.proportions.head : recipe.proportions.scale;
        assert(Math.abs(l.scaleY / base[i].scaleY - factor) < 1e-6);
        assert(Math.abs(l.y - 200 - (base[i].y - 200) * 1.1) < 1e-6);
      }
      if (!frame.moving) {
        const span = layers => layers.find(l => l.name === 'near').x - layers.find(l => l.name === 'far').x;
        assert(Math.abs(span(actual)) < Math.abs(span(base)));
      }
    }
  }
});

for (const [body, ref, label] of [['male', 'M1', '标准男性'], ['sturdy', 'S1', '壮硕男性']]) {
test(ref + ' 八向只换身体，头部继续取原男性图集，拒绝跨体型', async () => {
  const { withBodyVariant, bodyVariants } = await load('assets');
  const texture = await image(bodyVariants[body].texture);
  const cell = Number(Object.keys(assembly.cells).find(k => Number(k)>1 && assembly.cells[k].body === body));
  const base = withRecipe(assembly, cell, { ...assembly.cells[cell], slots: {} });
  const selected = withBodyVariant(base, cell, ref, texture);
  const female = Number(Object.keys(assembly.cells).find(k => assembly.cells[k].body === 'female'));
  assert.throws(() => withBodyVariant(assembly, female, ref, texture), new RegExp(label));
  for (let i = 0; i < 8; i++) {
    const { live } = sampleActorRig({ ...sheets, assembly: selected }, cell,
      { ...pose, aimAngle: i * Math.PI / 4 }, { x: 0, y: 0 }, 1);
    assert(live.layers.some(l => l.source === texture && l.name === 'body'));
    assert.equal(live.layers.find(l => l.name === 'head').source, assembly.bases.male.source);
  }
});
}

test('正式配方逐人指定脸发，八向走跑有脸，露娜卸帽保留独立披肩和长袜', () => {
  assert.deepEqual(data('actors/cast.json'), JSON.parse(readFileSync('art-source/characters/cast.json')));
  const pairs = new Set();
  for (const {cell} of residentLooks) {
    const recipe = assembly.cells[cell];
    const {face,hair} = recipe.slots;
    assert(face && hair && face !== 'none' && hair !== 'none', recipe.id);
    const pair = face + '/' + hair;
    assert(!pairs.has(pair), recipe.id + ' ' + pair);
    pairs.add(pair);
    for (let i = 0; i < 8; i++) for (const sprint of [false,true]) {
      const frame = {...pose, sprint, aimAngle:i * Math.PI / 4};
      const sample = lib => sampleActorRig({...sheets,assembly:lib}, +cell, frame, {x:0,y:0}, 2).live.layers;
      const layers = sample(assembly);
      assert(layers.some(l=>l.name==='head' && l.alpha>0), recipe.id);
      assert(layers.every(l=>Number.isFinite(l.x+l.y+l.scaleX+l.scaleY+l.rotation)),recipe.id);
      if (recipe.id !== 'luna') continue;
      const bare = sample(withRecipe(assembly,+cell,{...recipe,slots:{...recipe.slots,hat:'none'}}));
      assert(layers.some(l=>l.name==='hat') && !bare.some(l=>l.name==='hat'));
      assert(bare.some(l=>l.name==='cape') && bare.some(l=>l.name==='neck'));
      assert(bare.some(l=>l.name==='near' && l.source===assembly.items.down.socks.luna.near.source));
    }
  }
});
