import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const {MORNINGSTAR_GUILD_ART_LAYOUT:l,MORNINGSTAR_GUILD_ART_IDS:ids,MORNINGSTAR_GUILD_OPTIONAL_ART_IDS:optional,INTERIOR_ART_SOURCES,paintInteriorArt}=(await runnerImport(resolve('src/world/interiors/moon-deer-art.ts'),{configFile:false})).module;
const ext='art-source/guild-life-v1',core='art-source/interior-isekai-v1/baked',runtime='public/assets/ai/interiors/morningstar-guild';
const m=JSON.parse(fs.readFileSync(ext+'/baked/interior-art.json','utf8')),old=JSON.parse(fs.readFileSync(core+'/interior-art.json','utf8')),staged=JSON.parse(fs.readFileSync(runtime+'/room-art.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
test('nine original guild art variants are all actually referenced and source library is preserved',()=>{
 assert.equal(m.assets.length,9);assert.equal(old.assets.length,93);
 assert.equal(sha(ext+'/original-atlas.png'),m.sources[0].sha256);
 const png=fs.readFileSync(ext+'/original-atlas.png');assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1262,1246]);
 assert.deepEqual(staged.assets.map(a=>a.id),[...ids,...optional].sort());assert.equal(ids.length,28);assert.equal(optional.length,3);assert.deepEqual(INTERIOR_ART_SOURCES[l.id].optionalIds,optional);assert.equal(sha('src/world/interiors/morningstar-guild-layout.json'),staged.layoutSha256);
 for(const a of m.assets){
  const [x,y,w,h]=a.sourceBBox;assert.ok(x>=0&&y>=0&&x+w<=1262&&y+h<=1246);
  const source=ext+'/baked/'+a.file,b=staged.assets.find(b=>b.id===a.id);assert.ok(b);
  assert.equal(sha(source),a.sourceSha256);assert.equal(b.sourceSha256,a.sourceSha256);
  assert.equal(sha(runtime+'/'+b.file),b.sha256);
  assert.deepEqual([a.logicalWidth-a.artWidth,a.logicalHeight-a.artHeight],[4,4]);
  const image=fs.readFileSync(source);assert.deepEqual([image.readUInt32BE(16),image.readUInt32BE(20)],[a.logicalWidth*3,a.logicalHeight*3]);
  for(const other of m.assets.filter(a2=>a2.id!==a.id)){
   const [u,v,sw,sh]=other.sourceBBox;assert.ok(x+w<=u||u+sw<=x||y+h<=v||v+sh<=y);
  }
 }
});
test('new guild visuals preserve original physical object IDs and feet; Mira central area is clear',()=>{
 assert.equal(l.props.length,27);
 assert.deepEqual(l.props.slice(0,13).map(p=>[p.id,...p.at]),[
  ['guild_map_basket',31,139],['guild_floor_lantern',44,162],['bench',70,195],
  ['round_table',114,211],['chair_front',140,218],['guild_reception_counter',198,161],
  ['guild_scroll_archive',303,125],['guild_scroll_archive',349,125],['guild_strategy_table',299,177],
  ['guild_training_display',372,158],['guild_floor_lantern',376,190],['guild_dispatch_chest',358,227],['guild_map_basket',266,227],
 ]);
 assert.deepEqual([l.service,l.quest,l.entry,l.actors.mira],[[198,180],[62,114],[184,315],[199,139]]);
 const desk=l.props.find(p=>p.id==='guild_reception_counter');
 assert.equal(desk.scale,.64);
 assert.deepEqual(desk.top.map(t=>t.at),[[181,142],[214,142]]);
 assert.deepEqual(desk.top.map(p=>p.art),['guild_v2_closed_ledger','guild_v2_desk_bell']);
 for(const t of desk.top){
  const a=staged.assets.find(v=>v.id===t.art);
  const left=t.at[0]-(a.anchor.x-a.pad)*t.scale,right=left+a.artWidth*t.scale;
  assert.ok(right<=l.actors.mira[0]-5||left>=l.actors.mira[0]+5);
 }
 assert.equal(l.props.find(p=>p.id==='guild_dispatch_chest').art,'guild_v2_dispatch_crate');
});
function mock(){
 const calls=[],c={save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},ellipse(){},fill(){},createRadialGradient(){return{addColorStop(){}}},drawImage(im){calls.push(im.id)},translate(){},rotate(t){calls.push(['rotate',t])}};
 return {c,calls};
}
test('bell acts as pure visual reception feedback, with no separate room or service state',()=>{
 const images=Object.fromEntries(staged.assets.map(a=>[a.id,{...a,img:{id:a.id}}]));
 const a=mock(),b=mock(),c=mock();
 paintInteriorArt(a.c,images,l,[],{time:.2,receptionNear:false});
 paintInteriorArt(b.c,images,l,[],{time:.2,receptionNear:true});
 paintInteriorArt(c.c,images,l,[],{time:1.1,receptionNear:true});
 assert.ok(a.calls.includes('guild_v2_desk_bell'));
 assert.ok(!a.calls.some(Array.isArray));assert.equal(b.calls.filter(Array.isArray).length,1);
 assert.notDeepEqual(b.calls.filter(Array.isArray),c.calls.filter(Array.isArray));
 assert.deepEqual(a.calls,b.calls.filter(v=>!Array.isArray(v)));
});

test('three optional rugs retain the original rectangles and independently fallback when a single image is missing or its dimensions are wrong',()=>{
 const source='art-source/interior-isekai-v1/studies/guild-rug-textures-v1/baked';
 const mats=JSON.parse(fs.readFileSync(source+'/interior-art.json','utf8'));
 assert.deepEqual(l.rugs.map(r=>r.rect),[[165,163,67,67],[263,149,100,70],[37,161,99,55],[395,196,153,99],[163,230,72,95]]);
 assert.deepEqual(optional,[...new Set(l.rugs.map(r=>r.art))]);
 assert.deepEqual(mats.assets.map(a=>a.id),optional);
 const images=Object.fromEntries(staged.assets.map(a=>[a.id,{...a,img:{id:a.id}}]));
 for(const a of mats.assets){const b=staged.assets.find(v=>v.id===a.id);assert.equal(sha(source+'/'+a.file),b.sourceSha256);assert.equal(sha(runtime+'/'+b.file),b.sha256);assert.equal(b.pad,0);assert.deepEqual(b.anchor,{x:0,y:0});}
 const full=mock();paintInteriorArt(full.c,images,l);assert.ok(optional.every(x=>full.calls.includes(x)));
 for(const id of optional){const miss={...images};delete miss[id];const other=mock();paintInteriorArt(other.c,miss,l);assert.deepEqual(other.calls,full.calls.filter(x=>x!==id));const invalid={...images,[id]:{...images[id],logicalWidth:1}};const wrong=mock();paintInteriorArt(wrong.c,invalid,l);assert.deepEqual(wrong.calls,other.calls);}
});

test('公会访客分组停留，排队不占接待点和南门通道',async()=>{
 const {guildVisitors}=(await runnerImport(resolve('src/animation/index.ts'),{configFile:false})).module;
 const positions=time=>guildVisitors(null,time).map(({x,y})=>[x,y]);
 const visitors=positions(0);
 assert.ok(visitors.length>=20);
 for(const time of [.5,3,11,40])assert.deepEqual(positions(time),visitors);
 assert.equal(visitors.filter(([x,y])=>x===174&&y>=180).length,3);
 for(const [x,y] of visitors){
   assert.ok(y<170||x<182||x>210);
   assert.ok(Math.hypot(x-l.service[0],y-l.service[1])>20);
 }
});
