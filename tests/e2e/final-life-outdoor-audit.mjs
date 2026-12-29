// Final live binding proof for three originally authored outdoor buildings.
// Compare actual cached scenery pixels to drawing the current loaded sprite,
// not a guessed canvas or a new game map; actual day/night screenshots.
import assert from 'node:assert/strict';import fs from 'node:fs';import {fileURLToPath} from 'node:url';import {chromium} from 'playwright-core';import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/final-outdoor-audit';
fs.mkdirSync(out,{recursive:true});
const source=JSON.parse(fs.readFileSync(root+'/art-source/interior-isekai-v1/studies/outdoor-building-props/baked/art.json')).assets;
assert.equal(source.length,3);
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);});
 const rows=[];
 for(const def of source){
  const runtime=await p.evaluate(def=>{const g=window.__pixelIsekai.game,env=g.assets.env,[tx,tz,tw,th]=def.tile,b=g.world.buildings.find(b=>b.tx===tx&&b.tz===tz&&b.tw===tw&&b.th===th),s=env.buildings[def.id];
   if(!b||!s||!s.img.naturalWidth)throw Error('original runtime building/sprite missing: '+def.id);
   const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale,x=tx*16+s.ox,y=tz*16+s.oy,left=Math.floor(x)-8,top=Math.floor(y)-8,zw=Math.ceil(x+w)-left+8,zh=Math.ceil(y+h)-top+8,base=(tz+th)*16,cx=(tx+tw/2)*16;
   const jobs=g.world.visibleDecorations(cx-180,base-180,360,260,[],g.time,false),job=jobs.find(v=>v.x===left&&v.y===top&&v.width===zw&&v.height===zh&&v.sortY===base);
   if(!job)throw Error('actual original art world job missing '+def.id);
   const expected=document.createElement('canvas');expected.width=zw*2;expected.height=zh*2;const e=expected.getContext('2d');e.imageSmoothingEnabled=false;e.setTransform(2,0,0,2,-2*left,-2*top);e.drawImage(s.img,x,y,w,h);
   const actual=job.source.getContext('2d').getImageData(0,0,expected.width,expected.height).data,reference=e.getImageData(0,0,expected.width,expected.height).data;
   let different=0;for(let i=0;i<actual.length;i++)if(actual[i]!==reference[i])different++;
   const alpha=document.createElement('canvas');alpha.width=s.img.naturalWidth;alpha.height=s.img.naturalHeight;const c=alpha.getContext('2d');c.drawImage(s.img,0,0);const pixels=c.getImageData(0,0,alpha.width,alpha.height).data;
   let gutter=0;for(let yy=0;yy<alpha.height;yy++)for(let xx=0;xx<alpha.width;xx++)if((xx<6||yy<6||xx>=alpha.width-6||yy>=alpha.height-6)&&pixels[(yy*alpha.width+xx)*4+3])gutter++;
   let solid=true;for(let j=0;j<th;j++)for(let i=0;i<tw;i++)solid &&=g.world.circleBlocked((tx+i)*16+8,(tz+j)*16+8,6);
   for(const [dx,dy] of [[0,14],[16,14],[-16,14],[0,24],[32,24],[-32,24]])if(!g.world.circleBlocked(cx+dx,base+dy,6)){g.debugWarp((cx+dx-8)/16,(base+dy-8)/16);const v=g.sceneSnapshot().viewport;g.debugCamera(cx-v.width*.5,base-h*.5-v.height*.55);break;}
   return {id:def.id,src:s.img.currentSrc||s.img.src,anchor:[x+def.anchor.x,y+def.anchor.y],expectedAnchor:[cx,base],drawSize:[w,h],decorationId:job.id,sourcePixels:actual.length/4,differentChannels:different,gutterNontransparentPixels:gutter,solid};
  },def);
  assert.equal(runtime.differentChannels,0,def.id+' actual cached art !== approved original loaded sprite');assert.equal(runtime.gutterNontransparentPixels,0);assert.deepEqual(runtime.anchor,runtime.expectedAnchor);assert.ok(runtime.solid);assert.deepEqual(runtime.drawSize,[def.logicalWidth,def.logicalHeight]);assert.match(runtime.src,new RegExp(def.id+'\\.webp$'));
  for(const hour of [12,22]){await p.evaluate(h=>window.__pixelIsekai.game.debugSetDayHour(1,h),hour);await p.waitForFunction(()=>{const g=window.__pixelIsekai.game;return g.bannerT<=.1&&g.fadeIn<=.05},null,{timeout:15000});await p.waitForTimeout(400);await p.screenshot({path:out+'/'+width+'-'+hour+'-'+def.id+'.png'});}
  rows.push(runtime);
 }
 results.push({width,height,rows});await p.close();
}
assert.deepEqual(errors,[]);console.log('PASS current production caches match all three loaded original outdoor source sprites, clear transparent gutter, real day/night');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledLegalCameraAndClock:true},null,2)+'\n');await browser.close();await server.close();}
