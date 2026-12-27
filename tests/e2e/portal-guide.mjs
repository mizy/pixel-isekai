import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {readFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';

// Reuse the unmodified exports from natural-seal --resume and natural-valley.
const dir='.verify/portal-guide';
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try{
 for(const [width,height] of [[568,320],[844,390],[960,540]]){
  const touch=width<960;
  for(const [file,expected] of [['natural-ending-epilogue','南 136 格'],['valley-approach-gate','附近'],
    ['valley-approach-ferry',undefined],['valley-lamp-returned',undefined],['valley-memory-returned',undefined]]){
   const buffer=await readFile('.verify/'+file+'.json');
   const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
   try{
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const mode=m=>page.waitForFunction(v=>window.__pixelIsekai.game.mode===v,m,{timeout:6000});
    const press=k=>page.keyboard.press(k,{delay:90});
    await page.waitForTimeout(850);
    await press('s');await press('Enter');await mode('slots');
    const box=await page.locator('canvas').first().boundingBox();
    const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),tapPanel(page,box,240,194,!touch)]);
    await picker.setFiles({name:'test.json',mimeType:'application/json',buffer});
    await page.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'),null,{timeout:5000});
    await press('Enter');await mode('play');
    await page.waitForTimeout(1200);
    if(touch&&file==='natural-ending-epilogue'){
      await page.waitForFunction(()=>window.__pixelIsekai.game.buildHud().navigation,null,{timeout:25000});
    }else await page.keyboard.down('v');
    await page.waitForTimeout(350);
    const state=await page.evaluate(()=>{
      const g=window.__pixelIsekai.game,h=g.buildHud();
      return [h.touch,h.navigation,h.valleyDirection,h.guide,h.questTitle,g.quest.valleyChoice];
    });
    console.log(width,file,state);
    assert.deepEqual(state.slice(0,4),[touch,true,expected,null]);
    if(file!=='valley-approach-ferry')assert.match(state[4],/巡守/);
    await page.screenshot({path:dir+'/'+width+'-'+file+'.png'});
   }finally{await page.close()}
  }
 }
 assert.deepEqual(errors,[]);
}finally{
 console.log(errors);
 await browser.close();server.httpServer.closeAllConnections();await server.close();
}
