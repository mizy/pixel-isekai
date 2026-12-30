import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
for(const dir of ['.shots','.verify'])mkdirSync(dir,{recursive:true});
const s=await preview({preview:{host:'127.0.0.1',port:0}});
const report={checks:[],console:[],network:[],errors:[]};
let browser;
try{
 browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:740,height:360},hasTouch:true,isMobile:true});
 page.on('console',m=>{if(['error','warning'].includes(m.type()))report.console.push(m.text())});
 page.on('pageerror',e=>report.errors.push(String(e)));
 page.on('response',r=>{if(r.status()>=400)report.network.push([r.url(),r.status()])});
 page.on('requestfailed',r=>report.network.push([r.url(),r.failure()]));
 await page.goto(s.resolvedUrls.local[0]);
 await page.waitForSelector('body[data-ready="1"]');
 const run=(fn)=>page.evaluate(fn);
 const wait=ms=>page.waitForTimeout(ms);
 const shot=async name=>{await wait(350);await page.screenshot({path:'.shots/pages-'+name+'.png'})};
 const check=(label,value)=>{report.checks.push([label,value]);console.log(label,value);assert.ok(value)};
 const warp=async(x,y,h=10)=>{await page.evaluate(([x,y,h])=>{
  const g=window.__pixelIsekai.game;
  g.debugPlay();g.debugSetDayHour(1,h);g.debugWarp(x,y);
 },[x,y,h]);await wait(180)};
 const use=async(id)=>{
  const found=await run(()=>window.__pixelIsekai.game.findInteractable()?.id);
  check(id,found===id || (console.log('found',found),false));
  if(id==='page_bridge')await page.locator('[data-act="interact"]').tap();
  else await page.keyboard.press('e');
  await wait(260);
  check('dialogue',await run(()=>window.__pixelIsekai.game.mode==='dialogue'));
 };
 await run(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugGrantInk(24)});
 await wait(1600);
 report.renderer=await run(()=>document.body.dataset.renderer);
 check('WebGPU',report.renderer.includes('webgpu'));
 await shot('landscape');
 await page.setViewportSize({width:360,height:740});await shot('portrait');
 await page.setViewportSize({width:740,height:360});await wait(500);
 check('bridge blocks before painting',await run(()=>{
   const g=window.__pixelIsekai.game;
   const p={x:2568,y:2581};
   g.activeCollision().moveWithCollision(p,0,-3,5);
   return p.y===2581;
 }));
 await use('page_bridge');
 check('bridge traversable',await run(()=>{
   const g=window.__pixelIsekai.game;
   const p={x:2568,y:2581};
   g.activeCollision().moveWithCollision(p,0,-3,5);
   return p.y===2578;
 }));
 await warp(160,160);await shot('bridge');
 check('bridge',await run(()=>window.__pixelIsekai.game.pages.drawn('bridge')));
 for(const [x,y,id] of [[157,160,'stone'],[157,157,'tree'],[160,157,'lamp']]){
  await warp(x,y);await use('page_'+id);
 }
 await warp(160,163,14);await shot('rain');
 await warp(165,140);await use('page_home');await shot('home');
 await warp(262,169);await use('page_vine');
 await warp(262,164);await use('page_cave');
 await warp(276,200,23);await use('page_vendor');
 await warp(192,68,22);await shot('lake');
 await page.keyboard.down('w');await wait(2050);await page.keyboard.up('w');await wait(50);
 report.lake=await run(()=>window.__pixelIsekai.game.player.y);
 check('lake walking',report.lake<1080);
 await warp(192,56,22);await use('page_moon');
 await warp(160,163,23);await shot('relics');
 const before=await run(()=>{const g=window.__pixelIsekai.game;g.saveNow();return g.collectSave(0).pages});
 check('persistent',await run(()=>{const g=window.__pixelIsekai.game;g.debugLoadSlot(0);return ['pet','staff','cloak','brush','vine'].every(k=>g.pages.has(k))}));
 report.save=before;
 check('elite ring and staff volley',await run(()=>{
    const g=window.__pixelIsekai.game;
    g.debugPlay();
    const elite=g.monsters.find(m=>m.elite&&!m.dead);
    g.damageMonster(elite,10000,'skill');
    const n=g.projectiles.length;
    g.castFireball();
    return g.pages.has('ring')&&g.projectiles.length===n+3;
 }));
 check('anchor',await run(()=>{
   const g=window.__pixelIsekai.game;
   g.debugSetStage(7);
   const ok=g.debugCapture('camp');
   g.debugGrantInk(12);
   return ok;
 }));
 await warp(160,160);
 await use('page_bridge');
 await run(()=>{const g=window.__pixelIsekai.game;g.debugPlay();g.debugSetDayHour(1,23.9999)});
 await wait(500);
 check('midnight protects finalized bridge only',await run(()=>{
   const g=window.__pixelIsekai.game;
   return g.day===2 && g.pages.has('bridge') && !g.pages.drawn('tree');
 }));
 await warp(160,163);
 check('fatal rewind preserves inventory and quest',await run(()=>{
   const g=window.__pixelIsekai.game;
   for(let i=0;i<200;i++)g.update(1/60);
   const hp=g.player.hp;
   const ink=g.items.ink;
   const stage=g.quest.stage;
   g.damagePlayer(10000,null);
   return g.mode==='play'&&g.player.hp===hp&&g.items.ink===ink&&g.quest.stage===stage&&g.collectSave(0).pageCooldowns.ring>0;
 }));
 check('rewind cooldown survives load',await run(()=>{
   const g=window.__pixelIsekai.game;
   g.saveNow();g.debugLoadSlot(0);
   return g.collectSave(0).pageCooldowns.ring>0;
 }));

 check('town hours, stall navigation and reader',await run(()=>{
  const g=window.__pixelIsekai.game;
  g.debugNewGame(1,true);
  g.debugClock(22);g.debugTalk('balo');
  if(g.mode!=='dialogue')return false;
  g.debugPlay();g.debugClock(10);g.debugTalk('balo');
  if(g.mode!=='shop')return false;
  g.debugPlay();
  for(let i=0;i<780;i++)g.update(1/60);
  return g.buildHud().navigation&&document.querySelector('output')!==null;
 }));
 check('trip home and dialogue bonds',await run(()=>{
  const g=window.__pixelIsekai.game;
  for(const id of ['mira','luna','geln']){
    g.debugPlay();
    const target=g.interactables.find(it=>it.id==='npc_'+id);
    g.debugWarp((target.x-8)/16,(target.y-8)/16);
    g.interact(target);
    if(!g.pages.has('bond_'+id+'_1'))return false;
    g.debugPlay();
  }
  g.debugObject('poi_traveler_forest');
  g.closeDialogue(true);
  return g.pages.has('rescued');
 }));
 await warp(167,181);
 await use('page_return');
 await shot('traveler');
 check('blade echoes, brush copies and pet ending',await run(()=>{
  const g=window.__pixelIsekai.game;
  g.debugPlay();
  // Dialogue protects the player. Rejected hits must not trigger the brush.
  if(g.player.invulnT>0){
    const hp=g.player.hp;
    g.damagePlayer(8,null);
    if(g.player.hp!==hp||g.pages.canUndo())return false;
  }
  for(let i=0;i<190;i++)g.update(1/60);
  g.debugGrantInk(8);
  for(const id of ['bridge','stone','tree','lamp'])g.pages.paint(id,0,()=>g.inventory.spend({ink:1}));
  g.pages.relics.award('blade');
  g.pages.relics.award('brush');
  const m=g.debugSpawnMonster('slime',40,0,100);
  g.damageMonster(m,10,'sword');
  const before=m.hp;
  g.updateProjectiles(.45);
  if(m.hp>=before)throw Error(JSON.stringify(['blade',before,m.hp,g.pages.save(),m.dead,g.activeMonsters().includes(m)]));
  const hp=m.hp;
  g.damagePlayer(8,m);
  g.updateProjectiles(.45);
  if(m.hp>=hp)throw Error(JSON.stringify(['brush',hp,m.hp,g.player.hp,g.player.invulnT]));
  g.damageMonster(m,1000,'skill');
  const goblin=g.debugSpawnMonster('goblin',30,0,1);
  g.damageMonster(goblin,100,'skill');
  return g.pages.has('seen_goblin')&&g.pages.has('seen_slime');
 }));
 const ink=await run(()=>window.__pixelIsekai.game.items.ink);
 await page.keyboard.press('e');await wait(300);
 check('undo costs one ink and preserves kills',await run(()=>{
   const g=window.__pixelIsekai.game;
   return g.pages.has('seen_goblin')&&g.pages.timers().undo>0&&g.player.hp===g.player.maxHp;
 })&&await run(()=>window.__pixelIsekai.game.items.ink)===ink-1);
 await warp(165,140);
 await use('page_home');
 check('tail',await run(()=>window.__pixelIsekai.game.pages.has('tail')));
 await shot('tail');
 check('clean',!report.errors.length&&!report.network.length&&!report.console.length);
}finally{
 writeFileSync('.verify/living.json',JSON.stringify(report,null,2));
 await browser?.close();await s.close();
}
