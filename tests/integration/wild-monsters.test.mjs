import assert from 'node:assert/strict';
import test from 'node:test';
import {load} from './load.mjs';

const {createCpuArena}=await load('memory');
const {createMonsterRoster,spawnMonster,monsterTurn}=await load('characters');
const {WILD,wildContact,wildZone}=await load('data');
const {sampleMonsterAtlas}=await load('animation');
const {rollMonsterDrops}=await load('loot');
const rng={behavior:()=>0.5,effects:()=>0.5};
const lane={moveWithCollision(p,x,y){p.x+=x;p.y+=y;}};
function scene(kind){
  const roster=createMonsterRoster(createCpuArena(4096),1);
  const m=roster.attach(spawnMonster(rng,kind,0,0));
  const actions=roster.actions(m);
  const p={x:20,y:0,invulnT:0};
  function tick(blocked=()=>false){
    roster.advanceTimers(m,1/60,'world');
    const turn=monsterTurn(m,p,1/60,rng,blocked);
    assert.equal(actions.worldTurn(turn,lane),true);
    return turn.hit;
  }
  return {m,p,tick,actions,roster};
}
for(const [kind,frames,inside,outside] of [
  ['cave_bat',27,[20,11],[20,11.01]],
  ['bristle_boar',45,[12,9],[12,9.01]],
  ['spore_mushroom',39,[0,32],[0,32.01]],
  ['marsh_crab',30,[30,0],[-1,0]],
]){
  test(kind+' 锁定预警、第 9 列命中、边缘闪避和反击窗口',()=>{
    for(const [x,y] of [inside,outside]){
      const {m,p,tick,actions}=scene(kind);
      assert.equal(tick(),false);
      assert.equal(m.castT,WILD[kind].windup);
      p.x=x;p.y=y;
      const expected=x===inside[0] && y===inside[1];
      assert.equal(wildContact(wildZone(kind,m),p),expected);
      assert.ok(actions.finishHit({dx:6,dy:0},0,lane));
      assert.equal(m.x,0);
      const columns=new Set();
      for(let f=1;f<=frames+24;f++){
        assert.equal(tick(),expected && f===frames+18);
        const col=sampleMonsterAtlas(kind,m,0).column;
        if(f<frames+24) columns.add(col);
        if(f===frames+18)assert.equal(col,9);
        if(f<frames+18)assert.notEqual(col,9);
      }
      assert.deepEqual([...columns],[10,11,12,13,6,7,8,9]);
      assert.equal(m.attackCd,WILD[kind].rest);
      for(let n=0;n<40;n++) assert.equal(tick(),false);
      assert.equal(m.castT,0);
    }
  });
  test(kind+' 中断、重生清理锁定且普通掉落无哥布林耳',()=>{
    const {m,tick,actions,roster}=scene(kind);
    tick();
    assert.ok(actions.rewrite(0.3,true));
    assert.equal(m.castT,0);
    actions.finishHit(null,0,null);
    tick();
    assert.ok(m.castT>0);
    roster.defeat(m,false);
    assert.equal(roster.advanceLife(m,17,false,true).outcome,'respawned');
    assert.deepEqual([m.castT,m.attackT],[0,0]);
    const drops=rollMonsterDrops(m,()=>0);
    assert.ok(drops.length && !drops.some(d=>d.kind==='ear'));
  });
}
test('野猪撞墙提前停下且不隔墙伤害，冲撞后延长硬直',()=>{
  const {tick,m}=scene('bristle_boar');
  for(let i=0;i<64;i++)assert.equal(tick(x=>x>=34),false);
  assert.ok(m.x>30&&m.x<34);
  assert.ok(m.attackCd>1.6);
  assert.equal(m.attackT,0);
});
test('沼泽蟹斜向侧移，举螯后不跟踪，扇形外无伤',()=>{
  const {tick,p,m}=scene('marsh_crab');
  p.x=44;tick();
  assert.ok(m.x>0&&m.y>0);
  const z=wildZone('marsh_crab',{x:0,y:0,targetX:20,targetY:0});
  assert.equal(wildContact(z,{x:5,y:9}),false);
  assert.equal(wildContact(z,{x:5,y:8}),true);
});
