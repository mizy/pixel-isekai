import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const dir=process.env.WOLF_STUDY_DIR;
assert.ok(dir);
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[], shots=[];
const state=()=>{const g=window.__pixelIsekai.game,m=g.monsters.find(m=>m.wolfKing);return {renderer:document.body.dataset.renderer,hero:[g.player.x,g.player.y],king:[m.x,m.y],target:[m.targetX,m.targetY],hp:m.hp,playerHp:g.player.hp,cast:m.castT,attack:m.attackT,recovery:m.attackCd,second:!!m.secondPounce}};
try{
  for(const [name,width,height,touch] of [['desktop',960,540,false],['mobile',844,390,true]]){
    const p=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]');
    const reset=async(hour,far=false)=>p.evaluate(({hour,far})=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;g.debugSetDayHour(1,hour);
      const m=g.monsters.find(m=>m.wolfKing);
      if(!m)throw Error('original wolf king missing');
      const {isSolidAt}=g.activeCollision(),mx=(m.x-8)/16,my=(m.y-8)/16;
      const options=far?[[-4,0],[4,0],[0,-4],[0,4],[-3,-2],[3,2]]:[[-2,0],[2,0],[0,-2],[0,2]];
      const safe=options.map(([x,y])=>[mx+x,my+y]).find(([x,y])=>[-6,0,6].every(dx=>[-6,0,6].every(dy=>!isSolidAt(x*16+8+dx,y*16+8+dy))));
      if(!safe)throw Error('no visually valid original tile');
      g.debugWarp(...safe);
      return {hour,far,tile:safe,original:[mx,my],name:m.name,renderer:document.body.dataset.renderer};
    },{hour,far});
    async function shot(tag,setup){
      const st=await p.evaluate(state);
      const fn=name+'-'+tag+'.png';await p.screenshot({path:dir+'/'+fn});
      shots.push({name:fn,setup,state:st});
      console.log(fn,JSON.stringify(st));
    }
    const far=await reset(11,true);assert.equal(far.renderer,'webgpu');
    await p.waitForTimeout(180);await shot('approach',far);
    for(const [hour,tag] of [[11,'day'],[23,'night']]){
      const setup=await reset(hour);
      await p.waitForFunction(()=>window.__pixelIsekai.game.monsters.find(m=>m.wolfKing)?.castT>0,null,{timeout:7000});
      await shot(tag+'-first',setup);
      await p.waitForFunction(()=>{const m=window.__pixelIsekai.game.monsters.find(m=>m.wolfKing);return m.secondPounce&&m.castT>0},null,{timeout:7000});
      await shot(tag+'-second',setup);
      await p.waitForFunction(()=>window.__pixelIsekai.game.monsters.find(m=>m.wolfKing)?.attackCd>1.35,null,{timeout:7000});
      await shot(tag+'-recovery',setup);
    }
    await p.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(dir+'/receipt.json',JSON.stringify({sha:process.env.WOLF_STUDY_SHA,description:'Original production renderer; fresh isolated debug fixtures relocate the hero near original wolf king. Attack states progress through live gameplay; not natural travel or completed fight.',shots,errors},null,2));
  await browser.close();await server.close();
}
