// Real overworld elite spawns. Initial controlled positioning only; live movement,
// public snapshots, windup/contact and the single corrupted atlas are exercised.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import { installAtlasProbe } from './creature-quality-probe.mjs';
import { observeCreaturePage, withCreaturePreview } from '../../scripts/verify/creature-preview.mjs';
const out=process.argv[2]??'.verify/dot-creatures-258-260';
const native=process.argv.includes('--native');
const broken=process.argv.find(s=>s.startsWith('--broken='))?.split('=')[1];
const ids=[['rift_claw_wolf','裂爪灰狼','forest_wolf',26],['bandit_leader','山贼头目','goblin',17],['forest_giant_goblin','森林巨哥布林','goblin',34]];
const selected=ids.filter(([id])=>!process.env.DOT_ELITE_IDS||process.env.DOT_ELITE_IDS.split(',').includes(id));
assert.ok(selected.length && (!process.env.DOT_ELITE_IDS || selected.length===process.env.DOT_ELITE_IDS.split(',').length),'unknown or duplicate elite selection');
if(broken)assert.ok(native && selected.some(([id])=>id===broken),'unused elite texture fault');
await mkdir(out,{recursive:true});
const errors=[],results=[];
await withCreaturePreview(async ({browser,server}) => {
 for(const [width,height] of [[844,390],[568,320]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  try{
   const requests=await installAtlasProbe(page,process.env.DOT_MATERIAL_SUBJECT??'bandit_leader',native,broken,selected.map(([id])=>id));
   await observeCreaturePage(page, errors, broken);
   await page.goto(server.resolvedUrls.local[0]+(process.env.DOT_MATERIAL_LOW==='1'?'?quality=low':''));await page.waitForSelector('body[data-ready="1"]');
   if(process.env.DOT_MATERIAL_LOW==='1')assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.lowDetail),true);
   const cdp=await page.context().newCDPSession(page);
   const wait=fn=>page.waitForFunction(fn,null,{timeout:7000});
   const read=()=>page.evaluate(()=>{
    const g=window.__pixelIsekai.game,m=window.elite,p=g.player;
    const a=g.sceneSnapshot().actors.find(a=>a.creature===window.eliteId);
    return {hp:p.hp,damage:m.dmg,life:m.hp,windup:m.eliteWindup,cast:m.castT,reaction:m.wildReaction??null,
      actor:a&&{creature:a.creature,windup:a.eliteWindup,reaction:a.wildReaction??null,attack:a.animation.attackT},
      age:m.reactionAge??null,attack:m.attackT,stun:m.stunT,cd:m.attackCd,target:[m.targetX,m.targetY],foe:[m.x,m.y],hero:[p.x,p.y]};
   });
   for(const [id,name,kind,radius] of selected){
    for(const scenario of ['stand','evade','brush']){
     // The original wolf enters ordinary pounce first; wait for this rather
     // than injecting eliteWindup or replacing its natural behavior.
     const skin=await page.evaluate(({id,name,kind,scenario,night})=>{
      const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
      if(scenario==='brush')g.story.unlockRewrite();
      g.debugSetDayHour(1,night?22:11);
      const m=window.elite=g.monsters.find(m=>m.kind===kind&&m.elite&&m.name===name&&!m.dead); window.eliteId=id;
      if(!m)throw Error('natural elite missing '+id);
      if(kind==='forest_wolf')g.debugWarp((m.x-8)/16,(m.y-8)/16);
      else{
       const p=[[8,0],[-8,0],[0,8],[0,-8]].map(([dx,dy])=>({x:m.x+dx,y:m.y+dy}))
        .find(p=>!g.world.circleBlocked(p.x,p.y,6));
       if(!p)throw Error('no natural approach '+id);g.motion.relocate(p);g.camToPlayer(true);
      }
      const s=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(o=>o?.[kind]);
      return {skin:s?.[id]?.kind??null,source:s?.[id]?.image.src??null,ordinary:s?.[kind]?.kind??null,
       clips:s?.[id]?.rig.clips.map(c=>c.id)??[]};
     },{id,name,kind,scenario,night:process.env.DOT_MATERIAL_NIGHT==='1'});
     assert.equal(skin.skin,native&&broken!==id?id:null);assert.equal(skin.ordinary,kind);
     if(skin.skin){assert.match(skin.source,new RegExp('/rigs/'+id+'-'));assert.ok(skin.clips.includes('elite_windup')&&skin.clips.includes('elite_attack'));}
     if(kind==='forest_wolf'){
      await wait(()=>window.elite.castT>0);
      await page.evaluate(()=>{const g=window.__pixelIsekai.game,m=window.elite;
       for(const [dx,dy] of [[20,0],[-20,0],[0,20],[0,-20]]){
        if(g.world.circleBlocked(m.x+dx,m.y+dy,6))continue;
        g.debugWarp((m.x+dx-8)/16,(m.y+dy-8)/16);return;
       }throw Error('no space beside wolf');});
     }
     await wait(()=>window.elite.eliteWindup>0);const start=await read();
     assert.equal(start.hp,60);assert.equal(start.actor.creature,id);assert.ok(start.actor.windup>0);
     let cueFrames=null;
     if(scenario==='stand'){
      await page.screenshot({path:out+'/'+width+'-'+id+'-windup.png'});
      if(process.env.DOT_ELITE_CUE_REVIEW==='1'){
       const earlyAfter=await read();
       await wait(()=>window.elite.eliteWindup>0&&window.elite.eliteWindup<=.15);
       const finalBefore=await read();await page.screenshot({path:out+'/'+width+'-'+id+'-windup-final.png'});
       cueFrames={earlyBefore:start,earlyAfter,finalBefore,finalAfter:await read()};
      }
     }
     if(scenario==='brush'){
      await page.locator('[data-act="brush"]').tap({timeout:2000});await wait(()=>window.elite.stunT>0&&!window.elite.eliteWindup);
      const stopped=await page.evaluate(async()=>{
       const g=window.__pixelIsekai.game,m=window.elite,t=m.stunT;let strike=false,frames=0;
       while(m.stunT>t-1&&m.stunT>0&&frames<300){
        await new Promise(requestAnimationFrame);
        const a=g.sceneSnapshot().actors.find(a=>a.creature===window.eliteId);
        if(!a)throw Error('missing cancelled actor');
        strike||=!!(m.eliteWindup||m.wildReaction||a.eliteWindup||a.wildReaction);frames++;
       }return {elapsed:t-m.stunT,strike,hp:g.player.hp,frames,tried:g.flags.rewriteTried};
      });assert.ok(stopped.tried&&stopped.elapsed>=1&&!stopped.strike&&stopped.frames>0);assert.equal(stopped.hp,60);
      await page.screenshot({path:out+'/'+width+'-'+id+'-cancel.png'});results.push({width,id,scenario,skin,start,stopped,materialRequests:requests(id)});continue;
     }
     let evadeGoal=null;
     if(scenario==='evade'){
      if(id==='bandit_leader')await wait(()=>window.elite.eliteWindup<=.48&&window.elite.eliteWindup>0);
      const dir=await page.evaluate(({id,radius})=>{
       const g=window.__pixelIsekai.game,m=window.elite,p=g.player;
       const x=id==='bandit_leader'?m.targetX:m.x,y=id==='bandit_leader'?m.targetY:m.y;
       return Array.from({length:8},(_,i)=>{const a=i*Math.PI/4,dx=Math.cos(a),dy=Math.sin(a);
        return {dx,dy,s:Math.hypot(p.x+dx*(radius+18)-x,p.y+dy*(radius+18)-y),
        open:[6,12,18,24,30,36].every(d=>!g.world.circleBlocked(p.x+dx*d,p.y+dy*d,6))};
       }).filter(a=>a.open).sort((a,b)=>b.s-a.s)[0];
      },{id,radius});assert.ok(dir,'no unobstructed evade direction');evadeGoal=dir;
      const box=await page.locator('#joystick').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      try{
       await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dir.dx*box.width*.48,y:y+dir.dy*box.height*.48}]});
       await page.waitForFunction(({id,radius})=>{const g=window.__pixelIsekai.game,m=window.elite,p=g.player;const dist=Math.hypot(p.x-(id==='bandit_leader'?m.targetX:m.x),p.y-(id==='bandit_leader'?m.targetY:m.y));if(dist>radius+3){window.dotEliteReached={distance:dist,windup:m.eliteWindup,cast:m.castT,age:m.reactionAge??null,attack:m.attackT,hp:p.hp};return true;}return false;},{id,radius},{timeout:2500});
      }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
     }
     await wait(()=>window.elite.wildReaction==='elite_attack');const end=await read();
     assert.equal(end.actor.creature,id);assert.equal(end.actor.reaction,'elite_attack');
     if(start.hp-end.hp!==(scenario==='evade'?0:start.damage)){
      const reached=await page.evaluate(()=>window.dotEliteReached??null);
      const fail={width,id,scenario,start,end,evadeGoal,reached,skin,errors};
      await page.screenshot({path:out+'/'+width+'-'+id+'-'+scenario+'-failure.png'});
      await writeFile(out+'/failure.json',JSON.stringify(fail,null,2)+'\n');console.log('ACTUAL_CONTACT_FAILURE',JSON.stringify(fail));
     }
     assert.equal(start.hp-end.hp,scenario==='evade'?0:start.damage);
     await page.screenshot({path:out+'/'+width+'-'+id+'-'+scenario+'.png'});
     results.push({width,id,scenario,skin,start,end,materialRequests:requests(id),...(cueFrames?{cueFrames:{...cueFrames,impact:end,impactAfter:await read()}}:{})});console.log(width,id,scenario,start.hp,end.hp,start.damage);
    }
   }
   await cdp.detach();
   if(process.env.DOT_QUALITY_ATLAS)assert.ok(requests()>0);
  }finally{await page.close()}
 }
});
assert.deepEqual(errors, []);
assert.equal(results.length, selected.length * 6);
await writeFile(out+'/receipt.json',JSON.stringify({results,errors},null,2)+'\n');
