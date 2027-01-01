import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadImage } from '@napi-rs/canvas';
import { bindToBase } from '../../.agents/skills/pixel-character-factory/scripts/wardrobe-bind.js';
import { validLook } from '../../.agents/skills/pixel-character-factory/scripts/wardrobe-looks.js';
import { frontStride } from '../../.agents/skills/pixel-character-factory/scripts/shoulders.mjs';
import { load } from '../../tools/workbench/frames.mjs';

const { maleWardrobeAssets: files } = await load('assets');
const read = (file) => JSON.parse(readFileSync('public/assets/' + file));
const { readBody } = await import('../../.agents/skills/pixel-character-factory/scripts/read-body.mjs');
const pack = readBody('male'),
  gear = JSON.parse(readFileSync('art-source/characters/roland/roland-gear.json'));
test('男性素体五向与罗兰护甲共用挂点，角色没有依赖预览目录', async () => {
  assert.equal(pack.body, 'male');
  assert.equal(gear.body, pack.body);
  assert.equal(gear.id, 'roland');
  const [atlas, texture] = await Promise.all([
    loadImage('public/assets/' + files.texture),
    loadImage('art-source/characters/roland/roland-gear.webp'),
  ]);
  const bounds = ([x, y, w, h], im) =>
    assert(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= im.width && y + h <= im.height);
  assert.deepEqual(Object.keys(pack.views), ['down', 'se', 'right', 'ne', 'up']);
  for (const [dir, v] of Object.entries(pack.views)) {
    for (const layer of v.layers) bounds(layer.uv, atlas);
    for (const [slot, part] of Object.entries(gear.slots)) {
      const links = bindToBase(v, dir, slot, part.views[dir], texture);
      for (const [name, link] of Object.entries(links)) {
        assert(v.layers.some((l) => l.id === name));
        assert(link.box.every(Number.isFinite));
        bounds(link.uv, texture);
      }
    }
    for (const id of ['idle', 'run', 'jump', 'attack']) assert(v.frames[id].length);
    for (const frame of Object.values(v.frames).flat()) {
      assert.equal(frame.length, v.layers.length);
      for (const row of frame) assert(v.layers[row[0]] && row.every(Number.isFinite));
    }
  }
  const v = pack.views.down;
  const stride = { parts: v.layers, clips: { 'down-walk': v.frames.walk, 'down-run': v.frames.run } };
  frontStride(stride);
  const bad = structuredClone(stride);
  bad.clips['down-run'][1].find((r) => v.layers[r[0]].id === 'nearArm')[1] += 10;
  assert.throws(() => frontStride(bad), /肩点/);
});
test('头部组合和独立发型互斥，不能载入未知装备', () => {
  const options = { head: { 'hd-roland': '罗兰' }, hair: { navy: '深蓝短发' } };
  assert(validLook({ head: 'none', hair: 'navy' }, options));
  assert(!validLook({ head: 'hd-roland', hair: 'navy' }, options));
  assert(!validLook({ head: 'missing' }, options));
});

test('正式角色配置按身份隔离，五方向七槽齐备，拒绝错位、缺件与错误体型', async () => {
  const { loadAssembly, withRecipe, assemblySlots } = await load('assets');
  const lib = await loadAssembly((file) => readFileSync('public/assets/' + file), read);
  assert.equal(Object.keys(lib.cells).length, 24);
  assert.equal(assemblySlots.length, 7);
  const row = lib.cast.roland;
  const next = withRecipe(lib, 3, { ...row, slots: { ...row.slots, hat: 'none' } });
  assert.equal(next.cells[3].slots.hat, 'none');
  assert.equal(lib.cells[3].slots.hat, 'roland');
  assert.equal(next.cells[2], lib.cells[2]);
  for (const invalid of [
    { body: 'female' },
    { id: 'mira' },
    { slots: { hat: 'missing' } },
    { slots: { head: 'roland' } },
  ])
    assert.throws(() => withRecipe(lib, 3, { ...row, ...invalid }));
  for (const dir of ['down', 'se', 'right', 'ne', 'up']) {
    for (const slot of ['hat', 'coat', 'skirt', 'socks', 'shoes']) {
      assert(Object.keys(lib.items[dir][slot].roland).length > 0);
    }
    assert.deepEqual(
      lib.bases.male.views[dir].layers.map((l) => l.id).sort(),
      lib.bases.female.views[dir].layers.map((l) => l.id).sort(),
    );
  }
});

test('独立部件图集五向入库、按页取图，拦截缺向、重复和越界', async (t) => {
  const { importAtoms } = await import('../../.agents/skills/pixel-character-factory/scripts/atom-packs.mjs');
  const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { createCanvas } = await import('@napi-rs/canvas');
  const { loadAssembly } = await load('assets');
  const dir = mkdtempSync(tmpdir() + '/atoms-');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const c = createCanvas(8, 8);
  c.getContext('2d').fillRect(0, 0, 4, 4);
  mkdirSync(dir+'/hats');
  writeFileSync(dir + '/hats/sample.png', c.toBuffer('image/png'));
  const item = { id: 'sample', name: '测试帽', slot: 'hat', views: {} };
  for (const d of ['down', 'se', 'right', 'ne', 'up'])
    item.views[d] = { head: { uv: [0, 0, 4, 4], box: [-2, -3, 4, 4] } };
  const build = async (rows) => {
    const kit = read('actors/catalog.json');
    writeFileSync(dir + '/hats/sample.json', JSON.stringify(rows));
    const pages = await importAtoms(dir, kit, {});
    kit.pages = [...kit.pages, ...pages.keys()];
    return loadAssembly(
      (path) => ({ path }),
      (path) => (path.endsWith('catalog.json') ? kit : read(path)),
    );
  };
  const batch=await build(Array.from({length:100},(_,i)=>({...item,id:'hat-'+i})));
  await batch.prepare({hat:'hat-99'});
  assert.equal(batch.items.up.hat['hat-99'].head.source.path,'actors/parts/hat-sample.webp');
  assert.equal(batch.items.down.hat['hat-0'].head.source,batch.items.up.hat['hat-99'].head.source);
  const lib = await build([item]);
  assert.equal(lib.items.down.hat.sample.head.source, undefined);
  await lib.prepare({ hat: 'sample' });
  assert.equal(lib.items.down.hat.sample.head.source.path, 'actors/parts/hat-sample.webp');
  await assert.rejects(build([item, item]), /重名/);
  await assert.rejects(build([{ ...item, views: {} }]), /五向/);
  const shoes = {
    ...item,
    slot: 'shoes',
    views: Object.fromEntries(
      Object.keys(item.views).map((d) => [d, { nearBoot: item.views[d].head, farBoot: item.views[d].head }]),
    ),
  };
  await assert.rejects(build([shoes]), /分类不匹配/);
  mkdirSync(dir+'/shoes');
  writeFileSync(dir+'/shoes/pair.png',c.toBuffer('image/png'));
  writeFileSync(dir+'/shoes/pair.json',JSON.stringify([shoes]));
  await assert.rejects(build([item]), /挂点不兼容/);
  rmSync(dir+'/shoes',{recursive:true});
  item.views.ne.head.uv = [7, 0, 4, 4];
  await assert.rejects(build([item]), /越界/);
  item.views.ne.head.uv = [4, 4, 4, 4];
  await assert.rejects(build([item]), /空图/);
});

test('共享装备页按需加载，去重、卸下与缺图不污染默认搭配', async () => {
  const { loadAssembly, equippedSlots } = await load('assets');
  const calls = [];
  const lib = await loadAssembly((path) => {
    calls.push(path);
    return path.endsWith('gear-mage-coat.webp') ? null : { path };
  }, read);
  assert(!calls.some((p) => p.includes('gear-')));
  const before = structuredClone(lib.cast);
  const ids = ['moon-coat', 'mage-trousers'];
  assert.deepEqual(equippedSlots(lib, ids), {});
  await Promise.all([...ids, ...ids].map((id) => lib.prepare(lib.gear[id])));
  assert.equal(calls.filter((p) => p.includes('gear-')).length, 2);
  assert.deepEqual(equippedSlots(lib, ids), { coat: 'moon-coat', socks: 'mage-trousers', shoes: 'none' });
  assert.deepEqual(equippedSlots(lib, []), {});
  assert.deepEqual(equippedSlots(lib, ['missing', '__proto__']), {});
  await lib.prepare(lib.gear['mage-coat']);
  assert.deepEqual(equippedSlots(lib, ['mage-coat']), {});
  assert.deepEqual(lib.missing, ['page/gear-mage-coat']);
  assert.deepEqual(lib.cast, before);
});

test('MZ 五向单动作资产可独立发现，拒绝缺向和逆序关键帧', async (t) => {
  const { motionAssets } = await import('../../.agents/skills/pixel-character-factory/scripts/motion-assets.mjs');
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(tmpdir() + '/motion-');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const views = JSON.parse(readFileSync('art-source/animation/locomotion/female/idle.json'));
  const directions = Object.keys(views);
  const build = () => {
    writeFileSync(dir + '/new-gesture.json', JSON.stringify(views));
    return motionAssets(dir, directions);
  };
  assert.deepEqual(build().se['new-gesture'], views.se);
  views.se.tracks['hip.x'] = [
    [40, 2],
    [0, 0],
  ];
  assert.throws(build, /new-gesture/);
  delete views.ne;
  assert.throws(build, /方向不完整/);
});

test('正式角色与角色源一致，轨道按目录发现，同骨架同名冲突失败',async t=>{
  const {motionAssets}=await import('../../.agents/skills/pixel-character-factory/scripts/motion-assets.mjs');
  const {mkdirSync,mkdtempSync,rmSync,writeFileSync,existsSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const json=path=>JSON.parse(readFileSync(path));
  assert.deepEqual(json('art-source/characters/cast.json'),read('actors/cast.json'));
  assert.deepEqual(json('art-source/equipment/appearances.json'),read('actors/catalog.json').gear);
  assert(!existsSync('art-source/hd-pair'));
  const tmp=mkdtempSync(tmpdir()+'/shared-motions-');
  t.after(()=>rmSync(tmp,{recursive:true,force:true}));
  const source=json('art-source/animation/locomotion/female/idle.json');
  for(const category of ['life','locomotion','combat'])mkdirSync(tmp+'/'+category+'/female',{recursive:true});
  const loadClips=()=>motionAssets(tmp,Object.keys(source),'female');
  writeFileSync(tmp+'/life/female/new-wave.json',JSON.stringify(source));
  assert.deepEqual(loadClips().down['new-wave'],source.down);
  writeFileSync(tmp+'/combat/female/new-wave.json',JSON.stringify(source));
  assert.throws(loadClips,/重复动作/);
});

test('武器按握法继承，工厂和角色系统读取同一组已编译轨道',async()=>{
  const {WEAPONS,weaponPose,weaponBase}=await load('data');
  const {weaponTrack}=await load('assets');
  for(const weapon of WEAPONS)assert.deepEqual(weaponPose(weapon.id),weaponPose(weaponBase(weapon.id)));
  assert.equal(weaponPose('gale_dualblade').grip,'paired');
  assert.equal(weaponPose('iron_sword').grip,'single');
  const samples=weaponTrack('single/base',0,'down');
  assert.equal(samples.length,21);
  samples[0].length=0;
  assert(weaponTrack('single/base',0,'down')[0].length>0);
  assert.throws(()=>weaponTrack('invalid',0,'down'),/未登记/);
});
