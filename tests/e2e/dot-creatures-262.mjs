// Actual title import, natural river route, real cast/hit/evasion and independent missing-image fallback.
import assert from 'node:assert/strict';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { tapPanel } from '../../scripts/verify/panelPoint.mjs';
const dir=process.argv[4]??'.verify/dot-creature-262';
const native=process.argv.includes('--native'),broken=process.argv.includes('--broken');
const results=[];let verified=false;
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try{
 for(const [i,choice] of ['lamp','memory'].entries()){

  const [width,height]=i?[568,320]:[844,390];
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  if(broken)await page.route('**/rigs/broken_thread_knight-*.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('invalid')}));
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  page.on('requestfailed',r=>errors.push(r.url()));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  const snap=label=>page.screenshot({path:dir+'/'+width+'-'+label+'.png'});
  const read=()=>page.evaluate(()=>{
    const g=window.__pixelIsekai.game,p=g.player;
    const m=g.valley?.monsters.find(v=>v.fieldBoss==='broken_thread_knight');
    return {x:p.x,y:p.y,hp:p.hp,mode:g.mode,choice:g.quest.valleyChoice,story:g.valleyStoryPrompt(),
      guard:g.valley?.monsters.find(v=>v.name==='残线守卫')?.hp,
      knight:m&&[m.x,m.y,m.hp,m.castT,m.attackT,m.attackCd],reaction:m?.thrustResult??null,view:[g.viewW,g.viewH]};
  });
  try{
   await page.goto(server.resolvedUrls.local[0]);
   await page.waitForSelector('body[data-ready="1"]');
   const wait=fn=>page.waitForFunction(fn,null,{timeout:5500});
   const press=k=>page.keyboard.press(k,{delay:95});
   await page.waitForTimeout(900);
   await press('s');await press('Enter');
   await wait(()=>window.__pixelIsekai.game.mode==='slots');
   const box=await page.locator('#game-canvas-webgpu').boundingBox();
   const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),tapPanel(page,box,240,194)]);
   await picker.setFiles({name:'valley.json',mimeType:'application/json',buffer:await readFile(process.argv[2+i])});
   await wait(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));
   await press('Enter');await wait(()=>window.__pixelIsekai.game.mode==='play');
   await page.waitForTimeout(700);
   const start=await read();
   assert.equal(start.choice,choice);
   assert.deepEqual(await page.evaluate(()=>{
     const image=window.__pixelIsekai.game.assets.sprites.broken_thread_knight;
     return image&&[image.naturalWidth,image.naturalHeight,new URL(image.src).pathname.split('/').pop()];
   }),[1152,384,'broken_thread_knight.png']);

   const skin=await page.evaluate(()=>{
    const g=window.__pixelIsekai.game,id='broken_thread_knight';
    const s=Object.getOwnPropertySymbols(g.assets.sprites).map(k=>g.assets.sprites[k]).find(o=>o?.[id])?.[id];
    return s&&[s.kind,new URL(s.image.src).pathname,s.rig.clips.some(c=>c.id==='parried'),s.rig.clips.some(c=>c.id==='miss')];
   });
   if(native&&!broken){assert.equal(skin?.[0],'broken_thread_knight');assert.match(skin[1],/broken_thread_knight-/);assert.deepEqual(skin.slice(2),[true,true]);}
   else assert.equal(skin,undefined);
   const cdp=await page.context().newCDPSession(page);
   async function walk(tx,tz){
     const stick=await page.locator('#joystick').boundingBox();
     const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:
       [{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
     await send('touchStart');
     try{
       for(let n=0;n<300;n++){
         const s=await read(),dx=tx*16+8-s.x,dy=tz*16+8-s.y,d=Math.hypot(dx,dy);
         assert.equal(s.mode,'play');
         if(d<4)return;
         const k=(d>11?.97:.52)/d;
         await send('touchMove',dx*k,dy*k);
         await page.waitForTimeout(18);
       }
       assert.fail('cannot reach '+[tx,tz]);
     }finally{await send('touchEnd')}
   }
   await walk(78,33);await snap('ferry');
   await walk(80,43);await snap('banner');
   const ready=await read();
   assert.match(ready.story,/挑战/);
   const engage=async()=>{
     await page.locator('[data-act="interact"]').tap({timeout:2000});
     await wait(()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.castT>0));
   };

   const actor=()=>page.evaluate(()=>{
    const g=window.__pixelIsekai.game;
    const a=g.sceneSnapshot().actors.find(a=>a.fieldBoss==='broken_thread_knight');
    return a&&{creature:a.creature,thrustResult:a.thrustResult??null,lock:[a.lockX,a.lockY]};
   });
   await engage();const lock=await actor();assert.equal(lock.creature,'broken_thread_knight');
   await snap('cast');await wait(()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.attackCd>0));
   const hit=await read();assert.equal(ready.hp-hit.hp,18);
   await walk(78,37);assert.equal((await read()).knight,undefined);
   await walk(80,43);await engage();await walk(83,43);
   await wait(()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.attackCd>0));
   const miss=await read();assert.equal(miss.hp,hit.hp);assert.equal(miss.reaction,'miss');
   const reaction=await actor();assert.equal(reaction.creature,'broken_thread_knight');assert.equal(reaction.thrustResult,'miss');
   await snap('miss');
   await walk(78,33);const returned=await read();assert.equal(returned.knight,undefined);assert.equal(returned.guard,start.guard);
   results.push({width,choice,skin:skin??null,lock,hit:ready.hp-hit.hp,miss:hit.hp-miss.hp,reaction,guard:returned.guard});
   console.log(width,choice,results.at(-1));
  }finally{await page.close();}
 }
 assert.deepEqual(errors,[]);await writeFile(dir+'/receipt.json',JSON.stringify({results,errors},null,2)+'\n');verified=true;
}finally{
 const cleanup=(async()=>{await browser.close();server.httpServer?.closeAllConnections();await server.close();})();
 await Promise.race([cleanup,new Promise(resolve=>setTimeout(resolve,5000))]);
 if(verified)process.exit(0);
}
