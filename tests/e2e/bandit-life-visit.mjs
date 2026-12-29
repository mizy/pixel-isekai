// Mac production WebGPU acceptance. A controlled new save and clock start,
// actual original bandit route and live elite/vine alerts. Not a forced attack fixture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url)),root=process.argv[2]??repo,out=process.argv[3]??repo+'/.verify/bandit-life-visit';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);});
 const trace=[],shots=[],read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,area:g.activeSceneId(),mode:g.mode,prompt:g.currentPrompt(),stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink}});
 async function snap(label){await p.waitForTimeout(200);const s=await read();await p.screenshot({path:out+'/'+width+'-'+label+'.png'});shots.push({label,...s});return s;}
 async function walk(tx,tz){
  const route=await p.evaluate(([tx,tz])=>{
   const g=window.__pixelIsekai.game,b=g.player,w=g.world,step=8,N=8192,idx=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],start=idx(b.x,b.y),end=idx((tx+.5)*16,(tz+.5)*16),open=[start],prev=new Map([[start,-1]]);
   for(let i=0;i<open.length&&i<100000&&!prev.has(end);i++)for(const k of [open[i]+1,open[i]-1,open[i]+N,open[i]-N])if(!prev.has(k)&&!w.circleBlocked(...xy(k),6)){prev.set(k,open[i]);open.push(k);}
   if(!prev.has(end))throw Error('no original legal route '+tx+','+tz);
   const ids=[];for(let k=end;k!==start;k=prev.get(k))ids.push(k);ids.push(start);ids.reverse();const corners=[];
   for(let i=1;i<ids.length-1;i++)if(ids[i]-ids[i-1]!==ids[i+1]-ids[i])corners.push(xy(ids[i]));corners.push(xy(end));
   return {corners,steps:ids.length-1};
  },[tx,tz]);
  const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p);let samples=0;
  const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
  await send('touchStart');try{
   for(const [x,y] of route.corners){let ok=false;for(let i=0;i<900;i++){
    const s=await read();assert.equal(s.mode,'play');assert.equal(s.area,'world');
    const dx=x-s.x,dy=y-s.y,d=Math.hypot(dx,dy);samples++;if(d<2.8){ok=true;break;}
    const k=(d>12?.98:.5)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(15);
   }assert.ok(ok,'stuck at '+x+','+y);}
  }finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(150);}
  trace.push({tx,tz,samples,steps:route.steps,end:await read()});
 }

 const restock=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp)});
 await p.evaluate(()=>window.__pixelIsekai.game.debugWarp(300,163));
 await snap('north-approach');await walk(300,173);await snap('north-camp');
 await restock();await walk(297,174);await snap('west-entry');await walk(300,175);await snap('standing-and-fallen-tents');
 const assetState=await p.evaluate(()=>{const e=window.__pixelIsekai.game.assets.env;return Object.keys(e.props).filter(k=>k.startsWith('bandit-life-')&&e.props[k][0].img.naturalWidth>0).length});
 assert.equal(assetState,9);
 for(const [id,label] of [['bandit','bandit-windup'],['vine','vine-cast']])for(const h of [11,23]){
   const setup=await p.evaluate(([id,h])=>{
    const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;g.debugSetDayHour(1,h);
    const m=id==='bandit'?g.monsters.find(m=>m.name==='山贼头目'):g.monsters.find(m=>m.kind==='thorn_vine'&&Math.abs(m.homeX-306.5*16)<2&&Math.abs(m.homeY-178.5*16)<2);
    if(!m)throw Error('original monster missing '+id);window.banditReviewTarget=m;
    const d=20;const safe=[[d,0],[-d,0],[0,-d],[0,d],[16,-16],[-16,16]].map(([dx,dy])=>[m.x+dx,m.y+dy]).find(([x,y])=>!g.world.circleBlocked(x,y,6));
    if(!safe)throw Error('no original legal hero start');
    g.debugWarp((safe[0]-8)/16,(safe[1]-8)/16);
    return {name:m.name,kind:m.kind,home:[m.homeX,m.homeY],hero:[g.player.x,g.player.y],hp:m.hp,h};
   },[id,h]);
   await p.waitForFunction(id=>{const m=window.banditReviewTarget;return id==='bandit'?m.eliteWindup>0:m.castT>0},id,{timeout:7000});
   const state=await p.evaluate(()=>{const g=window.__pixelIsekai.game,m=window.banditReviewTarget;return {name:m.name,kind:m.kind,hp:m.hp,hero:g.player.hp,cast:m.castT,windup:m.eliteWindup,attack:m.attackT,locked:[m.targetX,m.targetY],renderer:document.body.dataset.renderer}});
   const file=width+'-'+h+'-'+label+'.png';await p.screenshot({path:out+'/'+file});
   assert.equal(state.renderer,'webgpu');assert.ok(id==='bandit'?state.windup>0:state.cast>0);trace.push({label,file,setup,state});
 }
 // Real game day/night original south and west tents remain distinguishable.
 for(const [tx,tz,label] of [[176,299,'river-camp'],[96,81,'creek-camp']])for(const h of [12,22]){
   await p.evaluate(([tx,tz,h])=>{const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.debugWarp(tx,tz);g.debugSetDayHour(1,h)},[tx,tz,h]);
   const a=await snap(h+'-'+label);assert.match(a.prompt??'',label==='river-camp'?/河畔野营地/:/溪畔旧营地/);
 }
 assert.deepEqual(errors,[]);results.push({width,height,trace,shots});await p.close();
}
 console.log('PASS actual two-width original bandit north/west routes, live bandit/vine day/night alerts, original river/creek camp visuals; original monster state not altered');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledNewStart:true,controlledHeroHealth:true,controlledCombatStartAndClock:true},null,2)+'\n');await browser.close();await server.close();}
