import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
// Usage after pnpm build: node tests/e2e/natural-temper.mjs <1512 forge-final export>
// Observe the normal import and player commands only. No debug writes or warping.
const file=process.argv[2];
await mkdir('.verify',{recursive:true});
const out='.verify/natural-temper';
const buffer=await readFile(file);
assert.equal(createHash('sha256').update(buffer).digest('hex'),'c472db4e439fc275764c6bfc6b7ade604acd756f5f567edfaf1ef2c3090d0ce2');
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
       if(dist[i]>115)continue;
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
   const {coin,herb,gel,ear}=g.items;
   return {mode:g.mode,x:p.x,y:p.y,hp:p.hp,t:g.playTime,dx,dy,steps,object:g.findInteractable()?.id,
     income:Object.values(g.strongholds).map(s=>[s.nextYieldAbs,s.anchorLevel,s.captured]),
     stock:[coin,herb,gel,ear],rank:g.levels.traveler_spear,weapon:g.equipment.weapon,
     finds:g.equipment.finds?.instances??[],msg:g.forgeMsg};
 };
 });
 const observe=(x=2760,y=2446)=>page.evaluate(args=>window.observe(args),[x,y]);
 const start=await observe();
 console.log('start',start);
 assert.deepEqual(start.stock,[449,0,5,11]);
 assert.equal(start.object,'anvil');
 const open=async()=>{
   await press('e');await wait(()=>window.__pixelIsekai.game.mode==='forge');
   await press('d');await wait(()=>window.__pixelIsekai.game.forgeSel===9);
 };
 await open();
 await press('Enter');
 const rejected=await observe();
 assert.match(rejected.msg,/缺.*月光草2/);
 assert.deepEqual(rejected.stock,start.stock);
 await shot('missing');await press('Escape');await wait(()=>window.__pixelIsekai.game.mode==='play');
 const t0=(await observe()).t;
 for(const [x,y,id] of [[2296,2986,'herb_0'],[2344,3018,'herb_1'],[2768,2454,'anvil']]){
   let stuck=0;
   for(let i=0;i<950;i++){
     const s=await observe(x,y),prev=trace.at(-1);
     trace.push(s);
     if(s.mode!=='play')throw Error('mode '+s.mode);
     if(s.object===id)break;
     const active=['Shift'];
     if(Math.abs(s.dx)>2.3)active.push(s.dx>0?'d':'a');
     if(Math.abs(s.dy)>2.3)active.push(s.dy>0?'s':'w');
     await keys(active.join(' '));
     stuck=prev&&Math.hypot(prev.x-s.x,prev.y-s.y)<0.1?stuck+1:0;
     if(stuck>30||i===949)throw Error('stalled '+JSON.stringify(s));
     await page.waitForTimeout(48);
   }
   await keys();
   assert.equal((await observe()).object,id);
   if(id!=='anvil')await press('e');
   const now=await observe();
   console.log(id,now.t-t0,now.stock,now.hp);
   await shot(id);
 }
 await open();
 // Old four-anchor saves earn passive income during the walk. Independently
 // account for every two-hour advance before checking the actual forge cost.
 let earned=0, previous=start.income;
 for(const sample of [...trace,await observe()]){
   for(const [i,[next,level,active]] of sample.income.entries()){
     assert.ok(active);
     const delta=next-previous[i][0];
     if(delta===0)continue;
     // The timer restarts from the simulation tick that paid out.
     assert.ok(delta>=2-1e-8 && delta<2.01);
     earned+=level===2?3:2;
   }
   assert.equal(sample.stock[0],449+earned);
   previous=sample.income;
 }
 console.log('passive',earned);
 const funds=449+earned;
 assert.deepEqual((await observe()).stock,[funds,2,5,11]);
 await press('Enter');
 await wait(()=>window.__pixelIsekai.game.equipment.finds?.instances.length===1);
 const wind=await observe();
 assert.deepEqual(wind.stock,[funds-12,0,3,11]);
 assert.match(wind.finds[0].roll,/^wind[123]$/);
 await shot('wind');await press('2');await press('Enter');
 await wait(()=>window.__pixelIsekai.game.equipment.finds?.instances.length===2);
 const done=await observe();
 console.log('done',done,'samples',trace.length);
 assert.deepEqual(done.stock,[funds-24,0,1,9]);
 assert.equal(done.weapon,start.weapon);assert.equal(done.rank,1);
 assert.match(done.finds[0].roll,/^edge[123]$/);
 assert.deepEqual(done.finds.slice(1),wind.finds);
 assert.equal(done.hp,start.hp);
 assert.deepEqual(errors,[]);
}finally{
 await shot('end');await writeFile(out+'.json',JSON.stringify({trace,errors}));
 console.log(errors);await browser.close();await server.close();
}
