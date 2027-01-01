import {creaturePacks} from '../creature-assets.mjs';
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
    if(turn.shot)assert.equal(turn.shots.length,1);
    if(turn.shots)shots.push(...turn.shots);
    return turn.hit;
  }
  return {m,p,tick,actions,roster,shots};
}
for(const [kind,frames,inside,outside] of [
  ['thread_soldier',42,[14,14],[14,14.01]],
  ['chroma_leech',33,[34,5],[34,5.01]],
  ['ink_moth',36,[0,-27],[0,-27.01]],
  ['brush_imp',30,[15,15],[14.99,15]],
  ['hourglass',54,[20,10],[20,9.99]],
  ['paper_crane',27,[29,0],[29.01,0]],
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
test('纸鹤四向斜掠，锁点不跟随，收翼侧与飞行途中无伤',()=>{
  for(const [x,y,bx,by,dir] of [[10,0,10,-12,'right'],[-10,0,-10,-12,'left'],[0,10,-12,10,'down'],[0,-10,-12,-10,'up']]){
    for(const avoid of [false,true]){
      const s=scene('paper_crane');
      s.p.x=x;s.p.y=y;
      s.tick();
      if(avoid){s.p.x=2*bx-x;s.p.y=2*by-y;}
      for(let i=1;i<=45;i++){
        assert.equal(s.tick(),!avoid&&i===45);
        assert.equal(s.m.dir,dir);
        assert.deepEqual([s.m.targetX,s.m.targetY],[x,y]);
        if(i<=27)assert.equal(Math.hypot(s.m.x,s.m.y),0);
      }
      assert.ok(Math.hypot(s.m.x-bx,s.m.y-by)<1e-4);
    }
  }
});
test('纸鹤斜掠中遇墙取消，起手不选择无法降落的侧面',()=>{
  const wall=(x,y)=>y<=-7;
  const s=scene('paper_crane');
  s.tick(wall);
  assert.equal(s.m.castT,0);
  const t=scene('paper_crane');
  t.tick();
  for(let i=1;i<=50;i++)assert.equal(t.tick(wall),false);
  assert.ok(t.m.y<0 && t.m.y>-7);
  assert.ok(t.m.attackCd>0);
});
test('石侍只在第57帧发射两枚平行石片，弹道中缝、接触边缘、墙体按真实扫掠判定',async()=>{
  const {createProjectileSweep}=await load('combat');
  const sweep=createProjectileSweep(()=>1);
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[0.6,0.8]]){
    const s=scene('ruin_acolyte');
    s.p.x=dx*60;s.p.y=dy*60;
    s.tick();
    const z=wildZone(s.m.kind,s.m);
    assert.equal(z.shape,'aim');
    s.p.x=30;s.p.y=45;
    for(let i=1;i<=80;i++){
      assert.equal(s.tick(),false);
      assert.equal(s.shots.length,i<57?0:2);
      if(i===57)assert.equal(sampleMonsterAtlas(s.m.kind,s.m,0).column,9);
    }
    for(const [j,shot] of s.shots.entries()){
      assert.deepEqual([shot.x,shot.y],[z.origins[j].x,z.origins[j].y]);
      const end={x:shot.x+shot.vx*shot.life,y:shot.y+shot.vy*shot.life};
      const trace=(side,solid=()=>false)=>sweep.trace(shot,end,{x:dx*60-dy*side,y:dy*60+dx*side},()=>false,solid);
      const sign=j===0?-1:1;
      assert.equal(trace(0),null);
      assert.equal(trace(sign*5.99),null);
      assert.equal(trace(sign*6.01)?.kind,'actor');
      assert.equal(trace(sign*19,(x,y)=>dx*x+dy*(y+10)>24)?.kind,'terrain');
    }
  }
});
test('石侍一侧发射点被墙挡住不蓄力，打断后不残留半轮弹道',()=>{
  const s=scene('ruin_acolyte');
  s.tick((x,y)=>y<-24);
  assert.equal(s.m.castT,0);
  const t=scene('ruin_acolyte');
  t.tick();
  t.actions.rewrite(0.4,true);
  for(let i=0;i<70;i++)t.tick(()=>true);
  assert.equal(t.shots.length,0);
});
test('石侍蓄力后侧面出现障碍时整轮取消，避免隔墙生成石片',()=>{
  const s=scene('ruin_acolyte');
  s.tick();
  for(let i=1;i<=57;i++)assert.equal(s.tick((x,y)=>y<-16&&y>-23),false);
  assert.equal(s.shots.length,0);
  assert.equal(s.m.attackCd,WILD.ruin_acolyte.rest);
});
test('墨粉双翼与笔尾横扫按起手方向旋转，斜向几何与四向一致',()=>{
  for(const [c,s] of [[1,0],[-1,0],[0,1],[0,-1],[0.6,0.8]]){
    const point=(x,y)=>({x:c*x-s*y,y:s*x+c*y});
    for(const [kind,cases] of [
      ['ink_moth',[[20,0,false],[0,0,false],[0,5,true],[0,-5,true],[0,4.99,false],[11,16,true],[11.01,16,false]]],
      ['brush_imp',[[20,0,true],[25,-15,true],[25.01,-15,false],[20,15.01,false],[2,0,false],[-20,0,false]]],
    ]){
      for(const [x,y,hit] of cases){
        const a=scene(kind);
        Object.assign(a.p,point(20,0));
        a.tick();
        const zone=wildZone(kind,a.m);
        Object.assign(a.p,point(x,y));
        assert.equal(wildContact(zone,a.p),hit);
        const end=Math.round(WILD[kind].windup*60)+18;
        for(let i=1;i<=end;i++)assert.equal(a.tick(),hit&&i===end);
      }
    }
  }
});
test('沙环内外边缘均命中，锁点中心及外侧安全，施法者到锁点与锁点到目标都不可穿墙',()=>{
  for(const [x,wall,hit] of [[20,null,false],[30,null,true],[44,null,true],[44.01,null,false],[40,10,false],[40,30,false]]){
    const a=scene('hourglass');
    a.tick();
    a.p.x=x;
    for(let i=1;i<=72;i++)assert.equal(a.tick(px=>wall!==null&&Math.abs(px-wall)<1),hit&&i===72);
  }
});

test('破面幽灵锁定原朝向，63 步后第九列只发三枚碎片，发射无接触伤害',()=>{
  const {m,p,tick,shots}=scene('broken_mask');
  tick();p.x=-12;
  for(let i=1;i<=69;i++){
    assert.equal(tick(),false);
    assert.equal(shots.length,i<63?0:3);
    if(i===63)assert.equal(sampleMonsterAtlas(m.kind,m,0).column,9);
  }
  for(const [i,s] of shots.entries()){
    assert.equal(s.x,0);assert.equal(s.y,-10);
    assert.ok(Math.abs(Math.atan2(s.vy,s.vx)-(i-1)*Math.PI/6)<1e-9);
  }
  assert.equal(m.attackCd,1.6);
});

test('猎色水蛭吸血有上限，死后或其它家族不可调用',()=>{
  const {m,actions,roster}=scene('chroma_leech');
  assert.equal(actions.drain(4),0);
  roster.damage(m,5);
  assert.equal(actions.drain(8),4);
  assert.equal(actions.drain(2),1);
  assert.equal(m.hp,m.maxHp);
  roster.defeat(m,true);
  assert.equal(actions.drain(4),0);
  assert.equal(scene('ink_moth').actions.drain(4),0);
});

test('高清动作只消费已发生的撞停、实际减伤和侧行折返，退出后不残留',async()=>{
  const {creaturePose}=await load('animation');
  const {resolveMonsterHit}=await load('combat');
  const {readFileSync}=await import('node:fs');
  const skins=creaturePacks();
  const pose=m=>creaturePose(skins[m.kind].rig,m,0);
  const boar=scene('bristle_boar');
  for(let i=0;i<64;i++)boar.tick(x=>x>=34);
  const first=pose(boar.m);
  assert.equal(first.clip,'crash_stop');
  assert.equal(creaturePose({...skins.bristle_boar.rig,clips:skins.bristle_boar.rig.clips.filter(c=>c.id!=='crash_stop')},boar.m,0).clip,'idle');
  boar.tick();
  assert.ok(pose(boar.m).frame>first.frame);
  for(let i=0;i<35;i++)boar.tick();
  assert.equal(pose(boar.m).clip,'idle');
  const clear=scene('bristle_boar');
  for(let i=0;i<72;i++)clear.tick();
  assert.equal(clear.m.wildReaction,undefined);

  const {m,tick,roster}=scene('shell_beetle');
  tick();
  for(const [x,damage,clip] of [[12,5,'guard_tremble'],[-12,9,'windup']]){
    const {amount,impact}=resolveMonsterHit(m,{x,y:0},'sword',9,{kb:0,stun:0});
    assert.equal(amount,damage);
    assert.ok(roster.damage(m,amount,{...impact,collision:lane}));
    assert.equal(pose(m).clip,clip);
  }
  for(let i=0;i<36;i++)tick();
  assert.equal(pose(m).clip,'attack');

  const crab=scene('marsh_crab');
  crab.p.x=44;crab.tick();
  assert.equal(pose(crab.m).clip,'walk');
  crab.p.x=-44;crab.tick();
  assert.equal(pose(crab.m).clip,'side_return');
  crab.p.x=16;crab.tick();
  assert.equal(pose(crab.m).clip,'windup');
  assert.equal(crab.m.wildReaction,undefined);
  crab.roster.defeat(crab.m,false);
  assert.equal(crab.m.reactionAge,undefined);
});
