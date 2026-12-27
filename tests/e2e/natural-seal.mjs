import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
// Usage after pnpm build: node tests/e2e/natural-seal.mjs <0242 before export>
// Observe the normal import and player commands only. No debug writes or warping.
// Run again with --resume to import the unedited stage 8 save and play through the ending.
const resume=process.argv[2]==='--resume';
const file=resume?'.verify/natural-seal-entered.json':process.argv[2];
await mkdir('.verify',{recursive:true});
const out=resume?'.verify/natural-ending':'.verify/natural-seal';
const buffer=await readFile(file);
if(!resume)assert.equal(createHash('sha256').update(buffer).digest('hex'),'adb39e4a9640cf87f6dbcefb39b0d904c8471346144bfdb6cb53009dd3f82a3a');
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:{width:844,height:390}});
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
 const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),page.mouse.click(422,280)]);
 await picker.setFiles({name:'same.json',mimeType:'application/json',buffer});
 await wait(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));
 await press('Enter');
 await wait(()=>window.__pixelIsekai.game.mode==='play');
 await page.evaluate(()=>{
 const g=window.__pixelIsekai.game;
 const p=g.player,N=384,tx=x=>Math.floor(x/16),id=(x,y)=>tx(y)*N+tx(x),xy=i=>[i%N*16+8,Math.floor(i/N)*16+8];
 const blocked=i=>g.world.circleBlocked(...xy(i),6);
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
   return {mode:g.mode,x:p.x,y:p.y,hp:p.hp,t:g.playTime,dx,dy,steps,object:g.findInteractable()?.id,
     stage:g.quest.stage,ink:g.items.ink,scroll:g.items.scroll,learned:g.flags.rewriteUnlocked,
     caps:g.capturedStrongholds().length,tides:g.flags.tidesDefended,dungeon:g.inDungeon};
 };
 });
 const observe=(x=5096,y=2536)=>page.evaluate(args=>window.observe(args),[x,y]);
 const record=async label=>{
   const s=await observe();console.log(label,trace.length,s);
   assert.equal(s.caps,0);assert.equal(s.tides,0);
   await shot(label);
   if(label!=='start')await writeFile(out+'-'+label+'.json',JSON.stringify(await page.evaluate(()=>{
     const g=window.__pixelIsekai.game;
     return g.collectSave(g.activeSlot);
   })));
   return s;
 };
 async function walk(x,y){
   for(let i=0;i<4400;i++){
     const s=await observe(x,y);
     trace.push(s);
     if(i%200===0)console.log(i,s.x,s.y,s.hp,s.steps);
     assert.equal(s.mode,'play');
     assert.ok(s.steps>=0,'no path');
     if(Math.hypot(x-s.x,y-s.y)<7){await keys();return}
     const active=['Shift'];
     if(Math.abs(s.dx)>2.3)active.push(s.dx>0?'d':'a');
     if(Math.abs(s.dy)>2.3)active.push(s.dy>0?'s':'w');
     await keys(active.join(' '));
     if(i>35&&trace.slice(-30).every(v=>Math.hypot(v.x-s.x,v.y-s.y)<4))throw Error('stalled '+JSON.stringify(s));
     await page.waitForTimeout(64);
   }
   throw Error('walk timeout');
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
 async function fight(){
   const phases=new Set();
   for(let i=0;i<800;i++){
     const s=await page.evaluate(()=>{
       const g=window.__pixelIsekai.game,p=g.player,d=g.dungeon,b=d?.boss;
       const distance=m=>Math.hypot(m.x-p.x,m.y-p.y);
       const foe=d?.monsters.filter(m=>!m.dead).sort((a,b)=>distance(a)-distance(b))[0];
       const near=foe&&distance(foe)<68;
       const aim=near?foe:{x:440,y:168};
       return {mode:g.mode,won:g.flags.bossDefeated,stage:g.quest.stage,
         x:p.x,y:p.y,hp:p.hp,level:p.level,potion:g.items.potion,mp:p.mp,
         boss:b?.hp,phase:b?.bossPhase,windup:b?.bossTelegraph,cd:p.skillCd.rewrite,
         dx:aim.x-p.x,dy:aim.y-p.y,distance:distance(aim),near};
     });
     trace.push(s);
     if(s.phase)phases.add(s.phase);
     if(i%30===0)console.log(i,s.x,s.y,s.hp,s.level,s.boss);
     if(s.won){
       await keys();
       assert.equal(s.stage,9);
       assert.deepEqual([...phases],[1,2,3]);
       await shot('first-kill');
       return;
     }
     assert.equal(s.mode,'play');
     const next=['Shift'];
     if(!s.near||s.distance>21){
       if(Math.abs(s.dx)>5)next.push(s.dx>0?'d':'a');
       if(Math.abs(s.dy)>5)next.push(s.dy>0?'s':'w');
     }
     if(s.near&&s.distance<36)next.push('j');
     await keys(next.join(' '));
     if(s.hp<51&&s.potion)await press('h');
     if(s.windup>0&&s.mp>=6&&!s.cd)await press('f');
     await page.waitForTimeout(88);
   }
   throw Error('fight timeout');
 }
 const start=await record('start');
 if(!resume){
   assert.equal(start.stage,5);
   await walk(1192,1160);
   await talk();
   const taught=await record('taught');
   assert.deepEqual([taught.stage,taught.learned,taught.scroll],[6,true,1]);
 }else{
   assert.deepEqual([start.stage,start.dungeon,start.learned,start.scroll],[8,false,true,1]);
   await page.waitForTimeout(1100);
 }
 await walk(5096,2536);
 await talk();
 const entered=await record('entered');
 assert.deepEqual([entered.stage,entered.dungeon],[8,true]);
 if(resume){
   await fight();
   await finish();
   const victory=await record('victory');
   assert.deepEqual([victory.stage,victory.dungeon],[9,false]);
   await walk(2568,104);
   await press('e');
   await finish('ending');
   await shot('ending');
   await press('Enter');
   await wait(()=>window.__pixelIsekai.game.mode==='play');
   assert.equal((await record('epilogue')).stage,10);
   await page.reload();
   await page.waitForSelector('body[data-ready="1"]');
   await page.waitForTimeout(950);
   await press('Enter');
   await wait(()=>window.__pixelIsekai.game.mode==='play');
   assert.deepEqual(await page.evaluate(()=>{
     const g=window.__pixelIsekai.game;
     return [g.quest.stage,g.flags.bossDefeated,g.flags.endingSeen,g.flags.epilogue,
       g.items.crown,g.capturedStrongholds().length,g.flags.tidesDefended];
   }),[10,true,true,true,1,0,0]);
 }
 assert.deepEqual(errors,[]);
}finally{
 await writeFile(out+'.json',JSON.stringify({trace,errors}));
 console.log(errors);
 await browser.close();await server.close();
}
