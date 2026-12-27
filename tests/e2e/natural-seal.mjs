import {runRoute} from './natural-route.mjs';
import {mkdir,readFile} from 'node:fs/promises';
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
await runRoute(buffer,out,async({page,press,wait,shot,walk,record,talk,keys,trace,finish})=>{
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
});
