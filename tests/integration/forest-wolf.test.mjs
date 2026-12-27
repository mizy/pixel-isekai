import assert from 'node:assert/strict';
import test from 'node:test';
import {load} from './load.mjs';

const { createCpuArena }=await load('memory');
const { createMonsterRoster, monsterTurn, spawnMonster }=await load('characters');
const { WOLF_POUNCE:P }=await load('data');
const { sampleMonsterAtlas }=await load('animation');
const { drawMonsterSprite }=await load('assets');
const { rollMonsterDrops }=await load('loot');
const rng={behavior:()=>0.5,effects:()=>0.5};
const collision={moveWithCollision(p,x,y){p.x+=x;p.y+=y}};
function fight(elite=false,wolfKing=false){
  const roster=createMonsterRoster(createCpuArena(4096),1);
  const wolf=roster.attach(spawnMonster(rng,'forest_wolf',100,100,'normal',{elite,wolfKing}));
  const player={x:150,y:100,invulnT:0};
  const actions=roster.actions(wolf);
  function tick(dt,blocked=()=>false){
    roster.advanceTimers(wolf,dt,'world');
    const turn=monsterTurn(wolf,player,dt,rng,blocked);
    assert.equal(actions.worldTurn(turn,collision),true);
    return turn.hit;
  }
  return {wolf,player,tick,actions,roster};
}

test('灰狼锁定脚下落点，扑击 7/8 帧无伤，9 帧只结算一次，扑空同样停顿',()=>{
  for(const distance of [0,P.radius,P.radius+0.01]){
    const {wolf,player,tick}=fight();
    const col=()=>sampleMonsterAtlas(wolf.kind,wolf,0).column;
    assert.equal(tick(0.01),false);
    assert.equal(col(),10);
    player.y+=distance;
    assert.equal(tick(P.windup-0.05),false);
    assert.equal(col(),13);
    assert.equal(wolf.x,100);
    assert.equal(tick(0.06),false);
    assert.equal(col(),6);
    for(const c of [7,8]){
      assert.equal(tick(0.11),false);
      assert.equal(col(),c);
      assert.ok(wolf.x>100 && wolf.x<150);
    }
    assert.equal(tick(0.09),distance<=P.radius);
    assert.equal(col(),9);
    assert.deepEqual([wolf.x,wolf.y],[150,100]);
    assert.equal(tick(0.04),false);
    assert.equal(tick(0.06),false);
    player.x+=85;
    assert.equal(tick(P.recovery-0.01),false);
    assert.equal(wolf.x,150);
    tick(0.02);
    assert.ok(wolf.x>150);
  }
});

test('灰狼不穿墙，改写和重击中断，复活不沿用旧扑击',()=>{
  const {wolf,tick,actions,roster}=fight();
  const wall=x=>x>=120 && x<=124;
  assert.equal(tick(0.01,wall),false);
  assert.equal(wolf.castT,0);
  tick(0.01);
  assert.ok(wolf.castT>0);
  actions.rewrite(1,false);
  assert.equal(wolf.castT,0);
  roster.consumeStun(wolf,1);
  tick(0.01);
  tick(P.windup+0.01);
  assert.ok(wolf.attackT>0);
  actions.finishHit(null,0.4,null);
  assert.equal(wolf.attackT,0);
  roster.consumeStun(wolf,0.4);
  tick(0.01);
  tick(P.windup+0.01);
  assert.equal(tick(0.32,wall),false);
  assert.equal(wolf.x,100);
  tick(1.5);
  assert.ok(wolf.castT>0);
  roster.defeat(wolf,false);
  assert.equal(roster.advanceLife(wolf,17,false,true).outcome,'respawned');
  assert.equal(wolf.castT,0);
  assert.equal(wolf.attackT,0);
  assert.equal(actions.rewrite(1,false),false);
});

test('灰狼 Canvas 与 WebGPU 扑击列一致，帧脚底固定 84，掉落独立于哥布林',()=>{
  const {wolf}=fight();
  const image={naturalWidth:1152,naturalHeight:384};
  for(const attackT of [0.36,0.26,0.16,0.06]){
    const state={...wolf,attackT,dir:'left'};
    const frame=sampleMonsterAtlas('forest_wolf',state,0);
    const calls=[];
    drawMonsterSprite({drawImage(...args){calls.push(args)},fillRect(){}},{forest_wolf:image},state,{time:0,camX:0,camY:0});
    assert.deepEqual(calls,[[image,frame.column*72,192,72,96,88,72,24,32]]);
  }
  const herb={kind:'herb',amount:1};
  assert.deepEqual(rollMonsterDrops(wolf,()=>0.2),[herb]);
  assert.deepEqual(rollMonsterDrops(wolf,()=>0.19),[herb,{kind:'coin',amount:3}]);
});

test('裂爪灰狼扑空后原地追加一次范围重击，出圈、隔墙或被打断均无伤',()=>{
  for(const scenario of ['edge','outside','wall','stun','rewrite']){
    const {wolf,tick,player,actions}=fight(true);
    tick(0.01);
    player.y+=scenario==='outside'?26.01:26;
    tick(0.81);
    assert.equal(tick(0.31),false);
    tick(0.1);
    assert.equal(wolf.eliteWindup,0.9);
    assert.equal(tick(0.8),false);
    assert.equal(wolf.y,100);
    if(scenario==='stun') actions.finishHit(null,0.5,null);
    if(scenario==='rewrite') actions.rewrite(1,false);
    if(['stun','rewrite'].includes(scenario)){
      assert.equal(wolf.eliteWindup,0);
      continue;
    }
    assert.equal(tick(0.11,(_,y)=>scenario==='wall' && y>110),scenario==='edge');
    assert.equal(wolf.eliteWindup,0);
    assert.equal(wolf.attackCd,P.cooldown);
    assert.equal(tick(0.1),false);
    assert.deepEqual(rollMonsterDrops(wolf,()=>0),[{kind:'herb',amount:2},{kind:'coin',amount:6}]);
  }
});

test('银鬃狼王只在两扑之间重新锁定，边界命中一次，二扑后才可反击',()=>{
  for(const distance of [14,14.01]){
    const {wolf,player,tick}=fight(true,true);
    assert.deepEqual([wolf.hp,wolf.dmg],[112,16]);
    tick(0.01);
    player.y+=20;
    tick(0.81);
    assert.equal(tick(0.31),false);
    assert.deepEqual([wolf.x,wolf.y],[150,100]);
    tick(0.1);
    assert.deepEqual([wolf.secondPounce,wolf.castT,wolf.targetY],[true,0.8,120]);
    player.x+=distance;
    tick(0.81);
    assert.equal(tick(0.29),false);
    assert.equal(tick(0.02),distance===14);
    assert.equal(tick(0.1),false);
    assert.deepEqual([wolf.secondPounce,wolf.attackCd,wolf.y],[false,1.95,120]);
    player.x+=60;
    tick(1.29);
    assert.equal(wolf.x,150);
    tick(0.02);
    assert.ok(wolf.x>150);
  }
});

test('狼王二扑遇墙或越界取消，打断、重生均不残留连扑',()=>{
  for(const scenario of ['blocked','far','stun','death']){
    const {wolf,player,tick,actions,roster}=fight(true,true);
    tick(0.01);
    player.y+=scenario==='far'?59:20;
    tick(0.81);tick(0.31);
    tick(0.1,(_,y)=>scenario==='blocked'&&y>=109);
    if(scenario==='blocked'||scenario==='far'){
      assert.deepEqual([wolf.castT,wolf.secondPounce,wolf.attackCd],[0,false,1.95]);
      continue;
    }
    assert.equal(wolf.secondPounce,true);
    if(scenario==='stun') actions.finishHit(null,0.4,null);
    else {
      roster.defeat(wolf,false);
      assert.equal(roster.advanceLife(wolf,17,false,true).outcome,'respawned');
    }
    assert.deepEqual([wolf.castT,wolf.attackT,wolf.secondPounce],[0,0,false]);
  }
});

test('狼王首扑结束时严格按剩余保护时间判断二扑，保护恰好 1.5 秒时不追扑',()=>{
  for (const remaining of [1.49999,1.5,1.50001]) {
    const {wolf,player,tick}=fight(true,true);
    tick(0.01);
    tick(P.windup);
    assert.equal(tick(P.animation-P.landing+0.001),true);
    player.invulnT=remaining;
    tick(P.landing);
    assert.equal(wolf.secondPounce,remaining<1.5);
    assert.equal(wolf.castT,remaining<1.5?P.windup:0);
    assert.equal(wolf.attackCd,remaining<1.5?0:P.kingCooldown);
  }
});
