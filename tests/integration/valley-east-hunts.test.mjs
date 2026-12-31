import assert from 'node:assert/strict';import {test} from 'node:test';import {setup,VALLEY,normalizeSave,load,runnerImport,resolve} from './valley-fixture.mjs';
const {VALLEY_HUNTS,valleyPigmentLedgerLines,valleyFerryLines}=await load('data');const {createValleyQuery}=(await runnerImport(resolve('src/world/generation/valley.ts'),{configFile:false})).module;const {valleyEastWorkshopMark}=(await runnerImport(resolve('src/world/generation/valley-east-workshop.ts'),{configFile:false})).module;
const point=p=>({x:p.tx*16+8,y:p.tz*16+8});
test('two familiar optional hunts are far from original crossings, ferry and studio, while old workshop ledger stays reachable',()=>{
 const newHunts=VALLEY_HUNTS.filter(m=>m.kind==='paper_crane'||m.kind==='lantern_wisp');assert.deepEqual(newHunts,[{kind:'paper_crane',tx:79,tz:81},{kind:'lantern_wisp',tx:88,tz:74}]);assert.equal(new Set(VALLEY_HUNTS.map(m=>m.kind)).size,VALLEY_HUNTS.length);
 const ledger=point(VALLEY.pigmentLedger);assert.equal(valleyEastWorkshopMark(VALLEY.pigmentLedger.tx,VALLEY.pigmentLedger.tz),'court');
 for(const open of [false,true]){const q=createValleyQuery(open);assert.ok(!q.circleBlocked(ledger.x,ledger.y,6));assert.ok(q.reachable(q.entry.x,q.entry.y,ledger.x,ledger.y));for(const m of newHunts){const p=point(m);assert.ok(!q.circleBlocked(p.x,p.y,24));assert.ok(q.reachable(q.entry.x,q.entry.y,p.x,p.y));assert.ok(q.reachable(p.x,p.y,q.ridgeEast.x,q.ridgeEast.y));for(const old of [VALLEY.ridgeEast,VALLEY.bridgeEast,VALLEY.destination,VALLEY.knightBanner]){const o=point(old);assert.ok(Math.hypot(o.x-p.x,o.y-p.y)>300);}}}
});
test('ledger shows actual observed status and original choice, no invented hunt receipt',()=>{
 const before=valleyPigmentLedgerLines(false,false);assert.match(before.join(''),/纸鹤.*提灯幽灵.*非.*必经|纸鹤.*提灯幽灵.*不是.*必经/);assert.match(before.join(''),/侧闪.*横移/);
 assert.match(valleyPigmentLedgerLines(true,true,'lamp').join(''),/已经认得.*灯火/);assert.match(valleyPigmentLedgerLines(true,true,'memory').join(''),/已经认得.*两面蓝旗/);
 assert.notDeepEqual(valleyPigmentLedgerLines(true,false),valleyPigmentLedgerLines(false,true));assert.match(valleyFerryLines('lamp').join(''),/旧染坊.*并非必经/);
});
for(const choice of ['lamp','memory'])test('regular letter reads old save observation marks and never edits existing choices or awards:'+choice,t=>{
 const {g,writes}=setup(t);const b=g.collectSave(0);g.applySave(normalizeSave({...b,quest:{...b.quest,portalUsed:true,valleyChoice:choice},pages:['seen_paper_crane'],items:{...b.items,coin:20,ink:0}}));g.mode='play';assert.ok(g.enterValley());g.motion.relocate(point(VALLEY.pigmentLedger));const old=g.collectSave(0),n=writes.length;assert.match(g.valleyStoryPrompt(),/画工的账页/);assert.ok(g.interactValleyStory());assert.deepEqual(g.dialogue.lines.map(l=>l.text),valleyPigmentLedgerLines(true,false,choice));g.closeDialogue(false);assert.equal(writes.length,n);assert.deepEqual(g.collectSave(0).pages,old.pages);assert.deepEqual(g.items,old.items);assert.equal(g.quest.valleyChoice,choice);
});
