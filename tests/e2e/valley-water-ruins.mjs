import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {chromium} from 'playwright-core';

// Developer rendering fixture: actual asset, terrain surface, chunk cache and
// wave emitter, not a substitute for the separate real player route.
const out='.verify/valley-water-ruins';await mkdir(out,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});let browser;
const errors=[];
try{
 await server.listen();browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:960,height:540}});
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 page.on('requestfailed',r=>errors.push(r.url()));page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await page.route('**/water-ruins-fixture.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"><canvas width="960" height="540"></canvas>'}));
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/water-ruins-fixture.html');
 const result=await page.evaluate(async()=>{
   const {createValleyWorld}=await import('/src/world/index.ts');
   // Independent public-render acceptance oracle: fixed visual footprint,
   // original deterministic ripple formula and opaque colors sampled from
   // real rendered pixels (no import of private world module implementation).
   const VALLEY_WATER_PIERS=[{x:44,z:43,w:2,h:3},{x:50,z:53,w:2,h:3},{x:44,z:73,w:2,h:3},{x:50,z:83,w:2,h:3}];
   const hash2=(x,y)=>{let h=(x*374761393+y*668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;};
   const stone=new Set(['42475b','454f5c','626070','626c75','92929a','8e9d99','b8b6b2','b0beba','595461','51606a','657b73','627f70','7c8690','737e83','707d83'].map(c=>parseInt(c,16)));
   const load=async src=>{const img=new Image();img.src=src;await img.decode();return img};
   const [tiles,paving]=await Promise.all([load('/assets/ai/env/tileset.png'),load('/assets/web/paving.webp')]);
   const results=[],c=document.querySelector('canvas').getContext('2d',{willReadFrequently:true});
   let old=[];
   for(const restored of [false,true]){
    const w=createValleyWorld(tiles,restored,paving),{surface,query}=w;
    const variants=[];
    // Compare pier's actual cropped world pixels across different camera
    // positions, cache eviction and bridge rebuild. All are within world.
    for(const p of VALLEY_WATER_PIERS){
     const caps=[];
     for(const [dx,dy] of [[29,31],[47,18],[12,42]]){
      surface.clearTerrain();
      const camX=p.x*16-dx,camY=p.z*16-dy;
      c.clearRect(0,0,960,540);surface.drawStatic(c,camX,camY,480,270);
      caps.push(Array.from(c.getImageData(dx,dy,32,48).data));
     }
     if(caps.some(a=>a.some((v,j)=>v!==caps[0][j])))throw Error('inconsistent pier pixels');
     variants.push(caps[0]);
     if(restored&&old[variants.length-1].some((v,j)=>v!==caps[0][j]))throw Error('bridge changed pier art');
    }
    old=variants;
    let suppressed=0,free=0,nearby=0,insideFree=0;
    // Compare exact visible water glyph coordinates against the original
    // deterministic emission formula, omitting only stone-overlapping glyphs.
    for(const low of [false,true])for(const time of [0,.25,.7,1.4,2.8,6.1]){
     const phase=Math.floor(time*(low?3:8));
     for(const p of VALLEY_WATER_PIERS){
      const cx=(p.x-4)*16,cy=(p.z-3)*16,W=160,H=144;
      const emitted=new Map();
      surface.visitMotion((x,y,id)=>{if(id>=6)emitted.set(x+','+y,true)},cx,cy,time,low,W,H);
      for(let z=Math.max(0,Math.floor((cy-4)/16));z<=Math.min(95,(cy+H+4)/16);z++)for(let x=Math.floor(cx/16);x<=Math.min(95,(cx+W)/16);x++){
       if(query.tileKindAt(x,z)!=='water')continue;
       const h=hash2(x*11,z*7);if(h>=(low?.18:.65))continue;
       const xx=x*16-cx, yy=z*16-cy, wave=Math.sin(phase*.28+x*.7+z*4);
       const u=xx+4+Math.round(wave*3),v=yy+3+Math.floor(h*13),key=u+','+(v-2);
       let hit=false;
       const pierIndex=VALLEY_WATER_PIERS.findIndex(q=>x>=q.x&&x<q.x+q.w&&z>=q.z&&z<q.z+q.h);
       if(pierIndex>=0){
        const q=VALLEY_WATER_PIERS[pierIndex],a=variants[pierIndex],
          l=(x-q.x)*16+u-xx,t=(z-q.z)*16+v-yy+1;
        for(let j=t;j<t+2;j++)for(let i=l;i<l+7;i++){
         const n=(j*32+i)*4;if(stone.has((a[n]<<16)|(a[n+1]<<8)|a[n+2]))hit=true;
        }
       }
       if(hit){suppressed++;if(emitted.has(key))throw Error('wave overlaps pier');}
       else{free++;if(!emitted.has(key))throw Error('uncovered wave lost');if(VALLEY_WATER_PIERS.some(q=>x>=q.x&&x<q.x+q.w&&z>=q.z&&z<q.z+q.h))insideFree++;else nearby++;}
      }
     }
    }
    results.push({restored,suppressed,free,nearby,insideFree,cached:surface.cachedChunks,piers:variants.length});
    surface.disposeTerrain();
   }
   return results;
 });
 for(const x of result){assert.equal(x.piers,4);assert.ok(x.suppressed>0&&x.free>0&&x.nearby>0&&x.cached<=12);}
 assert.deepEqual(errors,[]);
 await writeFile(out+'/actual-surface.json',JSON.stringify({result,errors},null,2));
 console.log(JSON.stringify(result));console.log('PASS exact pier pixels across camera/cache/bridge revision; occluded and visible real wave emissions');
}finally{await browser?.close();await server.close()}
