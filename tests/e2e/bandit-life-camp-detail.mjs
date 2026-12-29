// Existing real WebGPU POIs captured away from the player/tooltip, not a
// generated preview. Controlled camera and clock only; original monsters,
// camp state, actual pure flame renderer all stay live.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/bandit-life-camp-detail';
fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const records=[],errors=[];
try {
 for(const [width,height] of [[568,320],[844,390]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
  for(const [tx,tz,label] of [[300,176,'bandit'],[176,298,'river'],[96,80,'creek']])for(const hour of [12,22]){
   const st=await p.evaluate(([tx,tz,h])=>{
    const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;g.debugSetDayHour(1,h);
    const candidate=[[tx,tz-4],[tx-4,tz],[tx+4,tz],[tx,tz+4],[tx-3,tz-3],[tx+3,tz-3]].find(([x,z])=>!g.world.circleBlocked(x*16+8,z*16+8,6)&&!g.pages.blocked(x*16+8,z*16+8,6));
    if(!candidate)throw Error('no legal original position');
    g.debugWarp(...candidate);g.debugCamera((tx+.5)*16-g.viewW/2,(tz+.5)*16-g.viewH/2);
    return {player:[g.player.x,g.player.y],camera:[g.viewW,g.viewH],renderer:document.body.dataset.renderer};
   },[tx,tz,hour]);
   assert.equal(st.renderer,'webgpu');await p.waitForTimeout(650);
   const file=width+'-'+hour+'-'+label+'.png';await p.screenshot({path:out+'/'+file});records.push({width,height,label,hour,file,...st});
  }
  await p.close();
 }
 assert.deepEqual(errors,[]);assert.equal(records.length,12);console.log('PASS two-width actual original three camps at matching day/night controlled camera');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({records,errors,controlledCameraAndClock:true},null,2)+'\n');await browser.close();await server.close();}
