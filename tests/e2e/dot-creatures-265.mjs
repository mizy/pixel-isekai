// Natural stone guardian: both original lock-distance branches, actual touch avoidance,
// independent skin identity and per-image fallback. Controlled initial position only.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import { observeCreaturePage, withCreaturePreview } from '../../scripts/verify/creature-preview.mjs';

const out=process.argv[2]??'.verify/dot-265',native=process.argv.includes('--native'),broken=process.argv.includes('--broken');
const errors=[],results=[];
if(broken)assert.ok(native,'expected a registered skin for the fault trial');
await mkdir(out,{recursive:true});
await withCreaturePreview(async ({browser,server})=>{
 for(const [width,height] of [[844,390],[568,320]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  await observeCreaturePage(page,errors,broken && 'stone_guardian');
  let materialRequests=0;
  if(process.env.DOT_QUALITY_ATLAS){
   assert.ok(native&&!broken,'candidate requires a healthy native atlas');
   await page.route('**/rigs/stone_guardian-*.png',async r=>{
    materialRequests++;await r.fulfill({contentType:'image/png',body:await readFile(process.env.DOT_QUALITY_ATLAS)});
   });
  }
  try{
   await page.goto(server.resolvedUrls.local[0]);await page.waitForSelector('body[data-ready="1"]');
   const cdp=await page.context().newCDPSession(page);
   const wait=fn=>page.waitForFunction(fn,null,{timeout:5500});
   const read=()=>page.evaluate(()=>{
    const g=window.__pixelIsekai.game,p=g.player,m=window.stone,a=g.sceneSnapshot().actors.find(a=>a.fieldBoss==='stone_guardian');
    return {hp:p.hp,life:m.hp,lock:Math.hypot(m.targetX-m.x,m.targetY-m.y),cast:m.castT,attack:m.attackT,cd:m.attackCd,
     home:[m.x,m.y],hero:[p.x,p.y],actor:a&&{creature:a.creature,lock:[a.lockX,a.lockY]}};
   });
   for(const mode of ['core','ring'])for(const avoid of [false,true]){
    const start=await page.evaluate(({mode,night})=>{
     const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;g.debugSetDayHour(1,night?22:11);
     const m=window.stone=g.monsters.find(m=>m.fieldBoss==='stone_guardian');
     if(!m||m.hp!==148)throw Error('original guardian absent');
     const d=mode==='core'?12:32;
     const dir=[[0,1],[0,-1],[1,0],[-1,0]].find(([dx,dy])=>Array.from({length:41},(_,i)=>i)
      .every(i=>!g.world.circleBlocked(m.x+dx*i,m.y+dy*i,5)));
     if(!dir)throw Error('no actual open approach');
     g.debugWarp((m.x+dir[0]*d-8)/16,(m.y+dir[1]*d-8)/16);
     const s=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(o=>o?.goblin);
     return {hp:g.player.hp,life:m.hp,dir,damage:m.dmg,skin:s?.stone_guardian?.kind??null,ordinary:s?.goblin?.kind??null,
      source:s?.stone_guardian?.image.src??null,clips:s?.stone_guardian?.rig.clips.map(x=>x.id)??[]};
    },{mode,night:process.env.DOT_MATERIAL_NIGHT==='1'});
    assert.equal(start.skin,native&&!broken?'stone_guardian':null);assert.equal(start.ordinary,'goblin');assert.equal(start.damage,15);
    if(start.skin){assert.match(start.source,/stone_guardian-/);for(const id of ['slam_windup','slam_attack','ring_windup','ring_attack'])assert.ok(start.clips.includes(id));}
    await wait(()=>window.stone.castT>0);const lock=await read();assert.equal(lock.actor.creature,'stone_guardian');
    assert.equal(lock.lock,mode==='core'?12:32);assert.equal(lock.lock<18,mode==='core');assert.equal(lock.hp,start.hp);
    const tag=width+'-'+mode+'-'+(avoid?'evade':'stand');
    await page.screenshot({path:out+'/'+tag+'-cast.png'});
    if(avoid){
     const d=mode==='core'?1:-1,stick=await page.locator('#joystick').boundingBox(),x=stick.x+stick.width/2,y=stick.y+stick.height/2;
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
     try{await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+d*start.dir[0]*stick.width/2,y:y+d*start.dir[1]*stick.height/2}]});
      await page.waitForFunction(mode=>{const g=window.__pixelIsekai.game,m=window.stone,p=g.player,v=Math.hypot(p.x-m.x,p.y-m.y);return mode==='core'?v>34:v<13},mode,{timeout:2000});
     }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    }
    await wait(()=>window.stone.attackT>.1);await page.screenshot({path:out+'/'+tag+'-strike.png'});
    await wait(()=>window.stone.attackCd>.8&&!window.stone.attackT);
    const end=await read();assert.equal(end.hp,start.hp-(avoid?0:15));assert.deepEqual(end.home,lock.home);assert.equal(end.life,start.life);
    console.log(width,mode,avoid,lock.lock,end.hp);
    results.push({width,mode,avoid,start,lock,end,materialRequests});
   }
   if(process.env.DOT_QUALITY_ATLAS)assert.ok(materialRequests>0);
   await cdp.detach();
  }finally{await page.close()}
 }
});
assert.deepEqual(errors,[]);
assert.equal(results.length,8);
await writeFile(out+'/receipt.json',JSON.stringify({results,errors},null,2)+'\n');
