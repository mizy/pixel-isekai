// Real game screenshots at all six original decorative town houses.
// Controlled start/warps for a stable comparison; collision and registered
// world interactables must match the same save and original town geometry.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const repo=fileURLToPath(new URL('../../',import.meta.url)),beforeRoot=process.argv[2],out=process.argv[3]??repo+'/.verify/town-residences';
assert.ok(beforeRoot);fs.mkdirSync(out,{recursive:true});
const make=root=>preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}});
const before=await make(beforeRoot),after=await make(repo),browser=await chromium.launch({channel:'chrome',headless:true});
const cases=[['plum-dormer',132,139,7,7],['green-herb-home',172,133,7,7],['indigo-balcony',162,133,7,6],['terracotta-rainbarrel',130,166,7,7],['violet-bay-window',130,175,7,7],['slate-river-cottage',180,171,6,6]];
const records=[],errors=[],animations=[];
const visit=(p,label)=>{p.on('pageerror',e=>errors.push(label+e.message));p.on('console',e=>{if(e.type()==='error')errors.push(label+e.text())});p.on('requestfailed',e=>errors.push(label+e.url()));p.on('response',e=>{if(e.status()>=400)errors.push(label+e.url())});};
try{for(const [width,height] of [[568,320],[844,390]])for(const [label,server] of [['before',before],['after',after]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});visit(p,label+width);
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 const data=await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);
   return {buildings:Object.keys(g.assets.env.buildings).filter(k=>k.startsWith('town-residence-')),objects:g.world.objectInteractables.map(o=>({id:o.id,x:o.x,y:o.y,r:o.r}))};
 });
 assert.equal(data.buildings.length,label==='after'?6:0);
 await p.waitForFunction(()=>window.__pixelIsekai.game.bannerT<=.1,null,{timeout:10000});
 for(const [id,tx,tz,tw,th] of cases){
  const state=await p.evaluate(([tx,tz,tw,th])=>{
    const g=window.__pixelIsekai.game,base=(tz+th)*16,center=(tx+tw/2)*16,collisions=[];
    for(let y=(tz-1)*16+8;y<=base+24;y+=8)for(let x=(tx-1)*16+8;x<=(tx+tw+1)*16+8;x+=8)collisions.push(g.world.circleBlocked(x,y,6)?1:0);
    for(const dy of [12,16,24,8])for(const dx of [0,16,-16,32,-32]){
     if(g.world.circleBlocked(center+dx,base+dy,6))continue;
     g.debugWarp((center+dx-8)/16,(base+dy-8)/16);
     g.debugCamera(center-240,base-200); // identical controlled visual framing, show entire roof
     return {x:g.player.x,y:g.player.y,collisions,objects:g.world.objectInteractables.filter(o=>Math.hypot(o.x-center,o.y-base)<64).map(o=>o.id)};
    }
    throw Error('no legal frontage viewpoint '+tx+','+tz);
  },[tx,tz,tw,th]);await p.waitForTimeout(500);await p.waitForFunction(()=>window.__pixelIsekai.game.bannerT<=.1,null,{timeout:15000});await p.waitForTimeout(250);await p.screenshot({path:out+'/'+width+'-'+label+'-'+id+'.png'});
  records.push({width,height,label,id,...state});
  if(label==='after'&&(id==='plum-dormer'||id==='slate-river-cottage')){
   const result=await p.evaluate(([tx,tz,tw,th])=>{
    const g=window.__pixelIsekai.game,cx=(tx+tw/2)*16,base=(tz+th)*16;
    const smokeX=cx+(tx===132?-31:44),smokeY=base-(tx===132?133:117)+2;
    const frames=t=>g.world.visibleDecorations(cx-130,base-185,260,220,[],t,false).filter(s=>s.motion==='town'&&s.width<48&&s.height<52&&s.x<smokeX&&s.x+s.width>smokeX&&s.y<smokeY&&s.y+s.height>smokeY).map(s=>({id:s.id,pixels:s.source.toDataURL()}));
    const a=frames(1),b=frames(2.5);return a.some(s=>b.some(q=>q.id===s.id&&q.pixels!==s.pixels));
   },[tx,tz,tw,th]);assert.ok(result,id+' chimney frame must move');animations.push({width,id,changed:result});
  }
 }
 records.push({width,height,label,id:'registered-objects',objects:data.objects});await p.close();
}
for(const old of records.filter(r=>r.label==='before')){
 const newer=records.find(r=>r.label==='after'&&r.width===old.width&&r.id===old.id);assert.ok(newer);
 assert.deepEqual(newer.objects,old.objects);
 if(old.id!=='registered-objects')assert.deepEqual([newer.x,newer.y,newer.collisions],[old.x,old.y,old.collisions]);
}
assert.deepEqual(errors,[]);assert.equal(animations.length,4);
console.log('PASS six actual new town facades paired across two viewports, unchanged local collisions and all world interactables; 2 chimney animations');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({records,animations,errors,controlledClockAndWarps:true,controlledCamera:true},null,2)+'\n');await browser.close();await before.close();await after.close();}
