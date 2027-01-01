import assert from 'node:assert/strict';
import {bindResidentSkin} from '../../tools/skeleton/editor-resident.mjs';
import { test } from 'node:test';
import { readResidentSources,residentLibrary } from '../../scripts/ai-art/bake-residents.mjs';

import { bakeResidentParts, description, residentCells, residentLayers } from '../../tools/skeleton/resident-layers.mjs';
import { load } from './load.mjs';

const { bindHero } = await load('assets');
const {WEAPONS,HUNT_WEAPONS}=await load('data');
const sources = readResidentSources();
const image = { naturalWidth: 720, naturalHeight: 144 };
const views = { front: 'down', back: 'up', side: 'right' };

function canvas(t) {
  const old = globalThis.document;
  const copies = [];
  const ctx = new Proxy({
    drawImage(...args) { copies.push(args); },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    if (old) globalThis.document = old;
    else delete globalThis.document;
  });
  return copies;
}

function pixel(sheet, part, u = part.u, v = part.v) {
  const x = part.pivotX + u - part.u, y = part.pivotY + v - part.v;
  assert.ok(x >= 0 && x < part.width && y >= 0 && y < part.height);
  const i = ((part.y + y) * sheet.w + part.x + x) * 4;
  return sheet.data.subarray(i, i + 4);
}

test('resident editor coordinates and intermediate layers reproduce from local layers', () => {
  const {atlas:png}=residentLibrary(sources);
  assert.equal(png.w,288);
  const bindings = residentCells.map((cell) => {
    const { sheet, views } = bakeResidentParts(cell, sources);
    for(let y=0;y<144;y++){
      const i=((cell-2)*144+y)*png.w*4;
      assert.deepEqual(png.data.subarray(i,i+288*4),sheet.data.subarray((y*720+144)*4,(y*720+432)*4));
    }
    return [cell, views];
  });
  assert.deepEqual(residentLibrary(sources).bindings,bindings);
});

for (const cell of residentCells) {
  test('resident ' + cell + ' binds protected pixels, overlapping joints and shared blades', (t) => {
    const copies = canvas(t);
    const skin = bindResidentSkin(image, cell);
    assert.deepEqual(copies.filter(([source])=>source===image), [[image, 0, 0]]);
    const hero = bindHero({ width: 384, height: 384 });
    assert.deepEqual(skin.shadow, hero.shadow);
    const sheet = bakeResidentParts(cell,sources).sheet;
    const layers = residentLayers(cell, sources);
    for (const [name, dir] of Object.entries(views)) {
      const { head, torso, scarf, coat, near, far, weapons } = skin[name];
      assert.deepEqual(weapons, hero[name].weapons);
      assert.deepEqual([weapons.apprentice_sword.tipLength, weapons.iron_sword.tipLength,
        weapons.gale_dualblade.tipLength], [26, 30, 22]);
      assert.equal(weapons.traveler_spear.x, 720);
      assert.equal(weapons.traveler_spear.tipLength, 30);
      assert.ok(weapons.traveler_spear.y % 48 + weapons.traveler_spear.height <= 48);
      // The full arsenal shares this sheet. Slots 3 through 14 belong to the body.
      const slots = new Set(WEAPONS.map(({id}) => weapons[id].x));
      assert.equal(slots.size, WEAPONS.length);
      assert.equal(skin.sheet.width % 48, 0);
      for (let x = 0; x < skin.sheet.width; x += 48)
        assert.equal(slots.has(x), x < 144 || x >= 720);
      for (const {id} of WEAPONS) {
        const w = weapons[id];
        assert.ok(w.x >= 0 && w.x + w.width <= skin.sheet.width && w.y % 48 + w.height <= 48);
      }
      for(const id of HUNT_WEAPONS){
        const w=weapons[id];
        assert.ok(w.x>=768 && w.x+w.width<=skin.sheet.width && w.y%48+w.height<=48);
      }
      assert.equal(torso.v, description(cell).dress ? 68 : 67);
      assert.equal(coat.v, torso.v);
      assert.equal(coat.height > 20, description(cell).dress);
      const pieces = [head, torso, scarf, coat, ...Object.values(near), ...Object.values(far)];
      for (const p of pieces) {
        assert.ok(Object.isFrozen(p));
        assert.ok(p.x >= 144 && p.x + p.width <= sheet.w && p.y + p.height <= sheet.h);
        assert.ok(pixel(sheet, p)[3] > 100, JSON.stringify({ name, p }));
      }
      for (const { upper, glove, thigh, boot } of [near, far]) {
        for (const [parent, child] of [[upper, glove], [thigh, boot]]) {
          for (const dy of [-1, 0, 1]) {
            const a = pixel(sheet, parent, child.u, child.v + dy);
            assert.ok(a[3] > 100);
            assert.deepEqual(a, pixel(sheet, child, child.u, child.v + dy));
          }
        }
      }
      for (let i = 0; i < 96 * 96; i++) {
        const data = layers[dir].head.data;
        if (data[i * 4 + 3]) assert.deepEqual(pixel(sheet, head, i % 96, Math.floor(i / 96)),
          data.subarray(i * 4, i * 4 + 4));
      }
    }
    const { near, far } = skin.side;
    assert.ok(near.upper.u < far.upper.u);
    assert.notEqual(near.glove.x, far.glove.x);
    const light = pixel(sheet, near.boot), dark = pixel(sheet, far.boot);
    assert.equal(light[3], dark[3]);
    assert.ok(dark[0] < light[0]);
  });
}

test('unregistered cells, old walk sheets and failed canvas contexts fall back', (t) => {
  for (const cell of [0, 1, 16, -1, 3.5, '2', NaN]) {
    assert.equal(bindResidentSkin(image, cell), undefined);
    assert.throws(() => bakeResidentParts(cell, sources), RangeError);
  }
  for (const [naturalWidth, naturalHeight] of [[768, 288], [719, 144], [720, 143], [0, 0]]) {
    assert.equal(bindResidentSkin({ naturalWidth, naturalHeight }, 2), undefined);
  }
  canvas(t);
  globalThis.document.createElement = () => ({ getContext: () => null });
  assert.equal(bindResidentSkin(image, 6), undefined);
});

test('all bows share the three hand anchors and occupy independent atlas cells',t=>{
  canvas(t);
  const skin=bindHero({width:384,height:384});
  for(const view of Object.keys(views)){
    const parts=skin[view].weapons;
    assert.equal(new Set(Object.values(parts).map(p=>p.x)).size,WEAPONS.length);
    for(const {id,family} of WEAPONS){
      const part=parts[id];
      assert.equal(part.pivotX,7);
      assert.equal(part.pivotY,family==='bow'?24:32);
      assert.ok(part.x+part.width<=skin.sheet.width && part.tipLength>0);
    }
  }
});
