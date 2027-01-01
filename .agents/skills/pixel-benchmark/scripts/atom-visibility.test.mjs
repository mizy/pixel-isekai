import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import {texturePoint,ellipseVisibility,regionsFromExpression,visibilitySampler,visibilityMeasures} from './atom-visibility.mjs';
const W=64,H=64,layer={x:10,y:10,rotation:0,scaleX:1,scaleY:1,part:{width:40,height:40,pivotX:0,pivotY:0}};
const buffer=(a=0)=>{
 const c=createCanvas(W,H),ctx=c.getContext('2d');if(a){ctx.fillStyle='white';ctx.fillRect(0,0,W,H);}return ctx.getImageData(0,0,W,H).data;
};
const set=(raw,l,t,w,h)=>{for(let y=t;y<t+h;y++)for(let x=l;x<l+w;x++)raw[(y*W+x)*4+3]=255;};
test('texture-local coordinates respect scale, pivot, rotation and actual mirrored placement',()=>{
  assert.deepEqual(texturePoint(layer,.5,.5),[30,30]);
  assert.deepEqual(texturePoint({...layer,scaleX:-1,x:50},.5,.5),[30,30]);
  assert.deepEqual(texturePoint({...layer,rotation:Math.PI/2,x:50},.5,.5).map(Math.round),[30,30]);
});
test('semantic region detects actual cover and ignores transparent unsupported pixels',()=>{
 const face=buffer(1),block=buffer();
 const region=[.5,.5,.12,.12];
 assert.equal(ellipseVisibility(face,block,W,H,layer,region).occluded,0);
 set(block,22,22,16,16);
 assert.equal(ellipseVisibility(face,block,W,H,layer,region).occluded,100);
 const empty=ellipseVisibility(buffer(),block,W,H,layer,region);
 assert.equal(empty.occluded,null);assert.equal(empty.faceSupport,0);
 const bad=visibilityMeasures({regions:{leftEye:ellipseVisibility(face,block,W,H,layer,region)}},'pose',{enforce:true});
 assert.equal(bad.measurements[0].hard,true);assert.equal(bad.measurements[0].score,0);
 const style=visibilityMeasures({regions:{leftEye:ellipseVisibility(face,block,W,H,layer,region)}},'pose');
 assert.equal(style.measurements[0].hard,false);
 assert.equal(visibilityMeasures({regions:{leftEye:empty}},'pose').pending.length,1);
});
test('head owns earlier pixels, later opaque hair covers eyes; native seam test never falsifies order',()=>{
 const sampler=visibilitySampler((ctx,rig)=>{for(const l of rig.layers){ctx.fillStyle='white';ctx.fillRect(5,5,60,60);}});
 const head={...layer,name:'head'},hair={...layer,name:'hair'};
 const regions={leftEye:[.5,.5,.1,.1]};
 const rig={layers:[hair,head]};
 assert.equal(sampler(rig,regions,['hair']).regions.leftEye.occluded,0);
 assert.equal(sampler({layers:[head,hair]},regions,['hair']).regions.leftEye.occluded,100);
});
test('do not fabricate side-specific anchors or malformed face expressions',()=>{
 assert.equal(regionsFromExpression([1,2]),null);
 const a=[101,168,60,141,121,22,18,17,'#ffdbc7','#ffccb5'];
 assert.deepEqual(regionsFromExpression(a).leftEye,[.3,.605,.11,.09]);
});
