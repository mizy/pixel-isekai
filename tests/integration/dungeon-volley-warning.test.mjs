import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {drawWarning}=await load('src/scenes/dungeon/level.ts');
const {bossMoveEffect,volleyOrb}=await load('src/combat/index.ts');
const player=Object.freeze({x:140,y:200,barrierT:0});
const boss=Object.freeze({x:126.5,y:182.25,dead:false,bossTelegraph:.5,bossPhase:2,bossMove:'volley'});
const camera={camX:15.25,camY:26.5};

function record(actor,time=0,cam=camera){
 const calls=[],ctx={};
 for(const op of ['beginPath','arc','ellipse','moveTo','lineTo','closePath','fill','stroke'])
  ctx[op]=(...args)=>calls.push({op,args,fill:ctx.fillStyle,stroke:ctx.strokeStyle,width:ctx.lineWidth});
 drawWarning(ctx,{boss:actor,player,time,...cam});
 return calls;
}
for(const phase of [2,3])test('phase '+phase+' short distinct chevrons follow owner launch sectors and camera',()=>{
 const actor=Object.freeze({...boss,bossPhase:phase});
 const count=bossMoveEffect('volley',phase,actor,player).count;
 assert.equal(count,phase===2?8:12);
 for(const remaining of [.5,.25,.02,.001]){
  const a={...actor,bossTelegraph:remaining},c=record(a);
  assert.equal(c.filter(x=>x.op==='closePath').length,count);
  assert.equal(c.filter(x=>x.op==='moveTo').length,count*2);
  assert.equal(c.filter(x=>x.op==='fill').length,1);
  assert.equal(c.filter(x=>x.op==='stroke').length,2);
  assert.ok(!c.some(x=>x.op==='ellipse'||x.op==='arc'));
  const reach=16+Math.max(0,Math.min(1,(.5-remaining)/.48))*6;
  const coords=c.slice(1,1+5*count);
  for(let i=0;i<count;i++){
   const points=coords.slice(i*5,i*5+5);
   assert.deepEqual(points.map(x=>x.op),['moveTo','lineTo','lineTo','lineTo','closePath']);
   for(const [j,[roll,extension]] of [[0,reach-12],[.5,reach],[1,reach-12],[.5,reach-7]].entries()){
    const s=volleyOrb(actor,i,count,roll),p=points[j].args;
    assert.ok(Math.abs(p[0]-(s.x-camera.camX+s.vx/98*extension))<1e-8);
    assert.ok(Math.abs(p[1]-(s.y-camera.camY+s.vy/98*extension))<1e-8);
    assert.ok(Math.hypot(p[0]+camera.camX-actor.x,p[1]+camera.camY-actor.y+16)<=38+1e-8);
   }
  }
  // GPU warning has a boss-centered 120px texture; the farthest tip is
  // 54px from the boss on y. Include the 1.75px stroke and AA padding.
  const local=record(a,0,{camX:a.x-60,camY:a.y-60});
  for(const {op,args} of local)if(op==='moveTo'||op==='lineTo')
   for(const v of args)assert.ok(v>4&&v<116);
 }
 assert.deepEqual(record({...actor,bossTelegraph:.005},1),record({...actor,bossTelegraph:.015},900));
 assert.deepEqual(record({...actor,bossTelegraph:.3},1),record({...actor,bossTelegraph:.3},900));
});
test('canceled, finished or dead volley does not draw; frozen query is repeatable without randomness',()=>{
 for(const a of [null,{...boss,dead:true},{...boss,bossMove:null},{...boss,bossTelegraph:0}])assert.deepEqual(record(a),[]);
 const expected=record(boss);
 const random=Math.random;
 try{Math.random=()=>{throw Error('warning must not consume randomness')};assert.deepEqual(record(boss),expected);}
 finally{Math.random=random;}
 assert.deepEqual(boss,{x:126.5,y:182.25,dead:false,bossTelegraph:.5,bossPhase:2,bossMove:'volley'});
});
