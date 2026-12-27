import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';

export async function runRoute(buffer,out,run,{touch=false}={}){
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:touch?{width:568,height:320}:{width:844,height:390},hasTouch:touch,isMobile:touch});
const errors=[],trace=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
page.on('requestfailed',r=>errors.push(r.url()));
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
const press=k=>page.keyboard.press(k,{delay:95});
const wait=fn=>page.waitForFunction(fn,null,{timeout:5000});
const down=new Set();
async function keys(next=''){
 const want=new Set(next.split(' ').filter(Boolean));
 for(const k of down)if(!want.has(k)){await page.keyboard.up(k);down.delete(k)}
 for(const k of want)if(!down.has(k)){await page.keyboard.down(k);down.add(k)}
}
const shot=label=>page.screenshot({path:out+'-'+label+'.png'});
try{
 await page.goto(server.resolvedUrls.local[0]);
 await page.waitForSelector('body[data-ready="1"]');
 await page.waitForTimeout(900);
 await press('s');await press('Enter');
 await wait(()=>window.__pixelIsekai.game.mode==='slots');
 const box=await page.locator('canvas').first().boundingBox();
 const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),tapPanel(page,box,240,194,!touch)]);
 await picker.setFiles({name:'same.json',mimeType:'application/json',buffer});
 await wait(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));
 await press('Enter');
 await wait(()=>window.__pixelIsekai.game.mode==='play');
 async function installObserver(){
 await page.evaluate(()=>{
 const g=window.__pixelIsekai.game;
 const p=g.player,N=g.valley?96:384,tx=x=>Math.floor(x/16),id=(x,y)=>tx(y)*N+tx(x),xy=i=>[i%N*16+8,Math.floor(i/N)*16+8];
 const area=g.valley?.data.query??g.world;
 const blocked=i=>area.circleBlocked(...xy(i),6);
 let goal,dist;
 function step(x,y){
   const end=id(x,y),here=id(p.x,p.y);
   if(goal!==end){
     goal=end;dist=new Int32Array(N*N);dist.fill(-1);
     const q=[end];dist[end]=0;
     for(let k=0;k<q.length;k++){
       const i=q[k];
       if(dist[i]>550)continue;
       for(const j of [i-1,i+1,i-N,i+N])if((Math.abs(j-i)===N||Math.floor(j/N)===Math.floor(i/N))&&dist[j]===-1&&!blocked(j)){dist[j]=dist[i]+1;q.push(j)}
     }
   }
   const n=[here-1,here+1,here-N,here+N].filter(i=>dist[i]>=0&&!blocked(i)).sort((a,b)=>dist[a]-dist[b]);
   let [a,b]=here===end||!n.length?[x,y]:xy(n[0]);
   if(n.length&&here!==end){
     const [cx,cy]=xy(here);
     if(a===cx&&Math.abs(p.x-cx)>2.5)b=cy;
     if(b===cy&&Math.abs(p.y-cy)>2.5)a=cx;
   }
   return [a-p.x,b-p.y,dist[here]];
 }
 window.observe=([x,y])=>{
   const [dx,dy,steps]=step(x,y);
   return {mode:g.mode,x:p.x,y:p.y,hp:p.hp,t:g.playTime,dx,dy,steps,object:g.valley?g.valleyStoryPrompt():g.findInteractable()?.id,
     stage:g.quest.stage,ink:g.items.ink,scroll:g.items.scroll,learned:g.flags.rewriteUnlocked,
     caps:g.capturedStrongholds().length,tides:g.flags.tidesDefended,dungeon:g.inDungeon};
 };
 });
 }
 await installObserver();
 const observe=(x=5096,y=2536)=>page.evaluate(args=>window.observe(args),[x,y]);
 const record=async label=>{
   const s=await observe(248,1016);console.log(label,trace.length,s);
   assert.equal(s.caps,0);assert.equal(s.tides,0);
   await shot(label);
   if(label!=='start')await writeFile(out+'-'+label+'.json',JSON.stringify(await page.evaluate(()=>{
     const g=window.__pixelIsekai.game;
     return g.collectSave(g.activeSlot);
   })));
   return s;
 };
 async function walk(x,y){
   const cdp=touch?await page.context().newCDPSession(page):null;
   const stick=touch?await page.locator('#joystick').boundingBox():null;
   const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:
     [{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
   if(touch)await send('touchStart');
   try{
     for(let i=0;i<4400;i++){
       const s=await observe(x,y);
       if(touch)Object.assign(s,await page.evaluate(()=>{
         const h=window.__pixelIsekai.game.buildHud();
         return {bearing:h.valleyDirection,nav:h.navigation,primary:document.querySelector('.tbtn.a')?.dataset.act};
       }));
       trace.push(s);
       if(i%200===0)console.log(i,s.x,s.y,s.hp,s.steps);
       assert.equal(s.mode,'play');
       assert.ok(s.steps>=0,'no path');
       if(Math.hypot(x-s.x,y-s.y)<7){await keys();return}
       if(touch){
         const length=Math.max(1,Math.hypot(s.dx,s.dy));
         await send('touchMove',s.dx/length,s.dy/length);
       }else{
         const active=['Shift'];
         if(Math.abs(s.dx)>2.3)active.push(s.dx>0?'d':'a');
         if(Math.abs(s.dy)>2.3)active.push(s.dy>0?'s':'w');
         await keys(active.join(' '));
       }
       if(i>35&&trace.slice(-30).every(v=>Math.hypot(v.x-s.x,v.y-s.y)<4))throw Error('stalled '+JSON.stringify(s));
       await page.waitForTimeout(touch?28:64);
     }
     throw Error('walk timeout');
   }finally{
     if(touch){await send('touchEnd');await cdp.detach()}
   }
 }
 async function talk(){
   await press('e');
   await finish();
 }
 async function finish(mode='play'){
   await wait(()=>window.__pixelIsekai.game.mode==='dialogue');
   for(let i=0;i<28;i++){
     if(await page.evaluate(()=>window.__pixelIsekai.game.mode!=='dialogue'))break;
     await press('Enter');
     await page.waitForTimeout(100);
   }
   await page.waitForFunction(m=>window.__pixelIsekai.game.mode===m,mode,{timeout:5000});
 }
 await run({page,press,wait,shot,walk,record,talk,keys,trace,finish,installObserver});
 assert.deepEqual(errors,[]);
}finally{
 await writeFile(out+'.json',JSON.stringify({trace,errors}));
 console.log(errors);
 try{
   await page.close();
   await browser.close();
 }finally{
   server.httpServer.closeAllConnections();
   await server.close();
 }
}
}
