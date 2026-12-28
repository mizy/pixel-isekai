import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const { fieldWarning,warningBounds } = (await runnerImport(
  resolve('src/scenes/overworld/fieldWarning.ts'),{configFile:false})).module;
function recorder() {
  const calls=[],stack=[];
  let path=[];
  const ctx={
    globalAlpha:.9,lineWidth:7,fillStyle:'initial',strokeStyle:'initial',lineCap:'round',lineJoin:'round',
    save(){stack.push(Object.fromEntries(['globalAlpha','lineWidth','fillStyle','strokeStyle','lineCap','lineJoin'].map(k=>[k,this[k]])));},
    restore(){assert.ok(stack.length);Object.assign(this,stack.pop());},
    beginPath(){path=[];},
    arc(...a){path.push(['arc',...a]);}, moveTo(...a){path.push(['move',...a]);},
    lineTo(...a){path.push(['line',...a]);},rect(...a){path.push(['rect',...a]);},
    fill(rule){calls.push({op:'fill',path:[...path],rule,style:this.fillStyle,alpha:this.globalAlpha});},
    stroke(){calls.push({op:'stroke',path:[...path],style:this.strokeStyle,width:this.lineWidth,alpha:this.globalAlpha});},
    clip(rule){calls.push({op:'clip',path:[...path],rule});},
    strokeText(){},fillText(label,x,y){calls.push({op:'label',label,x,y});},
  };
  return {ctx,calls,stack};
}
for (const [id,lock,inner,outer,windup,label] of [
  ['slime_king',24,0,36,.8,'震地 · 出圈'],
  ['stone_guardian',24,18,54,1,'震环 · 入心或远离'],
  ['stone_guardian',12,0,30,1,'重砸 · 后撤'],
]) {
  test(id+' '+lock+' Material cue shares original exact danger path and phase',()=>{
    for (const [castT,attackT] of [[windup,0],[windup/2,0],[0,.4],[0,.11]]) {
      const {ctx,calls,stack}=recorder();
      const actor=Object.freeze({x:100,y:200,targetX:100+lock,targetY:200,
        fieldBoss:id,dead:false,castT,attackT,attackCd:0});
      fieldWarning(ctx,actor,10,20);
      assert.deepEqual(calls.map(c=>c.op),['fill','stroke','clip',id==='slime_king'?'fill':'stroke','stroke','label']);
      const [danger,border,clip,material,progress,text]=calls;
      assert.deepEqual(danger.path,inner?[['arc',90,180,outer,0,2*Math.PI],
        ['move',90+inner,180],['arc',90,180,inner,0,2*Math.PI]]:[['arc',90,180,outer,0,2*Math.PI]]);
      assert.deepEqual(clip.path,danger.path);
      assert.equal(clip.rule,'evenodd');assert.equal(danger.rule,'evenodd');
      assert.equal(danger.style,'rgba(230,54,39,.29)');
      assert.equal(border.style,'#ffdb93');assert.equal(border.width,1);
      assert.equal(progress.style,'#ff6136');assert.equal(progress.width,3);
      assert.equal(progress.path[0][3],outer-2);
      assert.ok(material.path.length<=32);
      // Even without the defensive clip, accents keep a margin from both edges.
      for(const [op,x,y,w,h] of material.path){
        const points=op==='rect'?[[x,y],[x+w,y],[x,y+h],[x+w,y+h]]:[[x,y]];
        for(const [px,py] of points){
          const d=Math.hypot(px-90,py-180);
          assert.ok(d<outer-3 && d>inner+3,JSON.stringify({id,lock,op,d}));
        }
      }
      assert.equal(text.label,label);assert.equal(text.y,180+outer+2);
      assert.equal(stack.length,0);assert.equal(ctx.globalAlpha,.9);assert.equal(ctx.lineWidth,7);
      assert.deepEqual(warningBounds(actor),{x:100-Math.max(outer,48),y:200-outer,w:2*Math.max(outer,48),h:2*outer+16});
    }
  });
}
test('Impact boundary, recovery, dead and unrelated actors never draw material',()=>{
  for(const id of ['slime_king','stone_guardian']){
    for(const [dead,castT,attackT,attackCd,expected] of [
      [false,0,.1,0,[]],[false,0,.05,0,[]],[false,0,0,1,['反击']],
      [false,0,0,0,[]],[true,1,0,0,[]],
    ]){
      const {ctx,calls,stack}=recorder();
      const actor={x:100,y:200,targetX:124,targetY:200,dead,fieldBoss:id,castT,attackT,attackCd};
      fieldWarning(ctx,actor,0,0);
      assert.deepEqual(calls.map(c=>c.label),expected);
      assert.equal(warningBounds(actor),null);
      assert.equal(stack.length,0);
    }
  }
});

test('镜潮在相对机位的锁点和倒影各画一次，文字与遮挡范围包含两圈',()=>{
  const m={x:100,y:200,targetX:130,targetY:160,fieldBoss:'moon_water_demon',castT:.9,attackT:0};
  const {ctx,calls}=recorder();
  fieldWarning(ctx,m,10,20);
  assert.deepEqual(calls.filter(c=>c.op==='fill').map(c=>c.path[0].slice(1,4)),[[120,140,18],[60,220,18]]);
  assert.equal(calls.filter(c=>c.op==='label').length,1);
  assert.deepEqual(warningBounds(m),{x:22,y:142,w:156,h:132});
  assert.equal(warningBounds({...m,castT:0,attackT:.1}),null);
});
