import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { observeCreaturePage, withCreaturePreview } from '../../scripts/verify/creature-preview.mjs';

// Actual overworld spawns and night tide lifecycle, controlled initial positioning only.
const dir=process.argv[2]??'.verify/dot-254-257';
const selected=(process.argv[3]??'slime,goblin,eraser').split(',');
const expected=(process.argv[4]??'').split(',');
const broken=process.argv[5];
if(broken)assert.ok(expected.includes(broken)&&selected.includes(broken),'unused texture fault');
await fs.mkdir(dir,{recursive:true});
const errors=[],results=[];
await withCreaturePreview(async ({browser,server}) => {
 for(const [width,height,night] of [[844,390,false],[568,320,true]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  await observeCreaturePage(page, errors, broken);
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForSelector('body[data-ready="1"]');
  // Daylight is a controlled visibility check, not a change to natural night scheduling.
  for(const kind of selected)for(const atNight of kind==='eraser'?[true,false]:[night]){
   const start=await page.evaluate(({kind,night})=>{
    const g=window.__pixelIsekai.game;
    g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;g.debugGiveWeapon('iron_sword');
    g.debugSetDayHour(1,night?22:11);
    if(kind==='eraser'){
     g.debugSetStage(7);
     if(!g.debugCapture('camp')||!g.debugTideNow())throw Error('night tide unavailable');
    }
    const m=window.target=g.monsters.find(m=>m.kind===kind&&!m.elite&&!m.dead&&(kind!=='eraser'||m.role==='tide'));
    if(!m)throw Error('natural spawn '+kind);
    const p=(kind==='eraser'?[[36,0],[-36,0],[0,36],[0,-36]]:kind==='forest_wolf'?[[32,0],[-32,0],[0,32],[0,-32]]:[[8,0],[-8,0],[0,8],[0,-8]]).map(([dx,dy])=>({x:(kind==='eraser'?m.homeX:m.x)+dx,y:(kind==='eraser'?m.homeY:m.y)+dy})).find(p=>!g.world.circleBlocked(p.x,p.y,5));
    if(!p)throw Error('no walkable position');
    g.motion.relocate(p);g.camToPlayer(true);g.motion.advanceProtection(10);
    const skin=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(x=>x?.[kind])?.[kind];
    const actor=g.sceneSnapshot().actors.find(a=>a.creature===kind);
    return {hour:g.hours,hp:g.player.hp,stability:g.strongholds.camp.stability,life:m.hp,skin:skin?.image.src??null,actor:!!actor,damage:m.dmg,pos:[m.x,m.y]};
   },{kind,night:atNight});
   assert.equal(start.hour,atNight?22:11);
   assert.equal(!!start.skin,expected.includes(kind)&&broken!==kind);
   assert.ok(start.actor);
   const label=width+'-'+kind+(kind==='eraser'&&!atNight?'-daylight':'');
   await page.screenshot({path:dir+'/'+label+'-approach.png'});
   await page.waitForFunction(kind=>kind==='eraser'?window.__pixelIsekai.game.tide.damaged:window.target.attackT>0,kind,{timeout:12000});
   await page.screenshot({path:dir+'/'+label+'-attack.png'});
   if(kind==='forest_wolf')await page.waitForFunction(()=>window.target.attackCd>.65,null,{timeout:6000});
   const hit=await page.evaluate(()=>({hp:window.__pixelIsekai.game.player.hp,damage:window.target.dmg,attack:window.target.attackT,stability:window.__pixelIsekai.game.strongholds.camp.stability}));
   if(kind==='eraser'){assert.equal(start.stability-hit.stability,1);assert.equal(hit.hp,start.hp);}
   else assert.equal(start.hp-hit.hp,start.damage);
   results.push({width,kind,start,hit});
   console.log(width,kind,start,hit);
  }
  await page.close();
 }
});
assert.deepEqual(errors, []);
assert.equal(results.length, (selected.length + selected.filter(kind=>kind==='eraser').length) * 2);
await fs.writeFile(dir+'/report.json',JSON.stringify({results,errors},null,2)+'\n');
