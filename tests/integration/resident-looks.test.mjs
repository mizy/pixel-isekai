import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { load } from '../../tools/workbench/frames.mjs';

const { bodyProfile, bindHero, bindResidentLibrary, loadAssembly, withRecipe, residentLooks, residentCell } =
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
      for (const name of ['neck', 'nearSleeve', 'nearForearm', 'torso', 'pelvis', 'nearShorts', 'farShorts']) {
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
  assert.deepEqual(recipe.proportions, { scale: 0.98, head: 0.94, stance: 0.6, bodyWidth: 1.08 });
  for (const bad of [{ scale: 0 }, { head: NaN }, { stance: -1 }, { bodyWidth: 0 }]) {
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
        const onHead = ['head', 'hair', 'hat', 'hairBack'].includes(l.name);
        const factor = recipe.proportions.scale * (onHead ? recipe.proportions.head : 1);
        assert(Math.abs(l.scaleX / base[i].scaleX - factor * (onHead ? 1 : recipe.proportions.bodyWidth)) < 1e-6);
        assert(Math.abs(l.scaleY / base[i].scaleY - factor) < 1e-6);
        assert(Math.abs(l.y - 200 - (base[i].y - 200) * recipe.proportions.scale) < 1e-6);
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
      if ([0, 1, 3, 4].includes(i)) {
        const tail = layers.findIndex(l => l.name === 'hairBack');
        assert(tail >= 0 && tail < layers.findIndex(l => l.name === 'nearArm'), '侧发应在近臂后');
      }
      const bare = sample(withRecipe(assembly,+cell,{...recipe,slots:{...recipe.slots,hat:'none'}}));
      assert(layers.some(l=>l.name==='hat') && !bare.some(l=>l.name==='hat'));
      assert(bare.some(l=>l.name==='cape') && bare.some(l=>l.name==='neck'));
      assert(bare.some(l=>l.name==='near' && l.source===assembly.items.down.socks.luna.near.source));
    }
  }
});
test('露娜正面跑步时手肘靠近肩线，左右前臂轮流前摆且不横在腰间', () => {
  const cell = residentLooks.find(r => r.actorId === 'luna').cell;
  const swings = {near: [], far: []};
  for (let i = 0; i < 48; i++) {
    const frame = {...pose, sprint: true, stride: i / 48, time: i / 48};
    const {live} = sampleActorRig(sheets, cell, frame, {x:0,y:0}, 6);
    const layer = id => live.layers.find(l => l.name === id);
    for (const side of ['near','far']) {
      const shoulder = layer(side+'Arm'), elbow = layer(side+'Hand');
      const dx = Math.abs(elbow.x - shoulder.x);
      assert(dx < .2 * Math.hypot(dx, elbow.y - shoulder.y), side+' 肘外张 '+i);
      const angle = elbow.rotation * 180 / Math.PI;
      assert(Math.abs(angle) < 68, side+' 前臂横摆 '+i);
      swings[side].push(Math.abs(angle));
    }
  }
  for (const [side, other] of [['near','far'],['far','near']]) {
    const peak = Math.max(...swings[side]);
    assert(peak > 35 && swings[other][swings[side].indexOf(peak)] < 20, side+' 摆臂相位');
  }
});

test('全员正面按裸头量比例、脸部中轴与眼位，帽发不遮瞳孔中心', async () => {
  const { drawSkin } = await load('animation');
  const { faceExpressions } = await load('assets');
  const g = createCanvas(260, 540).getContext('2d');
  const origin = { x: 130, y: 520 };
  const hero = await image('web/dawn-hero.webp');
  const actorSheets = { ...sheets, hero, skill: hero, skins: [...skins] };
  const prior = globalThis.document;
  try {
    globalThis.document = {createElement: () => createCanvas(1, 1)};
    actorSheets.skins[0] = bindHero(hero);
  } finally {
    if (prior === undefined) delete globalThis.document;
    else globalThis.document = prior;
  }
  function inspect(rig, recipe) {
    const h = rig.layers.find(l => l.name === 'head');
    const { face, hair, hat } = recipe.slots;
    const key = h.binding ? 'binding:' + h.binding :
      face === hair && face === hat ? 'fitted:' + face : 'face:' + face;
    const [, , left, right, line] = faceExpressions.parts[key];
    const p = h.part;
    const eyes = [left, right].map(x => h.x + (x*p.width/200 - p.pivotX)*h.scaleX);
    const eyeY = h.y + (line*p.height/200 - p.pivotY)*h.scaleY;
    function pixels(layers) {
      g.clearRect(0, 0, 260, 540);
      drawSkin(g, { ...rig, layers });
      return g.getImageData(0, 0, 260, 540).data;
    }
    const head = pixels([h]);
    const over = pixels(rig.layers.slice(rig.layers.indexOf(h)+1));
    let l=260, r=-1, top=540, bottom=-1, exposed=0, center=0;
    for (let k=3; k<head.length; k+=4) {
      if (head[k]<128) continue;
      const x=(k>>2)%260, y=Math.floor(k/1040);
      l=Math.min(l,x); r=Math.max(r,x);
      top=Math.min(top,y); bottom=Math.max(bottom,y);
      if (over[k]<128) { exposed++; center+=x; }
    }
    const height=bottom-top+1, width=r-l+1;
    const target = recipe.id === 'luna' ? 3.75 : recipe.body === 'child' ? 2.75 :
      bodyProfile(recipe.body).displayHeads ?? 3.5;
    assert(Math.abs((origin.y-top)/height-target)<.15, recipe.id+' 头身比');
    if (recipe.body !== 'child') assert((origin.y-top)/height >= 3 && (origin.y-top)/height <= 4, recipe.id);
    assert(width/height>.8 && width/height<1.22, recipe.id+' 脸宽');
    assert(Math.abs((l+r)/2-origin.x)<.05*width && Math.abs(center/exposed-origin.x)<.08*width,
      recipe.id+' 脸部偏移');
    assert(Math.abs(bottom-h.y)<.06*height, recipe.id+' 下巴偏移');
    assert((eyeY-top)/height>.45 && (eyeY-top)/height<.72, recipe.id+' 眼线');
    for (const cx of eyes) for (let x=Math.round(cx)-3; x<=Math.round(cx)+3; x++)
      for (let y=Math.round(eyeY)-2; y<=Math.round(eyeY)+2; y++) {
        const k=(y*260+x)*4+3;
        assert(head[k]>=128 && over[k]<128, recipe.id+' 眼部遮挡');
      }
  }
  for (const [cell, recipe] of Object.entries(assembly.cells)) {
    const { live } = sampleActorRig(actorSheets, +cell, {...pose, moving:false, time:0}, origin, 14);
    inspect(live, recipe);
    if (recipe.id !== 'lily') continue;
    const alter = fn => ({ ...live, layers: live.layers.map(l => l.name === 'head' ? fn(l) : l) });
    assert.throws(() => inspect(alter(l=>({...l,x:l.x+18})), recipe), /脸部偏移/);
    assert.throws(() => inspect(alter(l=>({...l,scaleX:l.scaleX*1.5})), recipe), /脸宽/);
  }
  const pairs = Object.keys(assembly.catalog.face).filter(id => id.startsWith('zip-'));
  assert.equal(pairs.length, 5);
  for (const face of pairs) {
    const host = face === 'zip-portal-keeper-face' ? 'bain' : 'lily';
    const cell = +Object.keys(assembly.cells).find(k => assembly.cells[k].id === host);
    const recipe = assembly.cells[cell];
    const slots = { ...recipe.slots, face, hair: face.replace(/-face$/, '-hair'), hat: 'none' };
    const lib = withRecipe(assembly, cell, { ...recipe, slots });
    const { live } = sampleActorRig({ ...actorSheets, assembly: lib }, cell, { ...pose, moving: false, time: 0 }, origin, 14);
    inspect(live, { ...recipe, id: face, slots });
  }
});

test('五种素体逐脸替换时锁定头高和下巴，不改变腰线或腿部挂点', async () => {
  // Lazy candidate textures must be loaded before measuring replacement heads.
  await Promise.all(Object.keys(assembly.catalog.face).map(face => assembly.prepare({ face })));
  for (const face of Object.keys(assembly.catalog.face)) assert(assembly.ready(assembly.items.down.face[face].head), face);
  for (const id of ['mira', 'roland', 'geln', 'rosa', 'town_child']) {
    const cell = +Object.keys(assembly.cells).find(k => assembly.cells[k].id === id);
    const recipe = assembly.cells[cell];
    const sample = (lib, slots) => {
      const next = withRecipe(lib, cell, { ...recipe, slots });
      const { layers } = sampleActorRig({ ...sheets, assembly: next }, cell, pose, { x: 0, y: 0 }, 14).live;
      const head = layers.find(l => l.name === 'head');
      return {
        lib: next,
        height: head.part.height * head.scaleY,
        chin: head.y + (head.part.height - head.part.pivotY) * head.scaleY,
        waist: layers.filter(l => /^(body|torso|near|far|skirt\d*)$/.test(l.name))
          .map(l => [l.name, l.x, l.y, l.scaleX, l.scaleY, l.rotation]),
      };
    };
    for (const slots of [{}, recipe.slots]) {
      const ref = sample(assembly, slots);
      assert(ref.waist.length > 0);
      let lib = ref.lib;
      for (const face of Object.keys(assembly.catalog.face)) {
        const actual = sample(lib, { ...slots, face });
        lib = actual.lib;
        assert(Math.abs(actual.height - ref.height) < 0.1, id + '/' + face + ' 头高');
        assert(Math.abs(actual.chin - ref.chin) < 0.1, id + '/' + face + ' 下巴');
        assert.deepEqual(actual.waist, ref.waist, id + '/' + face);
      }
    }
  }
});

test('五套斜前脸发在跑动时露出双瞳与嘴角，银发盖住远侧耳朵', () => {
  const points = { // SE face UV normalized to 200 × 220.
    'tavern-singer': [100, 171, 120, 123, 153, 176],
    'tower-scribe': [74, 152, 119, 98, 129, 176],
    'market-perfumer': [122, 178, 121, 142, 169, 174],
    'forest-scout': [102, 170, 118, 120, 155, 175],
    'portal-keeper': [105, 174, 112, 117, 158, 174],
  };
  const g = createCanvas(200, 220).getContext('2d');
  for (const [id, [left, right, eyes, from, to, mouth]] of Object.entries(points)) {
    const host = id === 'portal-keeper' ? 'bain' : 'lily';
    const cell = +Object.keys(assembly.cells).find(k => assembly.cells[k].id === host);
    const row = assembly.cells[cell];
    const slots = { ...row.slots, face: 'zip-' + id + '-face', hair: 'zip-' + id + '-hair', hat: 'none' };
    const lib = withRecipe(assembly, cell, { ...row, slots });
    const frame = { ...pose, sprint: true, dir: 'right', aimAngle: Math.PI / 4 };
    const { live } = sampleActorRig({ ...sheets, assembly: lib }, cell, frame, { x: 0, y: 0 }, 14);
    const [head, hair] = ['head', 'hair'].map(name => live.layers.find(l => l.name === name));
    const back = live.layers.find(l => l.name === 'hairBack');
    assert(back && live.layers.indexOf(back) < live.layers.indexOf(head));
    assert(live.layers.indexOf(head) < live.layers.indexOf(hair));
    assert.deepEqual([back.x, back.y, back.rotation], [head.x, head.y, head.rotation]);
    assert.equal(head.source, assembly.items.se.face[slots.face].head.source);
    assert.deepEqual([hair.x, hair.y, hair.rotation], [head.x, head.y, head.rotation]);
    const p = head.part, h = hair.part;
    const x = hair.scaleX / head.scaleX, y = hair.scaleY / head.scaleY;
    g.clearRect(0, 0, 200, 220);
    g.drawImage(hair.source, h.x, h.y, h.width, h.height,
      (p.pivotX - h.pivotX * x) * 200 / p.width, (p.pivotY - h.pivotY * y) * 220 / p.height,
      h.width * x * 200 / p.width, h.height * y * 220 / p.height);
    const alpha = (u, v) => g.getImageData(u, v, 1, 1).data[3];
    for (const u of [left, right]) assert(alpha(u, eyes) < 128, id + ' 遮瞳');
    for (let u = from; u <= to; u++) assert(alpha(u, mouth) < 128, id + ' 遮嘴');
    if (id === 'tavern-singer')
      for (let v = mouth - 4; v <= mouth + 24; v++)
        for (let u = 145; u <= 158; u++) assert(alpha(u, v) < 128, '发丝穿过嘴角或下巴');
    if (id === 'tower-scribe') assert(alpha(188, 128) >= 128, '远侧耳朵外露');
  }
});
