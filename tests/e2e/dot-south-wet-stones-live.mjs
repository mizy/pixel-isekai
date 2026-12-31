import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const out=resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.DOT_CHROME,args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']});
const rows=[],errors=[],expectedFailures=[],assetName='exploration-river-wet-stones-v1',assetFile='river-wet-stones-v1.webp',isAsset=url=>url.endsWith('/'+assetFile);
try{
 for(const [width,height,low,missing] of [[844,390,false,false],[568,320,true,false],[568,320,true,true]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  const requests=[];
  if(missing)await p.route('**/'+assetFile,r=>r.fulfill({status:404,body:'intentional optional waymark missing'}));
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',e=>{if(e.type()!=='error')return;if(missing&&e.location()?.url&&isAsset(e.location().url))expectedFailures.push(e.text());else errors.push(e.text());});
  p.on('requestfailed',r=>{if(missing&&isAsset(r.url()))expectedFailures.push(r.url());else errors.push(r.url());});
  p.on('response',r=>{if(isAsset(r.url()))requests.push(r.status());if(r.status()>=400&&!(missing&&isAsset(r.url())))errors.push(r.url());});
  await p.goto(server.resolvedUrls.local[0]+(low?'?quality=low':''));
  await p.waitForSelector('body[data-ready="1"]',{timeout:90000});
  assert.equal(await p.locator('body').getAttribute('data-renderer'),'webgpu');
  const prefix=width+(missing?'-missing':'-healthy');
  for(const [label,from,to] of [['river-fork',[159,298],[159,299]],['fishing-bend',[158,306],[158,307]]]){
   const initial=await p.evaluate(({from,to,assetName,low})=>{
    const g=window.__pixelIsekai.game;
    g.debugNewGame(0,true);g.debugPlay();g.debugSetStage(3);g.debugSetDayHour(1,low?20:12);
    const pos=([x,y])=>({x:x*16+8,y:y*16+8});const a=pos(from),b=pos(to);
    for(let i=0;i<=10;i++)if(g.world.circleBlocked(a.x+(b.x-a.x)*i/10,a.y+(b.y-a.y)*i/10,6))throw Error('original direct step blocked');
    g.motion.relocate(a);g.camToPlayer(true);g.fadeIn=0;
    const image=g.assets.env?.props?.[assetName]?.[0]?.img,old=g.assets.env?.props?.['river-life-drainage-stones']?.[0]?.img;
    return {a,b,marker:image?[image.naturalWidth,image.naturalHeight]:null,fallback:old?[old.naturalWidth,old.naturalHeight]:null,lowDetail:g.lowDetail,coin:g.items.coin,ink:g.items.ink,stage:g.quest.stage};
   },{from,to,assetName,low});
   assert.deepEqual(initial.marker,missing?null:[60,24]);assert.ok(initial.fallback?.[0]>0);
   if(low)assert.equal(initial.lowDetail,true);
   await p.waitForTimeout(250);
   await p.screenshot({path:join(out,prefix+'-'+label+'.png'),timeout:120000});
   const stick=await p.locator('#joystick').boundingBox();
   const cdp=await p.context().newCDPSession(p);
   const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
   const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;return{x:g.player.x,y:g.player.y,mode:g.mode,area:g.activeSceneId(),coin:g.items.coin,ink:g.items.ink,stage:g.quest.stage};});
   await send('touchStart');let arrived=false;
   try{for(let i=0;i<220;i++){const s=await read();assert.equal(s.mode,'play');assert.equal(s.area,'world');const dx=initial.b.x-s.x,dy=initial.b.y-s.y,d=Math.hypot(dx,dy);if(d<3.5){arrived=true;break;}const k=(d>9?.85:.45)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(20);}}
   finally{await send('touchEnd');await cdp.detach();}
   assert.ok(arrived);const actual=await read();assert.equal(actual.coin,initial.coin);assert.equal(actual.ink,initial.ink);assert.equal(actual.stage,initial.stage);
   rows.push({width,height,low,missing,label,initial,actual,requests:[...requests]});
   console.log('south wet stones actual',prefix,label,JSON.stringify({marker:initial.marker,requests}));
   fs.writeFileSync(join(out,'progress.json'),JSON.stringify({rows,errors,expectedFailures},null,2));
  }
  assert.ok(requests.includes(missing?404:200));
  await p.close();
 }
 assert.equal(rows.length,6);assert.deepEqual(errors,[]);console.log('DOT_SOUTH_STONE_REAL_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'controlled two original wet-stone route starts, actual WebGPU screenshots and true short touch walking; day/night using existing lighting, one missing optional texture, no full journey',rows,errors,expectedFailures},null,2));await browser.close();await server.close();}
