import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runnerImport} from 'vite';import {resolve} from 'node:path';
import {load} from './load.mjs';
const {PORTAL_BOOKBINDER,bookbinderDialogue,ST,VALLEY_BRIDGE_MARK,VALLEY_GUARD_MARK,KNIGHT_MARK}=await load('data');
const {planTownDialogue}=await load('dialogue');
const {worldLayout}=(await runnerImport(resolve('src/world/generation/layout.ts'),{configFile:false})).module;
const {createTownDialogue}=(await runnerImport(resolve('src/application/sessions/townDialogue.ts'),{configFile:false})).module;
const initial={opened:false,crossed:false,bridge:false,guard:false,knight:false,self:false};
const text=f=>bookbinderDialogue({...initial,...f}).join('');
test('bookbinder is outside the portal activation radius on the original accessible approach in all layouts',()=>{
 for(const mode of ['base','streets','full']){const w=worldLayout(mode),q=w.query,n=PORTAL_BOOKBINDER,x=n.tx*16+8,y=n.tz*16+8;
  assert.deepEqual(q.npcSpawns.filter(n=>n.id===PORTAL_BOOKBINDER.id),[n]);assert.ok(!q.circleBlocked(x,y,12));assert.ok(w.navigation.reachable(q.playerSpawn.x,q.playerSpawn.y,x,y));assert.ok(w.navigation.reachable(x,y,q.portal.x,q.portal.y));assert.ok(Math.hypot(x-q.portal.x,y-q.portal.y)>85);
  assert.ok(q.objectInteractables.every(o=>Math.hypot(o.x-x,o.y-y)>o.r+30));assert.ok(q.npcSpawns.filter(n=>n.id!==PORTAL_BOOKBINDER.id).every(n=>Math.hypot(n.tx*16+8-x,n.tz*16+8-y)>130));
 }
});
test('no premature spoiler, genuine two choice echoes, missing hidden finale prerequisites and all three locked outcomes',()=>{
 assert.doesNotMatch(text({}),/渡口|断剑|终厅/);assert.match(text({opened:true}),/星界传送门.*渡口/);assert.match(text({opened:true,crossed:true}),/没有墨.*渡口/);
 for(const choice of ['lamp','memory']){const f={opened:true,crossed:true,choice};assert.match(text(f),/断剑/);assert.doesNotMatch(text(f),/终厅现在|北岸也已安静/);assert.match(text({...f,knight:true}),/首厅.*南门/);
  for(const bridge of [false,true])for(const guard of [false,true]){const t=text({...f,knight:true,self:true,bridge,guard});assert.match(t,/终厅/);assert.equal(t.includes('现在也有另一张'),bridge&&guard);assert.equal(t.includes('残线仍待补绘'),!bridge&&guard);assert.equal(t.includes('守卫仍待击败'),bridge&&!guard);}
  for(const [ending,label] of [['studio_home','归乡'],['studio_stay','留在画中'],['studio_beyond','画布之外']]){const t=text({...f,knight:true,self:true,bridge:true,guard:true,ending});assert.match(t,new RegExp('选择了'+label));assert.doesNotMatch(t,/仍待|现在也有另一张/);}
 }
 assert.notEqual(text({opened:true,choice:'lamp'}),text({opened:true,choice:'memory'}));
});
test('session reads only actual original choice and ending marks; dialogue is optional and side-effect-free',()=>{
 const events=[],marks=new Set([KNIGHT_MARK,'studio_self',VALLEY_BRIDGE_MARK,VALLEY_GUARD_MARK,'studio_beyond']);const session={quest:{stage:ST.EPILOGUE,kills:0,portalUsed:true,valleyChoice:'memory'},flags:{epilogue:true,firstPageFinalized:true,fireLearned:true,rewriteUnlocked:true,tidesDefended:0},items:{coin:7,ink:0},equipment:{sword:true},side:'idle',pages:{has:k=>marks.has(k)},say:(name,portrait,lines,finish)=>events.push({name,portrait,lines,finish}),grantReward:()=>assert.fail('reward'),saveNow:()=>assert.fail('save')};
 const d=createTownDialogue(session,()=>assert.fail('settlement'));d.openNpcDialogue(PORTAL_BOOKBINDER);d.openNpcDialogue(PORTAL_BOOKBINDER);assert.deepEqual(events[0],events[1]);assert.equal(events[0].finish,undefined);assert.match(events[0].lines.join(''),/名字.*选择了画布之外/);assert.equal(marks.size,5);assert.deepEqual(session.items,{coin:7,ink:0});
 const plan=planTownDialogue(PORTAL_BOOKBINDER.id,{bookbinder:initial});assert.equal(plan.after,null);assert.equal(plan.kind,'say');
});
