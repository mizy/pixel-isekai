import assert from'node:assert/strict';import {test} from'node:test';import {resolve} from'node:path';import {runnerImport} from'vite';import {load} from './load.mjs';
const {northTravelerClue,POI_BY_ID}=await load('data');
const {createPages}=(await runnerImport(resolve('src/application/sessions/pages.ts'),{configFile:false})).module;
const {createExploration}=(await runnerImport(resolve('src/application/sessions/exploration.ts'),{configFile:false})).module;
const {createAccount}=await load('economy');const {ST}=await load('story');
const id='traveler_north',opened={found:true,opened:true,usedAbs:-999};
test('north traveler reads each existing camp and stone receipt independently, does not affect other POIs',()=>{
 assert.equal(northTravelerClue('traveler_forest',true,true),null);assert.equal(northTravelerClue('camp_north',true,true),null);
 const t=(c,s)=>northTravelerClue(id,c,s).join('');
 assert.match(t(false,false),/岑羽.*自己去看看/);assert.doesNotMatch(t(false,false),/你已经|既歇过/);
 assert.match(t(true,false),/已经在火塘歇过.*断碑/);assert.doesNotMatch(t(true,false),/已经读到/);
 assert.match(t(false,true),/已经读到那半句水声.*月影湖/);assert.doesNotMatch(t(false,true),/已经在火塘/);
 assert.match(t(true,true),/既歇过火塘.*又读过断碑/);
 assert.deepEqual(POI_BY_ID[id].oneTimeReward,{coin:4});assert.match(POI_BY_ID[id].text.join(''),/干粮钱给你.*回断碑.*向东绕回官道/);
});
test('real north traveler handle preserves original settlement and reads actual opened facts upon revisit',()=>{
 let pending,lines,saves=0;const inventory=createAccount();inventory.grant({coin:20});
 const session={mode:'play',poiFound:{[id]:{found:true,opened:false,usedAbs:-999}},quest:{stage:ST.CLEAR},flags:{epilogue:false},pages:createPages(),inventory,player:{hp:70,maxHp:100,mp:20,maxMp:40},motion:{stop(){}},absTime:()=>123,heroPortrait:()=>0,audio:{play(){}},addToast(){},addFloater(){},burst(){},saveNow(){saves++},grantReward(reward){inventory.grant(reward);return 'old'},say(name,portrait,text,done){lines=text;pending=done;session.mode='dialogue'},pressed:()=>false,input:{takeClick:()=>null},vitals:{refill(){assert.fail('new healing')}}};
 Object.assign(session,createExploration(session));const finish=()=>{session.mode='play';const done=pending;pending=undefined;done?.();};
 session.handlePoi(id);assert.match(lines.join(''),/岑羽.*自己去看看/);finish();assert.equal(inventory.read().coin,24);assert.ok(session.poiFound[id].opened);assert.ok(session.pages.has('rescued'));assert.equal(saves,1);
 // Only actual previous opened receipts are inputs; found alone never unlocks a story.
 session.poiFound.camp_north={found:true,opened:false,usedAbs:-999};session.handlePoi(id);assert.match(lines.join(''),/自己去看看/);finish();assert.equal(saves,1);
 session.poiFound.camp_north={...opened,usedAbs:126};session.poiFound.stele_north={...opened};const facts=structuredClone(session.poiFound);session.handlePoi(id);assert.match(lines.join(''),/顺着这条路走就到湖了.*既歇过火塘.*又读过断碑/);finish();assert.deepEqual(session.poiFound,facts);assert.equal(inventory.read().coin,24);assert.equal(saves,1);assert.equal(session.mode,'play');assert.equal(session.quest.stage,ST.CLEAR);
});
