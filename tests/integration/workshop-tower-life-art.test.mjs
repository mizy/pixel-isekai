import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const {MORNINGSTAR_SMITHY_ART_LAYOUT:smithy,MORNINGSTAR_SMITHY_ART_IDS:sids,STAR_TOWER_ART_LAYOUT:tower,STAR_TOWER_ART_IDS:tids,STAR_TOWER_OPTIONAL_ART_IDS:optional,paintInteriorArt}=(await runnerImport(resolve('src/world/interiors/moon-deer-art.ts'),{configFile:false})).module;
const ext='art-source/workshop-tower-life-v1',core='art-source/interior-isekai-v1/baked';
const m=JSON.parse(fs.readFileSync(ext+'/baked/interior-art.json','utf8')),old=JSON.parse(fs.readFileSync(core+'/interior-art.json','utf8'));
const staged=Object.fromEntries(['morningstar-smithy','star-tower'].map(id=>[id,JSON.parse(fs.readFileSync('public/assets/ai/interiors/'+id+'/room-art.json','utf8'))]));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
test('nine original workshop and tower pieces are individually staged and old common 93 retained',()=>{
 assert.equal(m.assets.length,9);assert.equal(old.assets.length,93);
 assert.equal(sha(ext+'/original-atlas.png'),m.sources[0].sha256);
 assert.equal(sids.length,23);assert.equal(tids.length,23);
 assert.deepEqual(staged['morningstar-smithy'].assets.map(a=>a.id),sids);
 assert.deepEqual(staged['star-tower'].assets.map(a=>a.id),[...tids,...optional].sort());
 for(const a of m.assets){
  const [x,y,w,h]=a.sourceBBox;assert.ok(x>=0&&y>=0&&x+w<=1278&&y+h<=1230);
  const room=a.id.startsWith('smithy_')?'morningstar-smithy':'star-tower', b=staged[room].assets.find(a2=>a2.id===a.id);assert.ok(b);
  assert.equal(sha(ext+'/baked/'+a.file),a.sourceSha256);assert.equal(b.sourceSha256,a.sourceSha256);
  assert.equal(sha('public/assets/ai/interiors/'+room+'/'+b.file),b.sha256);
  assert.equal(a.logicalWidth-a.artWidth,4);assert.equal(a.logicalHeight-a.artHeight,4);
  for(const other of m.assets.filter(a2=>a2.id!==a.id)){
   const [u,v,sw,sh]=other.sourceBBox;assert.ok(x+w<=u||u+sw<=x||y+h<=v||v+sh<=y);
  }
 }
});
test('forge and teaching art override is independent of real collision props and service anchors',()=>{
 assert.deepEqual(smithy.props.map(p=>[p.id,...p.at]),[
 ['smithy_hearth_forge',71,144],['smithy_closed_bellows',110,132],['smithy_charcoal_bin',38,192],['smithy_water_barrel',89,220],['smithy_anvil_stump',142,151],['smithy_workbench',248,145],['smithy_copper_lantern',291,164],['smithy_ore_crate',275,218],['smithy_ore_crate',44,225]]);
 assert.deepEqual([smithy.service,smithy.forge,smithy.actors.geln],[[168,172],[71,166],[167,131]]);
 assert.deepEqual(tower.props.map(p=>[p.id,...p.at]),[
 ['tower_spellbook_shelf',53,142],['tower_teaching_lectern',148,155],['tower_armillary',252,140],['tower_crystal_pedestal',87,195],['tower_study_table',248,186],['tower_scroll_crate',43,220],['tower_gem_lantern',291,220],['tower_gem_lantern',28,162]]);
 assert.deepEqual([tower.service,tower.actors.luna],[[196,178],[196,142]]);
});
function mock(){
 const calls=[],c={save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(...x){calls.push(['fill',...x,this.globalAlpha,this.fillStyle])},ellipse(){},fill(){},createRadialGradient(){return{addColorStop(){}}},drawImage(im,...x){calls.push(['image',im.id,...x])},translate(){},rotate(t){calls.push(['rotate',t])}};
 return {c,calls};
}
const images=room=>Object.fromEntries(staged[room].assets.map(a=>[a.id,{...a,img:{id:a.id}}]));
test('furnace ambient particles stay independent of actual forge focus, and armillary ring keeps pedestal static',()=>{
 const a=mock(),b=mock(),d=mock(),e=mock();
 paintInteriorArt(a.c,images('morningstar-smithy'),smithy,[],{time:.2,receptionNear:false,focus:null});
 paintInteriorArt(b.c,images('morningstar-smithy'),smithy,[],{time:.2,receptionNear:false,focus:'anvil'});
 const flame=a=>a.calls.filter(v=>v[0]==='image'&&v[1]==='smithy_v2_hearth'&&v.length===10);assert.deepEqual(flame(a),flame(b));assert.equal(flame(a).length,2);assert.ok(!a.calls.some(v=>v[0]==='fill'&&['#ffd18a','#ff953e'].includes(v.at(-1))));assert.ok(b.calls.some(v=>v[0]==='fill'&&v.at(-1)==='#ffe2a0'));assert.ok(!a.calls.some(v=>v[0]==='fill'&&v.at(-1)==='#ffe2a0'));
 paintInteriorArt(d.c,images('star-tower'),tower,[],{time:.2,receptionNear:false});
 paintInteriorArt(e.c,images('star-tower'),tower,[],{time:1.2,receptionNear:false});
 const ring=a=>a.calls.filter(v=>v[0]==='image'&&v[1]==='tower_v2_armillary');
 assert.equal(ring(d).length,2);assert.deepEqual(ring(d),ring(e)); // exact source/body bounds fixed
 assert.notDeepEqual(d.calls.filter(v=>v[0]==='rotate'),e.calls.filter(v=>v[0]==='rotate'));
 assert.equal(d.calls.filter(v=>v[0]==='rotate').length,1);
});
