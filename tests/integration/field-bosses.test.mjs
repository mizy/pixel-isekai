import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';
import { animation, assets, scenes, FAKE_ASSETS, monster, snapshotOf, queryOf } from './visual-fixtures.mjs';

const { createCpuArena } = await load('memory');
const { createMonsterRoster, spawnMonster, monsterTurn } = await load('characters');
const { FIELD_BOSSES } = await load('data');
const rng={behavior:()=>0.5,effects:()=>0.5};
const lane={moveWithCollision(p,x,y){p.x+=x;p.y+=y;}};
function setup(id,distance=24) {
  const roster=createMonsterRoster(createCpuArena(4096),1);
  const spec=FIELD_BOSSES[id];
  const m=roster.attach(spawnMonster(rng,spec.kind,0,0,'normal',{elite:true,fieldBoss:id}));
  const actions=roster.actions(m);
  const player={x:distance,y:0,invulnT:0};
  function tick(blocked=()=>false) {
    roster.advanceTimers(m,1/60,'world');
    const turn=monsterTurn(m,player,1/60,rng,blocked);
    assert.equal(actions.worldTurn(turn,lane),true);
    return turn.hit;
  }
  return {m,player,actions,roster,tick,spec};
}
for(const [id,lock,windup,inside,outside] of [
  ['moon_water_demon',24,54,[-42,-6,6,42],[-42.001,-5.999,0,5.999,42.001]],
  ['moon_water_demon',8,54,[-26,0,26],[-26.001,26.001]],
  ['slime_king',24,48,[0,36],[36.001]],
  ['stone_guardian',24,60,[18,54],[17.999,54.001]],
  ['stone_guardian',12,60,[0,30],[30.001]],
]) {
  test(id+' 锁距 '+lock+'，第九列命中一次，边界、走位、穿墙与收势',()=>{
    for(const x of [...inside,...outside,'wall']) {
      const {m,player,actions,tick,spec}=setup(id,lock);
      assert.equal(tick(),false);
      assert.equal(m.castT,spec.windup);
      player.x=x==='wall'?lock:x;
      assert.ok(actions.finishHit({dx:7,dy:0},0,lane));
      assert.equal(m.x,0);
      const columns=new Set();
      for(let f=0;f<windup+24;f++) {
        const col=animation.sampleMonsterAtlas(m.kind,m,0,id).column;
        columns.add(col);
        if(f===windup+18) assert.equal(col,9);
        else if(f<windup+18) assert.notEqual(col,9);
        const hit=tick(()=>x==='wall');
        assert.equal(hit,f+1===windup+18 && inside.includes(x));
      }
      assert.deepEqual([...columns],[10,11,12,13,6,7,8,9]);
      assert.equal(m.attackCd,spec.recovery);
      for(let f=0;f<60;f++) assert.equal(tick(),false);
      assert.equal(m.x,0);
      assert.equal(m.castT,0);
    }
  });
}
test('打断、改写和复活清除攻击，普通精英不会自动变成首领',()=>{
  for(const id of Object.keys(FIELD_BOSSES)){
    for(const kind of ['stun','rewrite','defeat']){
      const {m,actions,roster,tick,spec}=setup(id);
      tick();
      for(let f=0;f<Math.round(spec.windup*60)+4;f++)tick();
      assert.ok(m.attackT>0);
      if(kind==='stun')actions.finishHit(null,0.5,null);
      if(kind==='rewrite')actions.rewrite(0.5,true);
      if(kind==='defeat'){
        roster.defeat(m,false);
        assert.equal(roster.advanceLife(m,17,false,true).outcome,'respawned');
        assert.equal(m.hp,spec.hp);
        assert.equal(actions.rewrite(0.5,false),false);
      }
      assert.deepEqual([m.castT,m.attackT],[0,0]);
    }
  }
  assert.throws(()=>spawnMonster(rng,'slime',0,0,'normal',{fieldBoss:'stone_guardian',elite:true}));
  assert.equal(spawnMonster(rng,'slime',0,0,'normal',{elite:true}).fieldBoss,undefined);
});
test('野外首领图集独立选图，未交接时使用原图；Canvas 与 WebGPU 同一帧和脚底',()=>{
  for (const [id,spec] of Object.entries(FIELD_BOSSES)) {
    const picture={naturalWidth:1152,naturalHeight:384};
    const m=monster(8,spec.kind,{fieldBoss:id,elite:true,castT:spec.windup-0.01,dir:'right'});
    for(const loaded of [false,true]){
      const sprites={...FAKE_ASSETS.sprites,...(loaded?{[id]:picture}:{})};
      const image=loaded?picture:sprites[m.kind];
      const input=scenes.buildWorldSceneInput(queryOf(snapshotOf([m])),{...FAKE_ASSETS,sprites});
      const s=input.sprites.find(a=>a.id==='monster:8');
      assert.equal(s.texture.source,image);
      assert.equal(s.anchorY,84/96);
      assert.equal(s.texture.frame.x,10*image.naturalWidth/16);
      const calls=[];
      assets.drawMonsterSprite({drawImage(...a){calls.push(a)},fillRect(){}},sprites,m,{time:0,camX:0,camY:0});
      assert.equal(calls[0][0],image);
      assert.equal(calls[0][1],s.texture.frame.x);
      assert.deepEqual(calls[0].slice(-4),[118,112,24,32]);
    }
  }
});

test('月影水妖位于湖西，原池塘往西再向北可达，留足侧闪空间',async()=>{
  const {createWorldQuery}=await load('world');
  const world=createWorldQuery();
  const spawns=world.monsterSpawns.filter(m=>m.fieldBoss==='moon_water_demon');
  assert.deepEqual(spawns.map(m=>[m.tx,m.tz]),[[170,56]]);
  const free=(x,y)=>assert.ok(!world.circleBlocked(x,y,6),x+','+y);
  for(let x=188*16+8;x>=170*16+8;x--) free(x,68*16+8);
  for(let y=68*16+8;y>=56*16+8;y--) free(170*16+8,y);
  for(let d=-48;d<=48;d++) {
    free(170*16+8+d,56*16+8);
    free(170*16+8,56*16+8+d);
  }
});
