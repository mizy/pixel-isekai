// Native old/new boar behavior baseline; optional rig expectation after factory registration.
// Controlled legal start at the original spawn; actual input, combat and losses.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const out=process.argv[2]??'.verify/dot-creatures-238';
const expectRig=process.argv.includes('--rig');
fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[],results=[];
try{
 for(const [width,height] of [[844,390],[568,320]]){
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype,fill=proto.fillText;
   proto.fillText=function(text,...args){if(text==='反击'&&window.field)window.counterDrawn=true;return fill.call(this,text,...args)};
  });
  await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:60000});
  const wait=fn=>p.waitForFunction(fn,null,{timeout:9000});
  for(const avoid of [false,true]){
   const start=await p.evaluate(night=>{
    const g=window.__pixelIsekai.game;
    g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.fadeIn=0;
    g.debugSetDayHour(1,night?22:11);
    const enemies=g.monsters.filter(m=>m.kind==='bristle_boar');
    if(enemies.length!==1)throw Error('original spawn count '+enemies.length);
    const m=window.field=enemies[0];
    const skins=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(v=>v?.bristle_boar);
    const lane=[1,-1].find(d=>Array.from({length:54},(_,i)=>i).every(i=>!g.world.circleBlocked(m.x+i*d,m.y,5))&&Array.from({length:38},(_,i)=>i).every(i=>!g.world.circleBlocked(m.x+20*d,m.y+i,5)));
    if(!lane)throw Error('no lane');
    g.debugWarp((m.x+20*lane-8)/16,(m.y-8)/16);
    window.counterDrawn=false;window.trace=[];
    function frame(){
     if(window.field!==m||m.dead||window.counterDrawn)return;
     const a={x:m.x,y:m.y,dir:m.dir,cast:m.castT,attack:m.attackT,cd:m.attackCd,targetX:m.targetX,targetY:m.targetY,heroHP:g.player.hp,heroX:g.player.x,heroY:g.player.y};
     window.trace.push(a);requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return {hp:g.player.hp,boarHP:m.hp,spawn:[m.x,m.y],direction:lane,atlas:g.assets.sprites.bristle_boar.src,atlasSize:[g.assets.sprites.bristle_boar.naturalWidth,g.assets.sprites.bristle_boar.naturalHeight],rig:!!skins?.bristle_boar,rigSource:skins?.bristle_boar?.image.src??null,night};
   },width===568);
   assert.equal(start.boarHP,36);assert.deepEqual(start.atlasSize,[1152,384]);assert.equal(start.rig,expectRig);
   await wait(()=>window.field.castT>0);
   const prefix=width+'-'+(avoid?'dodge':'stand');
   await p.screenshot({path:out+'/'+prefix+'-windup.png'});
   if(avoid){
    const cdp=await p.context().newCDPSession(p),b=await p.locator('#joystick').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+b.height/2}]});
    await wait(()=>window.__pixelIsekai.game.player.y-window.field.homeY>16);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
   }
   await wait(()=>window.counterDrawn);
   const result=await p.evaluate(()=>{
    const g=window.__pixelIsekai.game,m=window.field;
    return{hp:g.player.hp,anchor:[m.x,m.y],hero:[g.player.x,g.player.y],rendered:document.body.dataset.renderer,trace:window.trace,actualType:g.sceneSnapshot().actors.find(a=>a.type===m.kind)?.type};
   });
   assert.equal(result.actualType,'bristle_boar');assert.equal(result.hp,start.hp-(avoid?0:11));
   assert.ok(Math.abs(result.anchor[0]-start.spawn[0]-start.direction*52)<.1);
   const first=result.trace.find(x=>x.attack>.1);assert.equal(first?.heroHP,start.hp);
   await p.screenshot({path:out+'/'+prefix+'-recovery.png'});
   results.push({width,height,avoid,start,result});
  }
  await p.close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS boar original spawn, native 52 movement/11 damage, true touch dodge at both widths/day-night');
}finally{
 fs.writeFileSync(out+'/receipt.json',JSON.stringify({expectRig,scope:'controlled original spawn approach; native AI, timing, actual stand/touch dodge, old versus later rig expectation',results,errors},null,2)+'\n');
 await browser.close();await server.close();
}
