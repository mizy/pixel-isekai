import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { createExploration } = (await runnerImport(resolve('src/application/sessions/exploration.ts'), { configFile: false })).module;
const { createInventory } = await load('inventory');
const { createWorldQuery } = await load('world');
const { defaultSave, normalizeSave } = await load('saves');
const { FOREST_TRAIL_POINTS, POI_BY_ID, TILE, forestTrailClue } = await load('data');
const stele = 'stele_forest', chest = 'chest_forest';

test('林间旧土路从官道和断碑真实相连到宝箱，完整道路半径可通行，未挪动POI', () => {
  const world = createWorldQuery();
  const center = tile => (tile + .5) * TILE;
  for (const id of [stele, chest]) {
    const p = POI_BY_ID[id];
    const object = world.objectInteractables.find(o => o.id === 'poi_' + id);
    assert.deepEqual([object.x, object.y], [center(p.tx), center(p.tz)]);
    assert.ok(FOREST_TRAIL_POINTS.some(q => q.tx === p.tx && q.tz === p.tz));
  }
  assert.equal(FOREST_TRAIL_POINTS[0].tz, 162);
  for (let i=1; i<FOREST_TRAIL_POINTS.length; i++) {
    const a=FOREST_TRAIL_POINTS[i-1], b=FOREST_TRAIL_POINTS[i];
    assert.ok(a.tx===b.tx || a.tz===b.tz);
    for (let z=Math.min(a.tz,b.tz);z<=Math.max(a.tz,b.tz)+1;z++) for (let x=Math.min(a.tx,b.tx);x<=Math.max(a.tx,b.tx)+1;x++) {
      assert.equal(world.tileKindAt(x,z),'dirt',`trail ground ${x},${z}`);
      assert.equal(world.circleBlocked(center(x),center(z),6),false,`trail obstruction ${x},${z}`);
    }
    const length=Math.hypot(a.tx-b.tx,a.tz-b.tz)*TILE;
    for(let d=0;d<=length;d+=2) {
      const t=d/Math.max(1,length);
      assert.equal(world.circleBlocked(center(a.tx+(b.tx-a.tx)*t), center(a.tz+(b.tz-a.tz)*t),6),false);
    }
  }
  assert.equal(world.tileKindAt(282,170),'forest');
});

function scene(initial={}) {
  const inventory=createInventory(); inventory.grant({coin:20,ink:10});
  let pending, saves=0;
  const messages=[];
  const session={
    mode:'play',poiFound:structuredClone(initial),quest:{stage:10},flags:{epilogue:true},
    inventory,player:{hp:100,maxHp:100,mp:40,maxMp:40},heroPortrait:()=>0,absTime:()=>125,
    audio:{play(){}},addToast(){},addFloater(){},burst(){},saveNow(){saves++},
    grantReward(reward){inventory.grant(reward);return JSON.stringify(reward)},
    say(name,portrait,lines,done){session.mode='dialogue';messages.push({name,lines});pending=done},
  };
  Object.assign(session,createExploration(session));
  return {
    session,inventory,messages,saves:()=>saves,
    read(id){ return session.poiFound[id] },
    finish(done=true){session.mode='play';const cb=pending;pending=null;if(done)cb?.();return cb},
    visit(id){session.handlePoi(id);const text=messages.at(-1).lines.join('');this.finish();return text},
  };
}
test('先读断碑再开箱：沿旧路可自主发现，第一次旧奖各结算一次，无额外数值', () => {
  const f=scene();
  f.session.handlePoi(stele);
  assert.match(f.messages.at(-1).lines.join(''), /旧土路南行/);
  assert.equal(f.read(chest),undefined,'reading clue must not discover the chest');
  f.finish(false);
  assert.equal(f.read(stele).opened,false);
  assert.equal(f.inventory.read().ink,10);
  assert.match(f.visit(stele),/老树根下/);
  assert.deepEqual([f.inventory.read().coin,f.inventory.read().ink],[20,12]);
  assert.match(f.visit(chest),/与断碑脚下一样的墨滴/);
  assert.deepEqual([f.inventory.read().coin,f.inventory.read().ink],[26,15]);
  assert.match(f.visit(stele),/归路/);
  assert.match(f.visit(chest),/守夜人/);
  assert.deepEqual([f.inventory.read().coin,f.inventory.read().ink],[26,15]);
  assert.equal(f.saves(),2);
});
test('先开箱再读碑：同一故事拼合，无强制顺序、重复奖或存档版本改动', () => {
  const f=scene();
  assert.match(f.visit(chest),/断碑和一滴墨/);
  assert.equal(f.read(stele),undefined);
  assert.match(f.visit(stele),/箱底的油纸/);
  assert.deepEqual([f.inventory.read().coin,f.inventory.read().ink],[26,15]);
  const save=defaultSave();save.discoveries=f.session.poiFound;
  const round=normalizeSave(JSON.parse(JSON.stringify(save)));
  const old=scene(round.discoveries);
  assert.match(old.visit(stele),/归路/);
  assert.match(old.visit(chest),/守夜人/);
  assert.deepEqual([old.inventory.read().coin,old.inventory.read().ink],[20,10]);
  assert.equal(old.saves(),0);
  assert.deepEqual(Object.keys(round.discoveries[stele]).sort(),['found','opened','usedAbs']);
  assert.equal(forestTrailClue('stele_west',true,true),null);
});
