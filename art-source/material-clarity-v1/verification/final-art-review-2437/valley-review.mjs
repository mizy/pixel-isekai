// Actual production game original spawns, controlled day/night and legal approach
// points. This is visual review, not combat certification or human play.
import{createRequire}from'node:module';import{resolve,join}from'node:path';import{mkdirSync,writeFileSync}from'node:fs';import assert from'node:assert/strict';
const require=createRequire(process.cwd()+'/package.json'),{chromium}=require('playwright-core'),{preview}=await import(require.resolve('vite'));
const root=resolve(process.argv[2]),out=resolve(process.argv[3]),base='/pixel-isekai/';mkdirSync(out,{recursive:true});
const server=await preview({root,base,preview:{host:'127.0.0.1',port:0,open:false}});let browser;const errors=[],results=[],missing=[];
const coords={ink_moth:[21,36],brush_imp:[64,17],hourglass:[82,15],thread_soldier:[18,14],chroma_leech:[37,26],broken_mask:[77,63]};const requested=Object.keys(coords);
try{browser=await chromium.launch({channel:'chrome'});
 for(const cfg of [{width:844,height:390,night:false,low:false},{width:568,height:320,night:false,low:false},{width:568,height:320,night:true,low:true}]){
  const page=await browser.newPage({viewport:{width:cfg.width,height:cfg.height},hasTouch:true,isMobile:true});page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});page.on('requestfailed',r=>errors.push(r.url()));page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await page.goto(new URL(base,server.resolvedUrls.local[0]).href+(cfg.low?'?quality=low':''));await page.waitForSelector('body[data-ready="1"]');if(cfg.low)assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.lowDetail),true);
  for(const id of requested){
   const st=await page.evaluate(({id,night,coord})=>{
    const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;g.debugSetDayHour(1,night?22:11);
    g.debugSetStage(10);g.story.restore({...g.flags,epilogue:true,endingSeen:true,bossDefeated:true});g.motion.relocate(g.world.portal);if(!g.enterValley())throw Error('gate');const x=coord[0]*16+8,y=coord[1]*16+8;g.motion.relocate({x:x+120,y});g.updateValleyGuard(1/60);const m=g.valley.monsters.find(x=>x.kind===id);const ss=g.sceneSnapshot(),a=ss.actors.find(x=>x.creature===id);
    if(!m)return{missing:true,available:[...new Set(ss.actors.map(x=>x.creature).filter(Boolean))]};
    const pos=[[0,34],[34,0],[0,-34],[-34,0],[24,24],[-24,24]].map(([x,y])=>({x:m.x+x,y:m.y+y})).find(p=>!g.world.circleBlocked(p.x,p.y,5));
    if(!pos)return{missing:true,reason:'no legal approach'};
    g.motion.relocate(pos);g.camToPlayer(true);window.dotReviewMonster=m;
    const skin=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(v=>v?.[id]?.rig)?.[id];
    return{missing:false,id,actor:a?.id??null,source:skin?.image.src??null,skin:skin?.kind??null,spawn:[m.x,m.y],hero:[g.player.x,g.player.y]};
   },{id,night:cfg.night,coord:coords[id]});
   if(st.missing){missing.push({id,...cfg,...st});continue;}assert.equal(st.skin,id);assert.ok(st.source.includes('/rigs/'+id+'-'));
   const shots=[];
   for(const [i,ms]of[80,350].entries()){
    await page.waitForTimeout(ms);
    const frame=await page.evaluate(()=>{const g=window.__pixelIsekai.game,m=window.dotReviewMonster,s=g.sceneSnapshot(),a=s.actors.find(x=>x.creature===m.kind);return {actor:a?.id,type:a?.creature,position:[m.x,m.y],hero:[g.player.x,g.player.y],camera:s.camera,viewport:s.viewport,cast:m.castT,attack:m.attackT,dead:m.dead,hp:g.player.hp,renderer:document.body.dataset.renderer};});
    assert.equal(frame.type,id);assert.ok(!frame.dead&&frame.hp>0);const file=cfg.width+'-'+(cfg.night?'low-night':'day')+'-'+id+'-'+i+'.png';await page.screenshot({path:join(out,file)});shots.push({file,...frame});
   }
   results.push({id,...cfg,st,shots});
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);console.log('CURRENT_VALLEY_VISUAL_REVIEW',results.length,'samples',missing.length,'gaps');
}finally{writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'actual production player-camera original valley map visuals; controlled starting approach, no fake monsters, no claim combat acceptance; gaps listed',requested,results,missing,errors},null,2));await browser?.close();await server.close();}
