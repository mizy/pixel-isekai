import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfigFromFile, runnerImport } from 'vite';
import { FAKE_ASSETS, playerAt, monster, queryOf, snapshotOf } from './visual-fixtures.mjs';
import { validateCreature } from '../../scripts/art-factory/creatures.mjs';
import { digest } from '../../scripts/art-factory/checks.mjs';

const ports = (await runnerImport(resolve('tests/integration/creature-ports.ts'), { configFile: false }))
  .module;
// The Node runner does not inline the production Vite define for optional sheets.
const { config } = await loadConfigFromFile({ command: 'build', mode: 'production' });
const registry = JSON.parse(readFileSync('src/assets/atlases/creatures.json'));
test('every registered rig has a valid hierarchy and matches the staged texture bytes', () => {
  for (const [kind, entry] of Object.entries(registry)) {
    validateCreature(entry.rig);
    assert.equal(digest(readFileSync('public/assets/monsters/rigs/' + entry.file)), entry.hash, kind);
  }
});

async function load(t, bad) {
  for (const [key, value] of Object.entries({
    __FIELD_BOSS_SHEETS__: JSON.parse(config.define.__FIELD_BOSS_SHEETS__),
    document: { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) },
    Image: function () {
      return {
        removeAttribute() {},
        set src(path) {
          this.url = path;
          if (path.endsWith('dawn-hero.webp')) return this.onerror();
          if (path.includes('/rigs/')) {
            const bytes = readFileSync('public/assets/monsters/rigs/' + path.split('/').pop());
            this.naturalWidth = path.includes(bad) ? 1 : bytes.readUInt32BE(16);
            this.naturalHeight = bytes.readUInt32BE(20);
          }
          this.onload();
        },
      };
    },
  })) {
    const prev = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => (prev ? Object.defineProperty(globalThis, key, prev) : delete globalThis[key]));
  }
  return (await ports.loadAssets()).sprites;
}
const frame = (m, sprites) =>
  ports
    .buildWorldSceneInput(queryOf(snapshotOf([m])), { ...FAKE_ASSETS, sprites })
    .sprites.filter((s) => s.id.startsWith('monster:1'));
test('GPU and Canvas use the same mirrored live parts at contact and the overlay never redraws them', async (t) => {
  const sprites = await load(t);
  for (const kind of ['cave_bat', 'cave_scorpion'])
    for (const dir of ['down', 'up', 'left', 'right']) {
      const m = monster(1, kind, {
        dir,
        attackT: 0.1,
        targetX: dir === 'left' ? 112 : dir === 'right' ? 148 : 130,
        targetY: dir === 'down' ? 158 : dir === 'up' ? 122 : 140,
      });
      const skin = ports.creatureSkin(sprites, kind);
      assert.ok(skin);
      assert.ok(Object.isFrozen(skin.rig.views.right[0]));
      const layers = ports.creatureLayers(skin.rig, ports.creaturePose(skin.rig, m, 2.5));
      const gpu = frame(m, sprites).sort((a, b) => (a.id < b.id ? -1 : 1));
      assert.equal(gpu.length, layers.length);
      const images = [];
      const ctx = { drawImage: (...args) => images.push(args) };
      for (const k of ['translate', 'rotate', 'scale', 'fillRect', 'save', 'restore']) ctx[k] = () => {};
      const opts = { camX: 0, camY: 0, time: 2.5 };
      ports.paintMonsterAction(ctx, null, m, opts);
      assert.equal(images.length, 0);
      ports.paintMonsterAction(ctx, sprites, m, opts);
      assert.equal(images.length, layers.length);
      layers.forEach((n, i) => {
        const p = gpu[i];
        assert.equal(p.texture.source, skin.image);
        assert.deepEqual(images[i].slice(0, 3), [skin.image, n.part.x, n.part.y]);
        assert.deepEqual(
          [p.x, p.y, p.rotation, p.mirrorX, p.sortY],
          [m.x + n.x, m.y + n.y, n.rotation, n.mirrorX, m.y],
        );
      });
    }
});
test('a truncated sheet falls back locally without disabling other rigs', async (t) => {
  const sprites = await load(t, 'cave_bat');
  assert.equal(ports.creatureSkin(sprites, 'cave_bat'), undefined);
  assert.equal(frame(monster(1, 'cave_bat'), sprites)[0].texture.source, sprites.cave_bat);
  assert.ok(frame(monster(1, 'cave_scorpion'), sprites).length > 1);
});
// Higher-rank actors share a base species. A new base rig must never replace
// their own rig or the legacy sheet they use until it becomes available.
for (const broken of [undefined, 'forest_wolf', 'slime', 'goblin', 'broken_thread_knight', 'bandit_leader']) {
  test('同屏普通怪、精英与首领按独立身份选图，Canvas 与 GPU 一致 · ' + (broken ?? '完整'), async (t) => {
    const sprites = await load(t, broken && '/rigs/' + broken + '-');
    const basic = ['forest_wolf', 'slime', 'goblin'];
    const roster = [
      ...basic.map(kind => [kind, {}, kind]),
      ['forest_wolf', { elite: true, name: '裂爪灰狼' }, 'rift_claw_wolf'],
      ['forest_wolf', { elite: true, name: '未登记精英' }, undefined],
      ['goblin', { elite: true, name: '山贼头目' }, 'bandit_leader'],
      ['goblin', { elite: true, name: '森林巨哥布林' }, 'forest_giant_goblin'],
      ['goblin', { elite: true, name: '残线守卫' }, 'valley_guard'],
      ['forest_wolf', { elite: true, wolfKing: true }, 'wolf_king', 'wolf_king'],
      ...['slime_king', 'moon_water_demon'].map(id => ['slime', { elite: true, fieldBoss: id }, id, id]),
      ...['stone_guardian', 'broken_thread_knight', 'faceless_puppet', 'chroma_devourer', 'unfinished_self']
        .map(id => ['goblin', { elite: true, fieldBoss: id }, id, id]),
    ].map(([kind, flags, identity, fallback = kind], i) => [
      monster(i + 1, kind, { ...flags, x: 50 + (i % 4) * 100, y: 50 + Math.floor(i / 4) * 60 }),
      identity, fallback,
    ]);
    const snapshot = snapshotOf(roster.map(([m]) => m));
    const gpu = ports.buildWorldSceneInput(queryOf(snapshot), { ...FAKE_ASSETS, sprites }).sprites;
    for (const [m, identity, fallback] of roster) {
      const id = 'monster:' + m.id;
      assert.equal(snapshot.actors.find(a => a.id === id).creature, identity);
      const skin = identity && ports.creatureSkin(sprites, identity);
      const registered = basic.includes(identity) || Object.hasOwn(registry, identity);
      assert.equal(!!skin, identity !== broken && registered, id);
      const image = skin ? skin.image : sprites[fallback];
      const expectedFile = skin ? 'rigs/' + registry[identity].file : fallback + '.png';
      assert.ok(image?.url.endsWith('/monsters/' + expectedFile), id);
      const parts = gpu.filter(p => p.id === id || p.id.startsWith(id + ':'));
      const layers = skin ? registry[identity].rig.views.down.filter(b => b.part).length : 1;
      assert.equal(parts.length, layers, id);
      assert.ok(parts.every(p => p.texture.source === image), id);
      const drawn = [];
      const ctx = { drawImage: img => drawn.push(img) };
      for (const k of ['translate', 'rotate', 'scale', 'fillRect', 'save', 'restore']) ctx[k] = () => {};
      ports.paintMonsterAction(ctx, sprites, m, { camX: 0, camY: 0, time: 2.5 });
      assert.equal(drawn.length, parts.length, id);
      assert.ok(drawn.every(src => src === image), id);
    }
  });
}

test('骑士第 57 步断刃与锁定直刺同向，左右镜像只做一次，握柄和收招不漂移', async (t) => {
  const sprites = await load(t);
  const skin = ports.creatureSkin(sprites, 'broken_thread_knight');
  assert.ok(skin);
  const rig = skin.rig;
  const close = (a, b) => assert.ok(Math.abs(a-b)<1e-9, a+' ≠ '+b);
  for (const [dx,dy] of [[0,80],[0,-80],[80,0],[-80,0],[37,-34],[-37,-34],[40,40],[-40,40],
    [32,40],[-32,40],[41,40],[-41,40],[40,-40],[-40,-40],[-80,-1],[-80,1]]) {
    const dir = Math.abs(dx)>Math.abs(dy) ? (dx<0?'left':'right') : dy<0?'up':'down';
    const m = monster(1,'goblin',{dir,elite:true,fieldBoss:'broken_thread_knight',
      targetX:130+dx,targetY:140+dy,attackT:.1});
    const pose = ports.creaturePose(rig,m,0);
    close(pose.frame,12);
    const gpu = frame(m,sprites);
    const layer = id => gpu.find(p => p.id.endsWith(':'+id));
    const blade = layer('blade'), hilt = layer('hilt'), hand = layer('RHand');
    const dist = Math.hypot(dx,dy);
    close(Math.sin(blade.rotation),dx/dist);
    close(-Math.cos(blade.rotation),dy/dist);
    close(Math.hypot(hilt.x-hand.x,hilt.y-hand.y),.05);
    close(Math.hypot(blade.x-hilt.x,blade.y-hilt.y),4.45);
    const angles = [];
    const ctx = { rotate: a => angles.push(a) };
    for (const k of ['translate','scale','drawImage','fillRect','save','restore']) ctx[k]=()=>{};
    ports.paintMonsterAction(ctx,sprites,m,{camX:0,camY:0,time:0});
    close(angles[gpu.indexOf(blade)],blade.rotation);
    for (const change of [{attackT:.4},{attackT:0,stunT:.35},{attackT:0,castT:.5}]) {
      const p = ports.creaturePose(rig,{...m,...change},0);
      assert.deepEqual(ports.creatureLayers(rig,p),ports.creatureLayers(rig,{clip:p.clip,dir,frame:p.frame}));
    }
  }
});

test('snapshot cache observes a new lock even at identical position and animation time', () => {
  const read = ports.createSnapshotReader(),
    m = monster(1, 'cave_scorpion', { targetX: 148, attackT: 0.1 });
  const source = {
    sceneId: 'world',
    tick: 1,
    time: 0,
    camera: { x: 0, y: 0 },
    viewport: { width: 480, height: 270 },
    player: playerAt(),
    npcs: [],
    monsters: [m],
    monsterId: () => 1,
    projectiles: [],
  };
  const first = read(source).actors[1];
  assert.equal(read(source).actors[1], first);
  m.targetX = 112;
  assert.equal(read(source).actors[1].lockX, -18);
  assert.equal(first.lockX, 18);
});
