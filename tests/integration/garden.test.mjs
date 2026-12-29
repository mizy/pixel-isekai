import assert from 'node:assert/strict';
import {test} from 'node:test';
import {load} from './load.mjs';
const {createGarden,createResidents,isGardener}=await load('characters');
const {createCpuArena}=await load('memory');
const {createWorldQuery}=await load('world');
const {normalizeSave,defaultSave}=await load('saves');
const world=createWorldQuery();
const plants=world.objectInteractables.filter(p=>p.kind==='herb');
const open=()=>false;
const actor=(id,x,y)=>({id,x,y,homeX:x,homeY:y});
const n=actor('nico',2368,3088);
const v=actor('vera',2436,3051);
const picked={...plants[1],herbActive:false,herbTimer:24};
const save=g=>g.snapshot([picked]);
const invite=(g,answer='help')=>{assert.ok(g.invite('vera'));g.answer(answer)};
const replay=(g,who=v,player=picked)=>g.decide(who.id,who,player,10,plants,open);
function trace(label,{candidates,chosen}) {
  console.log(label,candidates.map(c=>[c.action,c.score,c.reason||'可选'].join('/')).join(' '),'=>',chosen.action);
  return chosen;
}

test('same empty bed, different sight and attributed exchange only on meeting',()=>{
  const g=createGarden();
  g.picked(picked,picked,[v,n],x=>x>2400);
  assert.equal(save(g).vera.facts.length,0);
  assert.equal(save(g).nico.facts[0].source,'witness');
  assert.match(g.talk('nico'),/看见你/);
  assert.equal(g.exchange(n,v,open),undefined);
  const closer=actor('vera',n.x+10,n.y);
  const decision=g.decide('vera',closer,picked,10,[picked],open);
  assert.equal(trace('empty',decision).plot,picked.id);
  assert.match(g.talk('vera'),/只看见一块空地/);
  assert.doesNotMatch(g.talk('vera'),/你采/);
  assert.equal(g.exchange(n,closer,()=>true),undefined);
  assert.match(g.exchange(n,closer,open),/妮可对薇拉/);
  assert.match(g.talk('vera'),/妮可说你采/);
  assert.equal(g.exchange(n,closer,open),undefined);
  assert.equal(save(g).vera.trust,0);
  g.advance(61);
  assert.equal(save(g).vera.facts.length,0);
  assert.doesNotMatch(g.talk('vera'),/你采/);
});

test('refusal, reload, punctuality, consecutive misses, explanation and makeup',()=>{
  const g=createGarden();
  invite(g,'direct');
  assert.equal(save(g).vera.pending,undefined);
  assert.equal(save(g).vera.trust,0);
  invite(g);
  assert.equal(g.invite('vera'),false);
  const data=normalizeSave({...defaultSave(0),savedAt:1,garden:save(g)});
  const kept=createGarden();
  kept.restore(data.garden);
  assert.equal(save(kept).vera.pending,0);
  assert.match(kept.talk('vera'),/还早/);
  kept.advance(22);
  kept.talk('vera');kept.talk('vera');
  assert.equal(save(kept).vera.trust,2);
  assert.equal(trace('kept',replay(kept)).action,'respond');
  g.advance(33);
  assert.equal(save(g).vera.trust,-2);
  g.restore(normalizeSave({...data,garden:save(g)}).garden);
  g.advance(11);
  assert.equal(save(g).vera.trust,-2);
  assert.equal(trace('missed',replay(g)).action,'care');
  invite(g);g.answer('help');
  assert.equal(save(g).vera.trust,-1);
  g.advance(6);invite(g);g.advance(33);
  assert.equal(save(g).vera.trust,-3);
  g.advance(6);invite(g);g.advance(6);invite(g);g.advance(12);g.talk('vera');
  assert.equal(save(g).vera.result,'madeUp');
  assert.equal(save(g).vera.trust,0);
  g.advance(5000);
  assert.match(g.talk('vera'),/补上/);
  assert.equal(save(kept).vera.result,'kept');
  assert.equal(save(g).nico.trust,0);
  g.restore(normalizeSave(defaultSave(0)).garden);
  assert.equal(save(g).vera.result,undefined);
  assert.equal(save(g).vera.trust,0);
});

test('real garden fence, collision recovery, stable decisions and homecoming',t=>{
  const owner=createResidents(createCpuArena(4096),2);
  t.after(owner.dispose);
  const npcs=owner.reset(world.npcSpawns.filter(s=>isGardener(s.id)),{behavior:()=>0,effects:()=>0});
  const g=createGarden();
  const vera=npcs.find(n=>n.id==='vera');
  const nico=npcs.find(n=>n.id==='nico');
  const beds=plants.map(p=>({...p}));
  const target=beds[1];
  target.herbActive=false;target.herbTimer=24;
  g.picked(target,target,npcs,world.circleBlocked);
  const dt=1/60;
  const close=new Set(),home=new Set();
  const move=(p,dx,dy,r)=>{
    if(!world.circleBlocked(p.x+dx,p.y,r)) p.x+=dx;
    if(!world.circleBlocked(p.x,p.y+dy,r)) p.y+=dy;
  };
  const started=performance.now();
  for(let i=0;i<60*23;i++){
    g.advance(dt);
    target.herbTimer-=dt;
    for(const a of npcs){
      g.step(a.id,a,target,10,beds,world.circleBlocked,dt,
        goal=>owner.gardenWalk(a,goal,dt,i<90?()=>{}:move));
      if(Math.hypot(a.x-target.x,a.y-target.y)<18) close.add(a.id);
      if(close.has(a.id)&&Math.hypot(a.x-a.homeX,a.y-a.homeY)<3) home.add(a.id);
      assert.ok(!world.circleBlocked(a.x,a.y,4));
    }
    if(i===89) assert.equal(trace('blocked',g.decide('vera',vera,target,10,beds,world.circleBlocked)).action,'wait');
  }
  console.log('1380 paired steps incl. collision assertions (ms)',performance.now()-started);
  assert.deepEqual([...close].sort(),['nico','vera']);
  assert.deepEqual([...home].sort(),['nico','vera']);
  g.restore();
  assert.equal(trace('near Vera',replay(g,vera)).action,'care');
  assert.equal(trace('near Nico',replay(g,nico)).action,'respond');
  for(let i=0;i<10;i++){
    g.advance(0.1);
    assert.equal(replay(g,nico,i%2?target:{x:0,y:0}).chosen.action,'respond');
  }
  g.advance(3);
  assert.notEqual(replay(g,nico,{x:0,y:0}).chosen.action,'respond');
});

test('bounded facts, normalized sources, no reload credit or shared references',()=>{
  const g=createGarden();
  for(let i=0;i<9;i++){
    g.advance(1);
    g.picked(picked,picked,[n],open);
  }
  const data=save(g);
  assert.equal(data.nico.facts.length,6);
  assert.equal(data.nico.trust,0);
  data.nico.facts[0].source='nico';
  data.nico.facts[1].source='unknown';
  data.nico.facts[2].at=1000;
  assert.equal(save(g).nico.facts[0].source,'witness');
  const restored=normalizeSave({...defaultSave(0),garden:data}).garden;
  assert.equal(restored.nico.facts.length,3);
  assert.equal(restored.timers.herb_1,24);
  g.restore(restored);
  assert.equal(g.invite('nico'),true);
  g.answer('help');
  g.advance(32);
  assert.match(g.talk('nico'),/准时/);
  g.restore(normalizeSave({...defaultSave(0),garden:save(g)}).garden);
  g.talk('nico');
  g.advance(180);
  assert.equal(save(g).nico.trust,2);
  assert.equal(save(g).vera.trust,0);
  assert.match(g.talk('nico'),/如约/);
  assert.equal(save(g).nico.facts.length,0);
});

test('away from the player both keep a routine, a reliable visitor gets a waiting companion',()=>{
  const g=createGarden(),far={x:0,y:0};
  assert.equal(g.decide('vera',v,far,21,plants,open).chosen.action,'patrol');
  assert.equal(g.decide('nico',n,far,21,plants,open).chosen.action,'patrol');
  g.advance(8);
  assert.equal(g.decide('vera',v,far,21,plants,open).chosen.action,'wait');
  assert.equal(g.decide('nico',n,far,21,plants,open).chosen.action,'wait');
  invite(g);
  g.advance(14);
  const wait=trace('appointment',replay(g,v,far));
  assert.equal(wait.action,'wait');
  assert.notEqual(wait.target.x,v.homeX);
  g.advance(19);
  assert.equal(save(g).vera.result,'missed');
  assert.equal(save(g).vera.trust,-2);
});

test('a visitor behind a wall cannot redirect Nico, and restored memories are private',()=>{
  const g=createGarden(),player={x:n.x+48,y:n.y};
  const wall=(x)=>x>=n.x+16 && x<n.x+24;
  assert.notEqual(g.decide('nico',n,player,21,plants,wall).chosen.action,'respond');
  g.advance(2);
  assert.equal(g.decide('nico',n,player,21,plants,open).chosen.action,'respond');
  const data=save(g);
  data.nico.facts=[{plot:picked.id,source:'witness',at:2},{plot:picked.id,source:'empty',at:0}];
  g.restore(data);
  data.nico.facts[0].source='empty';
  g.advance(58);
  assert.deepEqual(save(g).nico.facts,[{plot:picked.id,source:'witness',at:2}]);
});
