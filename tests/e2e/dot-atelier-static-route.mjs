import assert from 'node:assert/strict';
import fs from 'node:fs';import {resolve,join} from 'node:path';
import {chromium} from 'playwright-core';import {preview} from 'vite';
const out=resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({executablePath:process.env.DOT_CHROME,args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']});
const rows=[],errors=[];
try{for(const [width,height] of [[844,390],[568,320]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:90000});assert.equal(await p.locator('body').getAttribute('data-renderer'),'webgpu');
 const cdp=await p.context().newCDPSession(p);
 const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,p=g.player,r=g.valley?.studio?.room;return{room:r?.key,mode:g.mode,x:p.x,y:p.y,blocked:r?.circleBlocked(p.x,p.y,6),prompt:g.valleyStoryPrompt(),choice:g.quest.valleyChoice,stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink,pages:['valley_knight_defeated','studio_puppet','studio_color','studio_self','studio_home'].filter(id=>g.pages.has(id)),hangs:r?.layout.wallHangs.map(x=>({id:x.id,at:x.at}))};});
 async function snap(label){const state=await read();assert.equal(state.blocked,false);await p.screenshot({path:join(out,width+'-'+label+'.png'),timeout:120000});rows.push({width,height,label,state});fs.writeFileSync(join(out,'progress.json'),JSON.stringify({rows,errors},null,2));console.log(width,label,state.room,state.prompt);}
 const setup=(room,point,marks)=>p.evaluate(({room,point,marks})=>{const g=window.__pixelIsekai.game,s=g.debugDefaultSave(0);s.prologueSeen=true;s.prologueMode='skipped';s.quest={...s.quest,stage:10,portalUsed:true,valleyChoice:'lamp'};s.flags={...s.flags,rewriteUnlocked:true,bossDefeated:true,firstPageFinalized:true,endingSeen:true,epilogue:true};s.player={...s.player,level:8,hp:150,mp:65};s.pages=marks;s.region={id:'faded-valley',studio:room,x:point[0],y:point[1]};s.items={...s.items,coin:20,ink:0};return{imported:g.debugImportSave(JSON.stringify(s),0),loaded:g.debugLoadSlot(0)};},{room,point,marks});
 async function walk(x,y,stop=3){
  const plan=await p.evaluate(([x,y])=>{const g=window.__pixelIsekai.game,b=g.player,q=g.valley.studio.room,step=2,N=2048,id=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],a=id(b.x,b.y),z=id(x,y),queue=[a],prev=new Map([[a,-1]]);
  for(let i=0;i<queue.length&&i<80000&&!prev.has(z);i++)for(const j of [queue[i]+1,queue[i]-1,queue[i]+N,queue[i]-N])if(!prev.has(j)&&!q.circleBlocked(...xy(j),6)){queue.push(j);prev.set(j,queue[i]);}if(!prev.has(z))throw Error('no original route '+x+','+y);
  const list=[];for(let j=z;j!==-1;j=prev.get(j))list.push(xy(j));list.reverse();const corners=[];for(let i=1;i<list.length-1;i++)if((list[i][0]-list[i-1][0])!==(list[i+1][0]-list[i][0]))corners.push(list[i]);corners.push([x,y]);return corners;},[x,y]);
  const stick=await p.locator('#joystick').boundingBox(),send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
  await send('touchStart');try{for(const [a,b] of plan){let arrived=false;for(let i=0;i<700;i++){const s=await read();assert.equal(s.mode,'play');const dx=a-s.x,dy=b-s.y,d=Math.hypot(dx,dy);if(d<(a===x&&b===y?stop:2.3)){arrived=true;break;}const k=(d>12?.98:.45)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(15);}assert.ok(arrived,'stuck '+a+','+b);}}
  finally{await send('touchEnd');await p.waitForTimeout(220);}
 }
 async function enter(to){const before=await read();assert.ok(before.prompt);const b=await p.locator('[data-act="interact"]').boundingBox();await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);await p.waitForFunction(to=>window.__pixelIsekai.game.valley?.studio?.room.key===to,to,{timeout:20000});const after=await read();assert.equal(after.coin,before.coin);assert.equal(after.ink,before.ink);assert.equal(after.choice,before.choice);assert.equal(after.stage,before.stage);}
 const marks=['valley_knight_defeated','studio_puppet'];
 let a=await setup('gallery',[112,208],marks);assert.ok(a.imported&&a.loaded);await p.waitForTimeout(450);let s=await read();assert.equal(s.room,'gallery');assert.ok(s.hangs.some(h=>h.id==='pinned_studies'&&h.at[0]===190));await snap('gallery-entry');
 await walk(112,124);await snap('gallery-turn');await walk(327,104);await snap('gallery-east');await enter('deep');await snap('deep-arrival');
 await walk(240,232);await enter('gallery');await snap('gallery-return');
 a=await setup('finale',[240,200],[...marks,'studio_color','studio_self','studio_home']);assert.ok(a.imported&&a.loaded);await p.waitForTimeout(450);s=await read();assert.equal(s.room,'finale');assert.ok(s.hangs.some(h=>h.id==='gallery_torn_sheet'&&h.at[0]===139));await snap('finale-restored');
 await walk(240,232);await enter('deep');await snap('finale-return');assert.ok((await read()).pages.includes('studio_home'));
 await cdp.detach();await p.close();
 }assert.deepEqual(errors,[]);assert.equal(rows.length,14);console.log('DOT_ATELIER_STATIC_ROUTE_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'controlled precleared original gallery/finale starts, real local route and door interactions, no actual boss or ending replay, current two restored wall hang placements',rows,errors},null,2));await browser.close();await server.close();}
