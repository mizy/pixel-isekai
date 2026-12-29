import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const dir=process.argv[2]??'.verify/dot-creatures-family-isolation';
const registered=new Set((process.argv[3]??'').split(',').filter(Boolean));
const broken=process.argv[4];
const identities=[
 ['slime','slime',null],['slime_king','slime','slime_king'],['moon_water_demon','slime','moon_water_demon'],
 ['forest_wolf','forest_wolf',null],['rift_claw_wolf','forest_wolf','裂爪灰狼'],['wolf_king','forest_wolf','wolf_king'],
 ['goblin','goblin',null],['bandit_leader','goblin','山贼头目'],['forest_giant_goblin','goblin','森林巨哥布林'],
 ['stone_guardian','goblin','stone_guardian']
];
await fs.mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[],results=[];
try{
 for(const [width,height] of [[844,390],[568,320]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>errors.push(r.url()));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
  if(broken)await page.route('**/rigs/'+broken+'-*.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('invalid')}));
  await page.goto(server.resolvedUrls.local[0]);await page.waitForSelector('body[data-ready="1"]');
  for(const [id,kind,variant] of identities){
   const state=await page.evaluate(({id,kind,variant,width})=>{
    const g=window.__pixelIsekai.game;
    g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
    g.debugSetDayHour(1,width===568?22:11);
    const monsters=g.monsters.filter(m=>m.kind===kind&&!m.dead);
    const m=monsters.find(m=>variant===null?!m.elite&&!m.wolfKing&&!m.fieldBoss:
       variant==='wolf_king'?m.wolfKing:m.name===variant||m.fieldBoss===variant);
    if(!m)throw Error('natural spawn missing '+id);
    const pos=[[0,32],[32,0],[0,-32],[-32,0]].map(([x,y])=>({x:m.x+x,y:m.y+y})).find(p=>!g.world.circleBlocked(p.x,p.y,5));
    if(!pos)throw Error('no nearby walkable point '+id);
    g.motion.relocate(pos);g.camToPlayer(true);
    const actor=g.sceneSnapshot().actors.find(a=>a.kind==='monster'&&a.type===kind&&Math.hypot(a.x-m.x,a.y-m.y)<1);
    const index=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(o=>o?.[id]?.rig);
    const skin=index?.[id];
    return {id,kind,variant,actor:actor?.creature,field:actor?.fieldBoss??null,elite:!!m.elite,
      wolfKing:!!m.wolfKing,skin:skin?.kind??null,source:skin?.image.src??null,position:[m.x,m.y]};
   },{id,kind,variant,width});
   assert.equal(state.actor,id);
   assert.equal(state.skin,registered.has(id)&&broken!==id?id:null);
   if(state.skin)assert.ok(new URL(state.source).pathname.includes('/rigs/'+id+'-'));
   await page.screenshot({path:dir+'/'+width+'-'+id+'.png'});
   results.push({width,...state});console.log(width,state);
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
 await fs.writeFile(dir+'/receipt.json',JSON.stringify({results,errors},null,2)+'\n');
}finally{await browser.close();server.httpServer?.closeAllConnections();await server.close();}
