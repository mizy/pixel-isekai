import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {load} from './load.mjs';
const {createQuests,readErrands}=await load('quests');
const {normalizeSave,defaultSave}=await load('saves');
const {createEquipment}=await load('equipment');
const {clothingCuts,weaponBase,WEAPON_BY_ID,clothingPatterns,kitBonus}=await load('data');
const {sampleCreature}=await load('animation');
const {creatureIds}=await load('assets');
const json=f=>JSON.parse(readFileSync(f));
const book=json('src/assets/atlases/chapter-one.json');
const dir='public/assets/chapter-one/';
const views=['down','se','right','ne','up','nw','left','sw'];

test('第一章五条支线拒绝越级、错事件与重复交付，跨存档恢复并隔离新游戏',()=>{
 const qs=createQuests();
 assert.equal(qs.errands.talk('vera'),undefined);
 qs.restore({...qs.read(),stage:6});
 const talk=id=>{
   const task=qs.errands.talk(id);
   assert.ok(task,id);
   task.change.apply();
   assert.equal(task.change.valid(),false);
 };
 talk('vera');
 assert.equal(qs.errands.event('missing_herbs','handover_3'),undefined);
 for(const k of [2,0,1]){
   assert.ok(qs.errands.event('missing_herbs','herb_'+k));
   assert.equal(qs.errands.event('missing_herbs','herb_'+k),undefined);
 }
 talk('vera');talk('vera');
 talk('rosa');talk('tom');
 assert.equal(qs.errands.talk('tom'),undefined);
 talk('pip');
 assert.ok(qs.errands.event('tavern_lost_item','inspect_pack'));
 talk('rosa');talk('rosa');
 for(const [actor,id] of [['aila','ruin_folio'],['balo','merchant_boar'],['mira','mira_old_order']]){
   talk(actor);
   assert.equal(qs.errands.event(id,'report'),undefined);
   assert.ok(qs.errands.event(id,actor==='balo'?'target_defeated':'inspect_target'));
   talk(actor);talk(actor);
   assert.equal(qs.errands.talk(actor),undefined);
 }
 const snapshot=qs.read();
 const saved=normalizeSave({...defaultSave(),quest:snapshot});
 assert.deepEqual(saved.quest.errands,snapshot.errands);
 assert.deepEqual(readErrands({missing_herbs:'forged',other:'closed'},6),{});
 qs.reset();assert.equal(qs.read().errands,undefined);
 qs.restore(saved.quest);assert.deepEqual(qs.read().errands,snapshot.errands);
});
test('35 套怪物八向骨架、纹理、动作抽帧及退场',()=>{
 assert.equal(creatureIds.length,35);
 for(const id of creatureIds){
   const {rig,file,hash}=json(dir+id+'.json');
   const bytes=readFileSync('public/assets/monsters/rigs/'+file);
   assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);
   for(const p of Object.values(rig.parts)){
     assert.ok(p.x+p.width<=bytes.readUInt32BE(16)&&p.y+p.height<=bytes.readUInt32BE(20),id);
   }
   assert.ok(rig.views.ne&&rig.views.se,id);
   assert.ok(rig.clips.some(c=>c.id==='death'&&!c.loop),id);
   for(const c of rig.clips)for(const v of views){
     const diagonal=v.length===2?(v.startsWith('s')?'se':'ne'):undefined;
     const dir=diagonal?(v.endsWith('w')?'left':'right'):v;
     const nodes=sampleCreature(rig,{dir,diagonal,clip:c.id,frame:c.frames*.5});
     assert.ok(nodes.length&&nodes.every(n=>[n.x,n.y,n.rotation].every(Number.isFinite)&&(!n.bone.part||rig.parts[n.bone.part])),id+'/'+c.id);
   }
 }
});
test('正式动作图集中的注册项都可以采样，分件落在纹理内',()=>{
 for(const {key,actions} of Object.values(book.projects).flat()){
   const {cuts,poses,texture,joints}=json(dir+key+'.json');
   const bytes=readFileSync(dir+(texture??key+'.png'));
   cuts.forEach(([x,y,w,h],i)=>{
     if(x===undefined)assert(Object.values(joints).some(view=>view[i]?.length===3),key);
     else assert.ok(w>0&&h>0&&x>=0&&y>=0&&x+w<=bytes.readUInt32BE(16)&&y+h<=bytes.readUInt32BE(20),key);
   });
   for(const view of Object.keys(poses).length===1?['down']:views)for(const action of actions){
     const c=poses[view]?.[action];
     assert.equal(c?.frames.length,Math.ceil(c.duration/40),key);
     for(const layer of c.frames.flat())assert.ok(cuts[layer[0]]&&layer.every(Number.isFinite),key);
   }
 }
});
test('新增武器使用同流派价格，衣装制作、穿戴及存档不冒领银鬃套装',()=>{
 const weapons=Object.entries(book.gear).filter(([,art])=>art.base);
 assert.equal(weapons.length,15);
 for(const [id,{base}] of weapons){
   assert.equal(weaponBase(id),base);
   assert.equal(WEAPON_BY_ID[id].price,WEAPON_BY_ID[base].price);
 }
 const gear=createEquipment();
 for(const id of ['moon-coat','mage-trousers']){
   assert.ok(clothingPatterns[id]);
   assert.equal(gear.workOnKit(id,()=>.5),'');
   assert.equal(gear.workOnKit('wear',()=>.5),'');
 }
 const {equipment:{kit}}=normalizeSave({...defaultSave(),...gear.read()});
 assert.deepEqual(clothingCuts(kit),['moon-coat','mage-trousers']);
 assert.equal(kitBonus(kit).silver,0);
});
