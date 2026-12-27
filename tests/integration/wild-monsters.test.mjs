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
  const shots=[];
  function tick(blocked=()=>false){
    roster.advanceTimers(m,1/60,'world');
    const turn=monsterTurn(m,p,1/60,rng,blocked);
    assert.equal(actions.worldTurn(turn,lane),true);
    if(turn.shot)shots.push(turn.shot);
    return turn.hit;
  }
  return {m,p,tick,actions,roster,shots};
}
for(const [kind,frames,inside,outside] of [
  ['cave_scorpion',33,[12,0],[11.99,0]],
  ['joint_puppet',48,[24,0],[-1,0]],
  ['thorn_vine',42,[33,0],[33.01,0]],
  ['reed_serpent',30,[36,6],[36,6.01]],
  ['shell_beetle',36,[26,0],[-1,0]],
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
test('甲壳虫合甲只防正面近战，转到背面、侧面或放下甲壳后恢复全伤',async()=>{
  const {shellDamage}=await load('combat');
  const {m,p,tick}=scene('shell_beetle');
  assert.equal(shellDamage(m,p,9),9);
  tick();
  assert.equal(shellDamage(m,p,9),5);
  assert.equal(shellDamage(m,{x:-1,y:0},9),9);
  assert.equal(shellDamage(m,{x:0,y:10},9),9);
  for(let i=0;i<36;i++)tick();
  assert.equal(shellDamage(m,p,9),9);
});
test('藤兽与水蛇不追踪、不位移，锁定后通路受阻也不穿墙',()=>{
  for(const kind of ['thorn_vine','reed_serpent']){
    const {m,tick}=scene(kind);
    tick();
    for(let i=0;i<70;i++)assert.equal(tick(x=>x>5&&x<10),false);
    assert.deepEqual([m.x,m.y],[0,0]);
  }
});
test('提灯幽灵锁向后只在第 69 帧发出一颗光弹，发射本身不扣血',()=>{
  const {tick,m,p,shots}=scene('lantern_wisp');
  tick();
  p.y=30;
  for(let i=1;i<=90;i++){
    assert.equal(tick(),false);
    assert.equal(shots.length,i<69?0:1);
    if(i===69)assert.equal(sampleMonsterAtlas(m.kind,m,0).column,9);
  }
  assert.deepEqual(shots[0],{x:0,y:-10,vx:68,vy:0,life:1.5});
});
test('光弹起手检查弹道高度，打断后旧弹不发射',()=>{
  const {tick,m,shots,actions}=scene('lantern_wisp');
  tick((x,y)=>y===-10&&x>5);
  assert.equal(m.castT,0);
  tick();
  assert.equal(m.castT,0.85);
  actions.rewrite(0.5,true);
  for(let i=0;i<75;i++)tick(()=>true);
  assert.equal(shots.length,0);
});
test('尾刺锁在身前 18 像素，贴身、侧移、隔墙均无伤',()=>{
  for(const [x,y,wall,hit] of [[1,0,false,false],[18,6.01,false,false],[18,6,false,true],[18,0,true,false]]){
    const s=scene('cave_scorpion');
    s.p.x=4;
    s.tick();
    assert.deepEqual([s.m.targetX,s.m.targetY],[18,0]);
    s.p.x=x;s.p.y=y;
    for(let i=1;i<=55;i++)assert.equal(s.tick(px=>wall&&px>8&&px<12),hit&&i===51);
  }
  const s=scene('cave_scorpion');
  s.p.x=5;
  s.tick(x=>x>=12);
  assert.equal(s.m.castT,0);
});
test('木偶用背面锁住起手位置，四向均能移到正面或侧边闪避',()=>{
  for(const [x,y,dir] of [[16,0,'left'],[-16,0,'right'],[0,16,'up'],[0,-16,'down']]){
    for(const [px,py,hit] of [[x,y,true],[-x,-y,false],[-y,x,false]]){
      const s=scene('joint_puppet');
      s.p.x=x;s.p.y=y;s.tick();
      s.p.x=px;s.p.y=py;
      for(let i=1;i<=66;i++){
        assert.equal(s.tick(),hit&&i===66);
        assert.equal(s.m.dir,dir);
      }
    }
  }
});
test('斜向尾刺外缘与圈外分离，浮点误差不丢失正好 24 像素的目标',()=>{
  for(const x of [5,8,11,12,18,21]){
    const s=scene('cave_scorpion');
    s.p.x=x;s.p.y=Math.sqrt(24**2-x**2);
    s.tick();
    const zone=wildZone(s.m.kind,s.m);
    assert.equal(s.m.castT,0.55);
    assert.equal(wildContact(zone,s.p),true);
    assert.equal(wildContact(zone,{x,y:s.p.y+0.001}),false);
    for(let i=1;i<=51;i++)assert.equal(s.tick(),i===51);
  }
});
