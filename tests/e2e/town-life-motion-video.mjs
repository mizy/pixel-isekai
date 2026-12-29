// Actual rendered viewport screenshots at 8fps (the native scenery rate).
// Playwright recordVideo on this GPU has gray strips, so capture the full
// real WebGPU viewport instead, with exact monotonic cadence and crop metadata.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/town-motion-real-frames';
fs.mkdirSync(out,{recursive:true});const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{
 const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);});
 await p.waitForFunction(()=>{const g=window.__pixelIsekai.game;return g.bannerT<=.1&&g.fadeIn<=.05},null,{timeout:12000});
 const anchors=await p.evaluate(()=>{const st=window.__pixelIsekai.game.world.stalls;return [['bakery-cart',(st[2].tx+1.5)*16,(st[2].tz+2)*16],['bread-barrel',(st[3].tx+1.5)*16,(st[3].tz+2)*16],['guild-sign',156.3*16+8,155.7*16+8],['tiered-planters',150*16+8,153*16+8],['apple-crate',165.2*16+8,158.4*16+8]]});
 for(const [id,x,y] of anchors){
  await p.evaluate(([id,x,y])=>{const g=window.__pixelIsekai.game,a=g.assets.env.props['town-life-'+id][0],view=g.sceneSnapshot().viewport;
   for(const [dx,dy] of [[0,26],[24,26],[-24,26],[32,0],[-32,0],[0,-48],[48,48],[-48,48]]){
    if(g.world.circleBlocked(x+dx,y+dy,6))continue;
    g.debugWarp((x+dx-8)/16,(y+dy-8)/16);g.debugCamera(x-view.width*.5,y+a.oy+a.img.naturalHeight/g.assets.env.hdScale*.5-view.height*.57);return;
   }throw Error('no legal camera '+id);
  },[id,x,y]);await p.waitForTimeout(1800);
  const bounds=await p.evaluate(([id,x,y])=>{const g=window.__pixelIsekai.game,s=g.sceneSnapshot(),a=g.assets.env.props['town-life-'+id][0],w=a.img.naturalWidth/g.assets.env.hdScale,h=a.img.naturalHeight/g.assets.env.hdScale;
   const sx=innerWidth/s.viewport.width,sy=innerHeight/s.viewport.height;
   const l=Math.floor((x+a.ox-s.camera.x)*sx)-5,t=Math.floor((y+a.oy-s.camera.y)*sy)-5;
   return {left:l,top:t,width:Math.ceil(w*sx)+10,height:Math.ceil(h*sy)+10,scene:s.sceneId,hero:[g.player.x,g.player.y]};
  },[id,x,y]);assert.equal(bounds.scene,'world');assert.ok(bounds.left>=0&&bounds.top>=0&&bounds.left+bounds.width<=844&&bounds.top+bounds.height<=390);
  const dir=out+'/'+id;fs.mkdirSync(dir,{recursive:true});const start=performance.now(),times=[];
  for(let i=0;i<32;i++){
   const wait=start+i*125-performance.now();if(wait>0)await p.waitForTimeout(wait);
   times.push(performance.now()-start);await p.screenshot({path:dir+'/'+String(i).padStart(3,'0')+'.png'});
  }
  assert.ok(times.at(-1)-times[0]<4300,'capture exceeds cadence '+id);
  results.push({id,bounds,frames:32,times});
 }
 await p.close();assert.deepEqual(errors,[]);console.log('PASS 160 real full viewport frames, 5 native motion scenes, no synthetic animation or video gray-strip rendering');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,frameRate:8,source:'actual WebGPU full viewport screenshots; camera framing is controlled'},null,2)+'\n');await browser.close();await server.close();}
