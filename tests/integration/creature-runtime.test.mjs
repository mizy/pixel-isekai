import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { FAKE_ASSETS, playerAt, monster, queryOf, snapshotOf } from './visual-fixtures.mjs';
import { validateCreature } from '../../scripts/art-factory/creatures.mjs';
import { digest } from '../../scripts/art-factory/checks.mjs';

const ports = (await runnerImport(resolve('tests/integration/creature-ports.ts'), { configFile: false }))
  .module;
const registry = JSON.parse(readFileSync('src/assets/atlases/creatures.json'));
test('every registered rig has a valid hierarchy and matches the staged texture bytes', () => {
  for (const [kind, entry] of Object.entries(registry)) {
    validateCreature(entry.rig);
    assert.equal(digest(readFileSync('public/assets/monsters/rigs/' + entry.file)), entry.hash, kind);
  }
});

async function load(t, bad) {
  for (const [key, value] of Object.entries({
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
