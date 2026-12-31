import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const base=process.argv[2]||'http://127.0.0.1:5197/';
const browser=await chromium.launch({channel:'chrome'});
try{
 const p=await browser.newPage({viewport:{width:1024,height:640}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(base+'tools/art/factory/compare.html');
 await p.waitForFunction(()=>!!window.seekFrame);
 const actual=await p.evaluate(async()=>{
 const {sampleActorRig}=await import('/src/animation/index.ts');
 const {createAssetLibrary}=await import('/src/assets/index.ts');
 history.replaceState({},'', '?ironPreview=0');
 const lease=createAssetLibrary().acquire();
 try{
 const {actors}=await lease.ready;
 const sample=(patch)=>sampleActorRig(actors,0,{dir:'right',time:0,phase:0,stride:0,moving:false,weapon:'iron_sword',strike:0,stage:2,...patch},{x:0,y:0},1);
 const result=[];
 for(const [dir,row] of [['left',2],['right',6],['down',0],['up',4]]){
 for(const [stage,key] of ['slash','lift','heavy'].entries()){
 const rig=sample({dir,stage}),clip=actors.ironPreview.get(key);
 const [x,y]=clip.hands[row*12+6],near=rig.attachment('nearHand');
 result.push(rig.frame.iron&&rig.frame.sheet===clip.sheet&&rig.frame.sx===6*192&&rig.frame.sy===row*192&&
 Math.abs(near.x-(x-96)/4)<.001&&Math.abs(near.y-(y-137)/4)<.001)
 }}
 for(const patch of [{weapon:undefined},{swordForm:'crescent'},{jump:.5},{dash:true}])result.push(!sample(patch).frame.iron);
 return result;
 }finally{lease.release()}
 });
 assert.equal(actual.length,16);assert.ok(actual.every(Boolean),JSON.stringify(actual));
 await p.selectOption('#dir','left');await p.click('#cut');
 assert.deepEqual(errors,[]);
 console.log('12 contact poses, 4 fallback cases, synchronized review OK');
}finally{await browser.close()}
