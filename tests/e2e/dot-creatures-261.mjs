// Existing real saved valley states, original guard, no replacement spawn or combat mutation.
// Controlled legal arrival by the guard; real touch actions from then on.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const out=process.argv[4]??'.verify/dot-creatures-261';
const native=process.argv.includes('--native'),broken=process.argv.includes('--broken');
const results=[],errors=[];let verified=false;
await mkdir(out,{recursive:true});const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
try{
 for(const [i,choice] of ['lamp','memory'].entries())for(const scenario of ['stand','evade','brush']){
  const [width,height]=i?[568,320]:[844,390];
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  if(broken)await page.route('**/rigs/valley_guard-*.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('invalid')}));
  page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  page.on('requestfailed',r=>errors.push(r.url()));page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  try{
   await page.goto(server.resolvedUrls.local[0]);await page.waitForSelector('body[data-ready="1"]');
   const wait=fn=>page.waitForFunction(fn,null,{timeout:7000});
   const press=k=>page.keyboard.press(k,{delay:95});
   await page.waitForTimeout(900);await press('s');await press('Enter');
   await wait(()=>window.__pixelIsekai.game.mode==='slots');
   const box=await page.locator('#game-canvas-webgpu').boundingBox();
   const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),tapPanel(page,box,240,194)]);
   await picker.setFiles({name:'valley.json',mimeType:'application/json',buffer:await readFile(process.argv[2+i])});
   await wait(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));await press('Enter');
   await wait(()=>window.__pixelIsekai.game.mode==='play');
   const start=await page.evaluate(({choice,scenario})=>{
    const g=window.__pixelIsekai.game; if(g.activeSceneId()!=='faded-valley'||g.quest.valleyChoice!==choice)throw Error('wrong real save');
    const m=window.guard=g.valley.monsters.find(m=>m.name==='残线守卫'&&!m.dead);
    if(!m||m.hp!==42)throw Error('original living guard missing');
    const q=g.valley.data.query; const p=[[8,0],[-8,0],[0,8],[0,-8]].map(([dx,dy])=>({x:m.x+dx,y:m.y+dy})).find(p=>!q.circleBlocked(p.x,p.y,6));
    if(!p)throw Error('no original walkable approach');
    g.motion.relocate(p);g.camToPlayer(true);g.motion.advanceProtection(10);
    const s=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(o=>o?.goblin);
    return {hp:g.player.hp,life:m.hp,skin:s?.valley_guard?.kind??null,ordinary:s?.goblin?.kind??null,
      source:s?.valley_guard?.image.src??null,clips:s?.valley_guard?.rig.clips.map(x=>x.id)??[],damage:m.dmg,at:[m.x,m.y],scenario};
   },{choice,scenario});
   assert.equal(start.skin,native&&!broken?'valley_guard':null);assert.equal(start.ordinary,'goblin');
   if(start.skin){assert.match(start.source,/valley_guard-/);assert.ok(start.clips.includes('elite_windup')&&start.clips.includes('elite_attack'))}
   const read=()=>page.evaluate(()=>{
    const g=window.__pixelIsekai.game,m=window.guard,p=g.player,a=g.sceneSnapshot().actors.find(a=>a.creature==='valley_guard');
    return {hp:p.hp,life:m.hp,windup:m.eliteWindup,reaction:m.wildReaction??null,stun:m.stunT,cd:m.attackCd,
      target:[m.targetX,m.targetY],hero:[p.x,p.y],actor:a&&{creature:a.creature,windup:a.eliteWindup,reaction:a.wildReaction??null}};
   });
   await wait(()=>window.guard.eliteWindup>0);
   const cast=await read();assert.equal(cast.hp,start.hp);assert.equal(cast.actor.creature,'valley_guard');assert.ok(cast.actor.windup>0);
   const snap=tag=>page.screenshot({path:out+'/'+width+'-'+scenario+'-'+tag+'.png'});
   await snap('windup');
   if(scenario==='brush'){
    await page.locator('[data-act="brush"]').tap({timeout:2000});await wait(()=>window.guard.stunT>0&&!window.guard.eliteWindup);
    const proof=await page.evaluate(async()=>{
     const g=window.__pixelIsekai.game,m=window.guard,t=m.stunT;let strike=false,frames=0;
     while(m.stunT>t-1&&m.stunT>0&&frames<300){await new Promise(requestAnimationFrame);
      const a=g.sceneSnapshot().actors.find(a=>a.creature==='valley_guard');
      if(!a)throw Error('guard vanished');strike||=!!(m.eliteWindup||m.wildReaction||a.eliteWindup||a.wildReaction);frames++;}
     return {hp:g.player.hp,life:m.hp,strike,elapsed:t-m.stunT,frames};
    });assert.equal(proof.hp,start.hp);assert.ok(!proof.strike&&proof.elapsed>=1&&proof.frames>0);
    await snap('cancel');results.push({width,choice,scenario,start,cast,proof});continue;
   }
   if(scenario==='evade'){
    const dir=await page.evaluate(()=>{
     const g=window.__pixelIsekai.game,m=window.guard,p=g.player,q=g.valley.data.query;
     return Array.from({length:8},(_,i)=>{const a=i*Math.PI/4,dx=Math.cos(a),dy=Math.sin(a);
      return {dx,dy,s:Math.hypot(p.x+dx*34-m.targetX,p.y+dy*34-m.targetY),open:[6,12,18,24,30].every(n=>!q.circleBlocked(p.x+dx*n,p.y+dy*n,6))};
     }).filter(d=>d.open).sort((a,b)=>b.s-a.s)[0];
    });assert.ok(dir);
    const cdp=await page.context().newCDPSession(page),stick=await page.locator('#joystick').boundingBox();
    const x=stick.x+stick.width/2,y=stick.y+stick.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    try{await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dir.dx*stick.width*.48,y:y+dir.dy*stick.height*.48}]});
      await wait(()=>{const p=window.__pixelIsekai.game.player,m=window.guard;return Math.hypot(p.x-m.targetX,p.y-m.targetY)>18});
    }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
   }
   await wait(()=>window.guard.wildReaction==='elite_attack');
   const end=await read();assert.equal(end.actor.reaction,'elite_attack');assert.equal(end.life,start.life);
   if(scenario==='evade')assert.equal(end.hp,start.hp);else assert.ok(end.hp<start.hp&&start.hp-end.hp<=start.damage);
   await snap('strike');results.push({width,choice,scenario,start,cast,end});console.log(width,scenario,start.hp,end.hp,start.damage);
  }finally{await page.close()}
 }
 assert.deepEqual(errors,[]);await writeFile(out+'/receipt.json',JSON.stringify({results,errors},null,2)+'\n');verified=true;
}finally{await Promise.race([(async()=>{await browser.close();server.httpServer?.closeAllConnections();await server.close()})(),new Promise(r=>setTimeout(r,5000))]);if(verified)process.exit(0)}
