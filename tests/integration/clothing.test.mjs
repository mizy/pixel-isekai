import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animation, assets, scenes, FAKE_ASSETS } from './visual-fixtures.mjs';
import { load } from './load.mjs';

const { clothingLook, kitSwap } = await load('data');

test('外观只跟随已穿的衣裤，卸下不改物品或另一格', () => {
  const items = [{ slot: 1, style: '银鬃甲' }, { slot: 2, style: '星火戒' }, { slot: 3, style: '星火甲' }];
  const bag = {items, marks: 3};
  const plain = JSON.stringify(bag);
  const mixed = kitSwap(kitSwap(bag,items[0]),items[1]);
  assert.equal(clothingLook(bag), undefined);
  assert.deepEqual(clothingLook(mixed), {coat:'silver',trousers:'ember'});
  const ember = kitSwap(mixed,items[2]);
  assert.deepEqual(clothingLook(ember), {coat:'ember',trousers:'ember'});
  assert.deepEqual(clothingLook(kitSwap(ember, items[1])), {coat:'ember',trousers:undefined});
  assert.equal(JSON.stringify(bag), plain);
});

test('原图两套、四向持枪的换装只切换衣裤贴图，武器、脚点、阴影、关节不动', t => {
  const before = globalThis.document;
  t.after(() => before ? globalThis.document=before : delete globalThis.document);
  const calls = [];
  const payload = (w,h) => ({data: new Uint8ClampedArray(w*h*4)});
  const ctx = new Proxy({
    getImageData(x,y,w,h) {
      calls.push([x,y,w,h]);
      const img=payload(w,h);
      img.data.fill(72);
      return img;
    },
    createImageData: payload,
    putImageData(img,x,y) {
      calls.push([x,y]);
      for(let i=3;i<img.data.length;i+=4) assert.ok(img.data[i]===0 || img.data[i]===72);
      const colored=img.data.findIndex(v=>v!==0);
      assert.ok(colored>=0);
      assert.equal(img.data[colored+3],72);
      assert.equal(img.data[colored+2]>img.data[colored],y===156);
    },
  }, {get: (obj,key) => obj[key] ?? (() => {})});
  globalThis.document = { createElement: () => ({getContext:()=>ctx}) };
  const sheet = () => ({ width:384, height:384, complete:true });
  const hero=sheet(),royal=sheet();
  const skins=[assets.bindHero(hero),assets.bindHero(royal)];
  const actors={...FAKE_ASSETS.actors,hero,royal,skill:sheet(),royalSkill:sheet(),skins};
  for(const cell of [0,1]) for(const dir of ['up','down','left','right']) {
    const sample = clothing => animation.sampleActorRig(actors,cell,{
      dir,moving:false,phase:0,stride:0,time:.2,weapon:'traveler_spear',
      attack:-.6,strike:-.2,stage:1,clothing,
    },{x:100,y:110},scenes.WORLD_ACTOR_SCALE).live;
    const plain=sample();
    const mixed=sample({coat:'silver',trousers:'ember'});
    assert.equal(plain.sheet,mixed.sheet);
    assert.deepEqual(mixed.joints,plain.joints);
    assert.deepEqual(mixed.tip,plain.tip);
    assert.equal(mixed.shadow,plain.shadow);
    assert.ok(mixed.layers.some(l=>l.name==='torso'));
    assert.ok(mixed.layers.some(l=>l.name.endsWith('blade')));
    assert.deepEqual(mixed.layers,plain.layers.map(layer=>{
      const offset = /^(coat|torso|scarf)$|-sleeve$/.test(layer.name) ? 156 :
        /-(thigh|boot)$/.test(layer.name) ? 300 : 0;
      if(!offset)return layer;
      const part=layer.part;
      assert.ok(part.x>=144 && part.x+part.width<=720 && part.y+part.height<=144);
      return {...layer,part:{...part,y:part.y+offset}};
    }));
  }
  const bake=[[144,0,576,144],[144,156],[144,300]];
  assert.deepEqual(calls,[...bake,...bake]);
  ctx.getImageData=()=>{throw new Error('unreadable sheet')};
  assert.equal(assets.bindHero(hero).dress,undefined);
});
