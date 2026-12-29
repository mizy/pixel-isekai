import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
import {load} from './load.mjs';

const {paintValleyStory}=(await runnerImport(resolve('src/scenes/overworld/valleyPainting.ts'),{configFile:false})).module;
const {VALLEY,TILE}=await load('data');
const {createValleyQuery}=await load('world');
const ferry={x:(VALLEY.destination.tx+.5)*TILE,y:(VALLEY.destination.tz+.5)*TILE};
const view={x:240,y:180},cam={x:ferry.x-120,y:ferry.y-90};

function record(choice,time=0,camera=cam,bridge=false){
  const rects=[],labels=[],gradients=[],stack=[];
  const ctx={
    fillStyle:'original',
    save(){stack.push(this.fillStyle);},
    restore(){assert.ok(stack.length);this.fillStyle=stack.pop();},
    fillRect(x,y,w,h){rects.push({x:x+camera.x-ferry.x,y:y+camera.y-ferry.y,w,h,color:this.fillStyle});},
    fillText(text){labels.push(text);},
    strokeText(){},
    createRadialGradient(...args){
      const g={args,stops:[],addColorStop(...stop){this.stops.push(stop);}};
      gradients.push(g);return g;
    },
  };
  paintValleyStory(ctx,camera,view,choice,time,bridge);
  assert.equal(stack.length,0);assert.equal(ctx.fillStyle,'original');
  // The original ferryman's first dark foot pixel is the stable end of the
  // ground-only painting; actor and label are not covered by it.
  const actor=rects.findIndex(r=>r.color==='#273344');
  return {rects,labels,gradients,court:rects.slice(0,actor),actor};
}
const colors={
  gray:['#777c87','#92939a','#686e7c'],lamp:['#b68d63','#ddbd87','#947361'],
  memory:['#65949c','#94c8c6','#507d8b'],
};
test('ferry court is a bounded patch of flat stone fragments on the existing dry terrace',()=>{
  for(const choice of [undefined,'lamp','memory']){
    const {court,actor,rects}=record(choice);
    assert.ok(actor>=20&&actor<=80);
    for(const r of court){
      assert.ok(r.w>0&&r.h>0&&r.w<=21&&r.h<=13,'no broad colour wash');
      assert.ok(r.x>=-52&&r.x+r.w<=52&&r.y>=-22&&r.y+r.h<=35);
    }
    for(const restored of [false,true]){
      const q=createValleyQuery(restored);
      for(const r of rects){
        for(const x of [r.x,r.x+r.w-1])for(const y of [r.y,r.y+r.h-1]){
          const wx=ferry.x+x,wy=ferry.y+y;
          assert.equal(q.tileKindAt(Math.floor(wx/TILE),Math.floor(wy/TILE)),'ruin');
          assert.ok(!q.circleBlocked(wx,wy,5));
        }
      }
    }
  }
});
test('only the selected mural half regains colour; the untouched half exactly matches the faded scene',()=>{
  const base=record(undefined),lamp=record('lamp'),memory=record('memory');
  const half=(state,right)=>state.court.filter(r=>right?r.x>=0:r.x+r.w<=0);
  assert.deepEqual(half(lamp,true),half(base,true));
  assert.deepEqual(half(memory,false),half(base,false));
  for(const [state,side,palette] of [[lamp,false,colors.lamp],[memory,true,colors.memory]]){
    const colored=half(state,side).filter(r=>palette.includes(r.color));
    assert.equal(colored.length,10);assert.equal(new Set(colored.map(r=>r.color)).size,3);
  }
  assert.ok(!base.court.some(r=>[...colors.lamp,...colors.memory].includes(r.color)));
  assert.ok(!lamp.court.some(r=>colors.memory.includes(r.color)));
  assert.ok(!memory.court.some(r=>colors.lamp.includes(r.color)));
});
test('chosen-state lamp, wooden ferry, flags, and original interaction labels do not leak between frames',()=>{
  const none=record(undefined),lamp=record('lamp'),memory=record('memory');
  assert.deepEqual(none.labels,['！ 摆渡人','灯的轮廓','褪色的渡船']);
  assert.deepEqual(lamp.labels,['摆渡人','灯下休息']);
  assert.deepEqual(memory.labels,['摆渡人','渡口记忆 · 已复色']);
  assert.equal(none.gradients.length,0);assert.equal(memory.gradients.length,0);
  assert.equal(lamp.gradients.length,1);
  assert.deepEqual(lamp.gradients[0].stops,[[0,'rgba(255,203,105,.72)'],[1,'rgba(255,203,105,0)']]);
  const has=(s,c)=>s.rects.some(r=>r.color===c);
  assert.ok(has(lamp,'#fff2b0')&&!has(none,'#fff2b0')&&!has(memory,'#fff2b0'));
  assert.ok(has(memory,'#78cbd7')&&has(memory,'#b28b64'));
  for(const state of [none,lamp])assert.ok(!has(state,'#78cbd7')&&!has(state,'#b28b64'));
  for(const choice of ['lamp','memory','lamp',undefined]){
    assert.deepEqual(record(choice).court,record(choice,2).court);
    assert.deepEqual(record(choice).labels,record(choice,2).labels);
  }
});
test('camera translation, bridge restoration and animation leave the court anchored to the same world position',()=>{
  for(const choice of [undefined,'lamp','memory']){
    const base=record(choice);
    for(const [dx,dy] of [[-17,-9],[29,13],[0,0]]){
      const r=record(choice,1,{x:cam.x+dx,y:cam.y+dy},true);
      assert.deepEqual(r.court,base.court);assert.deepEqual(r.labels,base.labels);
    }
  }
});

test('only the genuine restored lamp has a living wick, but the original halo and court never change',()=>{
  const flame=['#fff9dc','#ffc878'];
  const f=(state)=>state.rects.filter(r=>flame.includes(r.color));
  for(const state of [undefined,'memory'])assert.equal(f(record(state,1)).length,0);
  const a=record('lamp',0),b=record('lamp',.4);
  assert.equal(f(a).length,2);assert.equal(f(b).length,2);assert.notDeepEqual(f(a),f(b));
  const gradientParameters=r=>r.gradients.map(({args,stops})=>({args,stops}));
  assert.deepEqual(gradientParameters(a),gradientParameters(b));assert.deepEqual(a.court,b.court);assert.deepEqual(a.labels,b.labels);
});

test('挑战提示只保留一个完整标签，断剑在屏幕上缘时不露出半行字',async()=>{
  const {paintKnightApproach}=(await runnerImport(resolve('src/scenes/overworld/valleyPainting.ts'),{configFile:false})).module;
  const x=(VALLEY.knightBanner.tx+.5)*TILE,y=(VALLEY.knightBanner.tz+.5)*TILE;
  for(const [dy,label] of [[26,[]],[134,['断剑 · 挑战']],[315,['东南 ↓ 挑战']]]){
    const labels=[];
    const ctx={save(){},restore(){},fillRect(){},strokeText(){},fillText(t){labels.push(t)}};
    paintKnightApproach(ctx,{x:x-240,y:y-dy},{x:480,y:270});
    assert.deepEqual(labels,label);
  }
});
