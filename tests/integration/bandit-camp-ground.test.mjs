import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {T}=await load('src/world/generation/tiles.ts');
const {banditCampCells,createBanditCampGroundPainter}=await load('src/world/generation/bandit-camp-ground.ts');
const modes=['full','streets','base'];
const center=v=>v*16+8;
test('bandit camp worn track follows original free north road and preserves encounter anchors in every layout',()=>{
 for(const mode of modes){
  const w=worldLayout(mode),marks=banditCampCells(w);
  assert.ok(marks.length>=40);
  assert.equal(new Set(marks.map(m=>m.x+','+m.z)).size,marks.length);
  for(let z=163;z<=175;z++){
    assert.ok(marks.some(m=>m.x===300&&m.z===z&&m.mark==='track'));
    assert.ok(!w.query.circleBlocked(center(300),center(z),6));
  }
  for(const m of marks){
   assert.equal(w.getG(m.x,m.z),m.tile);
   assert.ok(!w.query.circleBlocked(center(m.x),center(m.z),6));
  }
  const poi=w.query.objectInteractables.find(o=>o.id==='poi_camp_bandit');
  assert.deepEqual([poi.x,poi.y,poi.r],[4808,2824,26]);
  assert.ok(w.query.monsterSpawns.some(m=>m.name==='山贼头目'&&m.tx===300&&m.tz===180&&m.elite));
  assert.ok(w.query.monsterSpawns.some(m=>m.kind==='thorn_vine'&&m.tx===306&&m.tz===178));
  for(const [x,z] of [[300,176],[300,180],[306,178],[288,181],[292,163],[310,162]])
   assert.ok(!marks.some(m=>m.x===x&&m.z===z));
  assert.deepEqual(marks.filter(m=>m.mark.startsWith('cloth')).map(({x,z,mark})=>[x,z,mark]),[[302,174,'cloth-left'],[303,174,'cloth-right']]);
 }
});
test('torn canvas is all-or-nothing, wet or obstructed ground stays undecorated',()=>{
 for(const blocked of [[302,174],[303,174]]){
  for(const type of ['water','collision']){
   const world={getG:(x,z)=>type==='water'&&x===blocked[0]&&z===blocked[1]?T.WATER:T.FOREST,
     query:{circleBlocked:(x,y)=>type==='collision'&&x===center(blocked[0])&&y===center(blocked[1])}};
   const marks=banditCampCells(world);
   assert.ok(!marks.some(m=>m.mark.startsWith('cloth')));
   assert.ok(marks.some(m=>m.mark==='track'));
  }
 }
});
test('cached painter stays in exact cell bounds and respects tile identity and scope',()=>{
 const w=worldLayout('full'),marks=banditCampCells(w),paint=createBanditCampGroundPainter(w);
 const rects=[],ctx={fillRect:(...r)=>rects.push(r)};
 for(const m of marks){
  rects.length=0;paint(ctx,m.x,m.z,m.tile);assert.ok(rects.length>=4);
  for(const [x,y,a,b] of rects)assert.ok(x>=m.x*16&&y>=m.z*16&&x+a<=(m.x+1)*16&&y+b<=(m.z+1)*16&&a>0&&b>0);
  rects.length=0;paint(ctx,m.x,m.z,T.WATER);assert.equal(rects.length,0);
 }
 for(const [x,z] of [[0,0],[300,176],[300,180],[306,178],[272,200]]){
  rects.length=0;paint(ctx,x,z,w.getG(x,z));assert.equal(rects.length,0);
 }
});
test('continuous local trail texture uses only old track and clearing masks; optional failure keeps every prior cell and protected encounter intact',()=>{
 const w=worldLayout('full'),marks=banditCampCells(w),art={naturalWidth:384,naturalHeight:768},env={hdScale:3,props:{'bandit-track-material-v1':[{img:art}]}};
 const healthy=createBanditCampGroundPainter({...w,env},true),old=createBanditCampGroundPainter(w,true),bad=createBanditCampGroundPainter({...w,env:{hdScale:3,props:{'bandit-track-material-v1':[{img:{naturalWidth:384,naturalHeight:0}}]}}},true);
 const record=(paint,m)=>{const out=[];paint({fillRect:(...r)=>out.push(r)},m.x,m.z,m.tile);return out};
 for(const m of marks){
  assert.deepEqual(record(bad,m),record(old,m));
  if(m.mark!=='track'&&m.mark!=='clearing'){assert.deepEqual(record(healthy,m),record(old,m));continue;}
  const draw=[],clips=[],c={save(){},restore(){},beginPath(){},rect(...v){clips.push(v)},clip(){},drawImage(...v){draw.push(v)},fillRect(){assert.fail('healthy track should use source texture only')}};
  healthy(c,m.x,m.z,m.tile);assert.deepEqual(draw,[[art,(m.x-297)*48,(m.z-163)*48,48,48,m.x*16,m.z*16,16,16]]);
  assert.equal(clips.length,1);const [x,y,a,b]=clips[0];assert.ok(x>=m.x*16&&y>=m.z*16&&x+a<=(m.x+1)*16&&y+b<=(m.z+1)*16);
 }
 assert.equal(marks.filter(m=>m.mark==='track'||m.mark==='clearing').length,47);
 for(const [x,z] of [[300,176],[300,180],[306,178]])healthy({drawImage(){assert.fail('protected encounter')},fillRect(){assert.fail('protected encounter')}},x,z,w.getG(x,z));
});
