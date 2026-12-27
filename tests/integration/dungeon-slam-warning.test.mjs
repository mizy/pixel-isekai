import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {drawWarning}=await load('src/scenes/dungeon/level.ts');
const {bossSlamHitRadius,bossMoveEffect}=await load('src/combat/index.ts');
const player={x:140,y:200,barrierT:0};
const boss=Object.freeze({x:126.5,y:182.25,dead:false,bossTelegraph:.6,bossPhase:1,bossMove:'slam'});
const camera={camX:15.25,camY:26.5};

function record(actor, time=0, p=player){
 const calls=[],ctx={};
 for(const method of ['beginPath','arc','ellipse','moveTo','lineTo','fill','stroke','setLineDash','fillRect','strokeRect'])
  ctx[method]=(...args)=>calls.push({method,args,fill:ctx.fillStyle,stroke:ctx.strokeStyle,width:ctx.lineWidth});
 drawWarning(ctx,{boss:actor,player:p,time,...camera});
 return calls;
}
for(const [phase,radius,damage] of [[1,48,15],[2,48,15],[3,54,18]]){
 test('stage '+phase+' slam paints exact centered world circle and matches strict gameplay edge',()=>{
  const actor=Object.freeze({...boss,bossPhase:phase});
  for(const time of [0,Math.PI/40,3*Math.PI/40]){
   const c=record(actor,time);
   assert.deepEqual(c.map(x=>x.method),['beginPath','arc','fill','stroke']);
   assert.deepEqual(c[1].args,[boss.x-camera.camX,boss.y-camera.camY,bossSlamHitRadius(phase),0,2*Math.PI]);
   assert.equal(c[1].args[2],radius);
   assert.equal(c[2].fill,`rgba(255,80,80,${(0.3+0.22*Math.sin(time*20)).toFixed(2)})`);
   assert.equal(c[3].stroke,'rgba(255,170,120,0.9)');
   assert.equal(c[3].width,2);
   for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    for(const [offset,dmg] of [[-1,damage],[0,null],[1,null]]){
     const point={x:boss.x+dx*(radius+offset),y:boss.y+dy*(radius+offset)};
     assert.equal(bossMoveEffect('slam',phase,boss,point).damage,dmg);
    }
   }
   assert.equal(bossMoveEffect('slam',phase,boss,{x:boss.x,y:boss.y+40}).damage,damage);
   assert.ok(40>(phase>=3?50:44)*.72,'the old vertical ellipse excluded this point');
  }
 });
}
test('radius changes with phase in the same render call, canceled/slam-dead or absent boss never paints a circle',()=>{
 assert.equal(record({...boss,bossPhase:2})[1].args[2],48);
 assert.equal(record({...boss,bossPhase:3})[1].args[2],54);
 for(const actor of [null,{...boss,dead:true},{...boss,bossTelegraph:0},{...boss,bossMove:null}]){
  assert.deepEqual(record(actor),[]);
 }
});
test('volley, charge and barrier retain original rendering contracts',()=>{
 const volley=record({...boss,bossMove:'volley'},0);
 assert.deepEqual(volley.map(x=>x.method),['beginPath','ellipse','stroke']);
 assert.deepEqual(volley[1].args,[111.25,155.75,32+.3*24,24+.3*16,0,0,2*Math.PI]);
 const charge=record({...boss,bossMove:'charge',bossChargeX:190,bossChargeY:0},0);
 assert.deepEqual(charge.map(x=>x.method),['beginPath','moveTo','lineTo','stroke','fillRect']);
 assert.deepEqual(charge[2].args,[boss.x+190*.42-camera.camX,boss.y-camera.camY]);
 assert.equal(charge[3].width,10);
 const barrier=record(null,0,{...player,barrierT:1});
 assert.deepEqual(barrier.map(x=>x.method),['setLineDash','strokeRect','setLineDash','fillRect']);
 assert.deepEqual(barrier[0].args,[[5,3]]);assert.deepEqual(barrier[2].args,[[]]);
});
