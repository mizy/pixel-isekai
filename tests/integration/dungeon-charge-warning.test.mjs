import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {drawWarning,drawDungeonLevel}=await load('src/scenes/dungeon/level.ts');
const {bossChargePreview,stepCharge,bossMoveEffect}=await load('src/combat/index.ts');
const {SIMULATION_HZ}=await load('src/data/index.ts');
const player={x:120,y:90,barrierT:0},camera={camX:8.5,camY:14.75},width=512,height=320;
const base=Object.freeze({x:100,y:100,bossPhase:3,dead:false,bossMove:'charge',bossTelegraph:.45});
function recorder(){
 const calls=[];let path=[];
 const ctx={
  beginPath(){path=[];},
  moveTo(...a){path.push(['move',...a]);},lineTo(...a){path.push(['line',...a]);},
  arc(...a){path.push(['arc',...a]);},ellipse(...a){path.push(['ellipse',...a]);},
  fill(...args){calls.push({op:'fill',path:[...path],args,style:this.fillStyle});},
  stroke(){calls.push({op:'stroke',path:[...path],width:this.lineWidth,style:this.strokeStyle});},
  fillRect(...a){calls.push({op:'rect',a,style:this.fillStyle});},
  drawImage(){},createRadialGradient(){return {addColorStop(){}};},
  setLineDash(a){calls.push({op:'dash',a});},strokeRect(...a){calls.push({op:'strokeRect',a});},
 };
 return {ctx,calls};
}
const cases=[
 ['straight',100,100,190,0],
 ['diagonal',200,150,114,152],
 ['single wall',469,200,114,152],
 ['54px-from-east-edge slide',458,100,114,152],
 ['corner',41,50,-114,-152],
 ['bottom wall',300,277,152,114],
 ['stopped at wall',478,286,114,152],
];
for(const [name,x,y,vx,vy] of cases){
 test(name+' uses one union fill of the actual moved centers and an inset rim',()=>{
  const boss=Object.freeze({...base,x,y,bossChargeX:vx,bossChargeY:vy});
  const preview=bossChargePreview(boss,width,height);
  assert.equal(preview.radius,23);assert.equal(preview.centers.length,26);
  const unique=preview.centers.filter((p,i,a)=>p.x!==a[i-1]?.x||p.y!==a[i-1]?.y);
  for(const time of [0,.3,1]){
   const {ctx,calls}=recorder();
   drawWarning(ctx,{boss,player,time,...camera,chargePreview:preview});
   assert.deepEqual(calls.map(c=>c.op),['fill','fill','stroke','rect']);
   for(const [i,rad] of [[0,23],[1,21.5]]){
    const p=calls[i];
    assert.deepEqual(p.args,[],'default nonzero fill, not evenodd');
    assert.deepEqual(p.path,unique.flatMap(c=>[
      ['move',c.x-camera.camX+rad,c.y-camera.camY],
      ['arc',c.x-camera.camX,c.y-camera.camY,rad,0,2*Math.PI],
    ]));
    for(const c of unique)assert.ok(Math.max(Math.abs(c.x-boss.x),Math.abs(c.y-boss.y))+rad<=preview.extent);
   }
   assert.equal(calls[2].width,2);
   assert.deepEqual(calls[2].path,preview.centers.map((c,i)=>[i?'line':'move',c.x-camera.camX,c.y-camera.camY]));
   const end=preview.centers.at(-1);
   assert.deepEqual(calls[3].a,[Math.round(end.x-camera.camX)-3,Math.round(end.y-camera.camY)-3,6,6]);
  }
  // Every sampled center and its actual wall-clamped successor match the
  // public owner step; use the same fixed dt and strict boundary.
  let b={...boss,bossChargeT:bossMoveEffect('charge',3,boss,player).duration};
  for(const center of preview.centers){
   const actual=stepCharge(b,{x:center.x,y:center.y},width,height,1/SIMULATION_HZ);
   assert.deepEqual({x:actual.position.x,y:actual.position.y},center);
   assert.equal(actual.damage,14);
   const outside=stepCharge(b,{x:center.x,y:center.y+24},width,height,1/SIMULATION_HZ);
   assert.equal(outside.damage,null);
   assert.equal(stepCharge({...b,bossHitPlayer:true},center,width,height,1/SIMULATION_HZ).damage,null);
   b={...b,...actual.position};
  }
 });
}
test('last whole tick is represented, first pre-move center is not, strict rim is safe',()=>{
 const boss={...base,bossChargeX:190,bossChargeY:0};
 const q=bossChargePreview(boss,width,height),end=q.centers.at(-1);
 assert.ok(Math.abs(end.x-182.3333333333333)<1e-9);
 assert.equal(q.extent,106);
 const p={x:205,y:102};
 assert.ok(q.centers.slice(0,-1).every(c=>Math.hypot(p.x-c.x,p.y-c.y)>=q.radius));
 assert.ok(Math.hypot(p.x-end.x,p.y-end.y)<q.radius);
 assert.ok(q.centers.every(c=>Math.hypot(78-c.x,100-c.y)>=q.radius));
 const strictRim={x:end.x,y:end.y+q.radius};
 assert.ok(q.centers.every(c=>Math.hypot(strictRim.x-c.x,strictRim.y-c.y)>=q.radius));
 assert.equal(Math.hypot(strictRim.x-end.x,strictRim.y-end.y),q.radius);
});
test('Canvas scene uses the real room-size query, and canceled/dead/no charge leaves warnings absent',()=>{
 const boss={...base,x:469,y:200,bossChargeX:114,bossChargeY:152};
 const q=bossChargePreview(boss,width,height);
 const {ctx,calls}=recorder();
 drawDungeonLevel(ctx,{...camera,width,height,viewW:240,viewH:160,portrait:false,time:0,overlay:true,
   player,boss,monsters:[],staticCanvas:()=>null,lamps:[],sprites:{}},()=>{});
 const painted=calls.filter(c=>c.op==='fill'&&typeof c.style==='string'&&c.style.startsWith('rgba(255,150,90'));
 assert.equal(painted.length,1);
 assert.deepEqual(painted[0].path.filter(x=>x[0]==='arc').map(c=>c.slice(1,4)),
   q.centers.filter((p,i,a)=>p.x!==a[i-1]?.x||p.y!==a[i-1]?.y).map(p=>[p.x-camera.camX,p.y-camera.camY,23]));
 for(const b of [null,{...boss,bossTelegraph:0},{...boss,dead:true},{...boss,bossMove:null}]){
  const {ctx,calls}=recorder();drawWarning(ctx,{boss:b,player,time:0,...camera,chargePreview:q});assert.deepEqual(calls,[]);
 }
 const missing=recorder();drawWarning(missing.ctx,{boss,player,time:0,...camera});assert.deepEqual(missing.calls,[]);
});

test('a straight line to the clamped endpoint still both misses threatened pixels and overstates safety risk',()=>{
 const boss={...base,x:458,y:100,bossChargeX:114,bossChargeY:152};
 const q=bossChargePreview(boss,width,height),last=q.centers.at(-1);
 assert.ok(q.centers[9].x<478&&q.centers[10].x===478);
 assert.ok(q.centers[10].y<last.y&&last.x===478);
 const distanceToChord=p=>{
   const v={x:last.x-boss.x,y:last.y-boss.y};
   const t=Math.max(0,Math.min(1,((p.x-boss.x)*v.x+(p.y-boss.y)*v.y)/(v.x*v.x+v.y*v.y)));
   return Math.hypot(p.x-boss.x-v.x*t,p.y-boss.y-v.y*t);
 };
 let missed=null,falseDanger=null;
 for(let y=90;y<=177;y++)for(let x=430;x<=495;x++){
   const p={x,y},actual=Math.min(...q.centers.map(c=>Math.hypot(p.x-c.x,p.y-c.y))),chord=distanceToChord(p);
   if(actual<21&&chord>25)missed=p;
   if(actual>25&&chord<21)falseDanger=p;
 }
 assert.ok(missed&&falseDanger,'the actual wall slide cannot be replaced by a straight chord');
});
