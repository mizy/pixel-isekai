import {creaturePacks} from '../creature-assets.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  ['faceless_puppet',24,42,[7,24,41],[6.999,41.001]],
  ['chroma_devourer',36,60,[26,60],[25.999,60.001]],
  ['unfinished_self',24,48,[0,38],[38.001]],
  ['broken_thread_knight',24,39,[0,24,108],[-0.001,108.001]],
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

test('残线骑士锁斜线，架势只挡正面，侧面和背后全伤，剑路两边与剑尖闭合',async()=>{
  const {shellDamage}=await load('combat');
  const {knightThrust,wildContact}=await load('data');
  const {m,player,tick}=setup('broken_thread_knight',30);
  player.y=40;tick();
  assert.equal(shellDamage(m,player,11),6);
  assert.equal(shellDamage(m,{x:-4,y:3},11),11);
  assert.equal(shellDamage(m,{x:-3,y:-4},11),11);
  const ray=knightThrust(m);
  for(const along of [-.001,0,20,108,108.001])for(const lateral of [-10.001,-10,0,10,10.001]){
    assert.equal(wildContact(ray,{x:.6*along-.8*lateral,y:.8*along+.6*lateral}),
      along>=0&&along<=108&&Math.abs(lateral)<=10);
  }
  player.y=-40;
  for(let i=0;i<57;i++){assert.equal(tick(),false);assert.deepEqual(knightThrust(m),ray)}
  assert.equal(shellDamage(m,{x:30,y:40},11),11);
});

test('残线骑士普通横移安全输入的相邻固定步，直退须离开剑尖',()=>{
  function lands(start,side){
    const {player,tick}=setup('broken_thread_knight',80);
    tick();
    for(let i=1;i<=57;i++){
      if(i>=start)player[side]+=1; // controlled 60 px/s, no dash or i-frames
      const hit=tick();
      if(i===57)return hit;
      assert.equal(hit,false);
    }
  }
  assert.equal(lands(47,'y'),false);
  assert.equal(lands(48,'y'),true);
  assert.equal(lands(29,'x'),false);
  assert.equal(lands(30,'x'),true);
});

test('骑士的挡击和侧背受创复用普攻结算，取整不误判，技能不冒充，出剑步不变',async()=>{
  const {resolveMonsterHit}=await load('combat');
  const {rig}=creaturePacks().broken_thread_knight;
  for(const [source,x,y,raw,amount,cue] of [
    ['sword',3,4,11,6,'front_guard'],
    ['sword',3,4,1,1,'front_guard'],
    ['sword',-4,3,11,11,'rear_hit'],
    ['sword',-3,-4,11,11,'rear_hit'],
    ['fire',3,4,11,11],['ice',-3,-4,11,11],['skill',3,4,11,11],
  ]){
    const {m,player,tick,roster}=setup('broken_thread_knight',30);
    player.y=40;
    tick();
    const strike=resolveMonsterHit(m,{x,y},source,raw,{});
    assert.equal(strike.amount,amount);
    assert.ok(roster.damage(m,amount,{...strike.impact,collision:lane}));
    const pose=(r=rig)=>animation.creaturePose(r,m,0);
    assert.equal(m.wildReaction,cue);
    assert.equal(pose().clip,cue??'windup');
    assert.equal(pose({...rig,clips:rig.clips.filter(c=>c.id!==cue)}).clip,'windup');
    for(let n=1;n<=57;n++){
      assert.equal(tick(),n===57);
      if(n===6&&cue)assert.ok(pose().clip===cue&&pose().frame>0);
      if(n===15){
        assert.equal(m.wildReaction,undefined);
        assert.equal(m.reactionAge,undefined);
        assert.equal(pose().clip,'windup');
      }
    }
    assert.equal(pose().clip,'attack');
    assert.ok(Math.abs(pose().frame-12)<1e-9);
    assert.deepEqual([m.x,m.y,m.targetX,m.targetY],[0,0,30,40]);
  }
});

test('出剑、改写、眩晕、死亡清除骑士架势受击，失败的扣血不会创建动作',async()=>{
  const {resolveMonsterHit}=await load('combat');
  for(const exit of ['launch','rewrite','stun','defeat']){
    const {m,player,tick,roster,actions}=setup('broken_thread_knight');
    tick();
    for(let i=0;i<38;i++)tick();
    const {amount,impact}=resolveMonsterHit(m,player,'sword',10,{});
    assert.equal(roster.damage(m,NaN,{...impact,collision:lane}),null);
    assert.equal(m.wildReaction,undefined);
    assert.ok(roster.damage(m,amount,{...impact,collision:lane}));
    assert.equal(m.wildReaction,'front_guard');
    if(exit==='launch')tick();
    if(exit==='rewrite')actions.rewrite(.5,true);
    if(exit==='stun')actions.finishHit(null,.5,null);
    if(exit==='defeat')roster.defeat(m,false);
    assert.equal(m.wildReaction,undefined,exit);
    assert.equal(m.reactionAge,undefined,exit);
    if(exit==='defeat'){
      // Defeat invalidates commands immediately. The lifecycle resets cast timers on respawn.
      assert.equal(m.dead,true);
      assert.equal(roster.damage(m,amount,{...impact,collision:lane}),null);
      assert.equal(roster.advanceLife(m,17,false,true).outcome,'respawned');
      assert.equal(actions.receiveHit({...impact,guarded:true}),false);
      assert.equal(m.wildReaction,undefined);
    }
    assert.equal(m.castT,0);
    assert.equal(resolveMonsterHit(m,player,'sword',10,{}).amount,10);
  }
});

test('河谷两桥态下断剑往返与四向试战场，常规半径 5 与存档余量 6 均可走',async()=>{
  const {createValleyQuery}=await load('world');
  const {VALLEY,TILE}=await load('data');
  const point=p=>({x:(p.tx+.5)*TILE,y:(p.tz+.5)*TILE});
  const home=point(VALLEY.knight),flag=point(VALLEY.knightBanner);
  for(const repaired of [false,true]){
    const q=createValleyQuery(repaired);
    assert.equal(Math.hypot(home.x-flag.x,home.y-flag.y),80);
    for(const radius of [5,6]){
      for(let y=-148;y<=148;y+=4)for(let x=-148;x<=148;x+=4){
        if(Math.hypot(x,y)<=148)assert.equal(q.circleBlocked(home.x+x,home.y+y,radius),false);
      }
      for(let step=0;step<=160;step++){
        const t=step/160;
        assert.equal(q.circleBlocked(flag.x*t+q.destination.x*(1-t),flag.y*t+q.destination.y*(1-t),radius),false);
      }
    }
  }
});

test('守卫锁首次位置，山贼前段追踪后锁，巨哥布林范围和恢复独立',async()=>{
  const {eliteZone}=await load('data');
  for(const [name,expected,radius,cd] of [['残线守卫',12,15,1.15],['山贼头目',-12,17,1.25],['森林巨哥布林',0,34,1.85]]){
    const roster=createMonsterRoster(createCpuArena(4096),1);
    const m=roster.attach(spawnMonster(rng,'goblin',0,0,'normal',{elite:true,name,attackCd:0}));
    const actions=roster.actions(m),player={x:12,y:0,invulnT:0};
    const step=()=>{
      roster.advanceTimers(m,1/60,'world');
      const t=monsterTurn(m,player,1/60,rng,()=>false);
      assert.ok(actions.worldTurn(t,lane));return t.hit;
    };
    step();assert.ok(m.eliteWindup);
    player.x=-12;
    for(let i=0;i<30;i++)assert.ok(!step());
    assert.equal(eliteZone(m).x,expected);
    assert.equal(eliteZone(m).radius,radius);
    player.x=expected+radius+1;
    for(let i=0;i<25;i++)assert.ok(!step());
    assert.ok(m.attackCd<=cd&&m.attackCd>=cd-.02);
  }
});
