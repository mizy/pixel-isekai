import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditSceneProp} from './atom-scene-prop.mjs';
const make=(density,dx=0,fill=false)=>{const width=64*density,height=64*density,data=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(fill||x>=((12+dx)*density)&&x<(52+dx)*density&&y>=16*density&&y<58*density)data[(y*width+x)*4+3]=255;return {width,height,data};};
const base={id:'fixture',low:make(1),high:make(4),canvas:[64,64],anchor:[32,58],sourceSize:[250,250]};
test('scene prop bounds, true source and alpha registration independently pass',()=>{const r=auditSceneProp(base);assert.equal(r.status,'OBSERVED');assert.equal(r.structuralScore,100);assert.equal(r.alphaIoU,100);});
test('physical displacement or density mismatch cannot be scored as passed',()=>{const r=auditSceneProp({...base,high:make(4,6)});assert.equal(r.status,'FAIL');assert.equal(r.fields.anchored,false);assert.equal(r.fields.registered,false);});
test('opaque background and undersized source are hard failures',()=>{const r=auditSceneProp({...base,high:make(4,0,true),sourceSize:[10,10]});assert.equal(r.status,'FAIL');assert.equal(r.fields.matte,false);assert.equal(r.fields.sourceNative,false);});

test('explicit mounted roles use top or center rather than falsely requiring a ground contact',()=>{
 const top=auditSceneProp({...base,mount:'top',anchor:[32,16]});assert.equal(top.status,'OBSERVED');
 const center=auditSceneProp({...base,mount:'center',anchor:[32,37]});assert.equal(center.status,'OBSERVED');
 assert.equal(auditSceneProp({...base,mount:'ground',anchor:[32,16]}).status,'FAIL');
 assert.throws(()=>auditSceneProp({...base,mount:'auto'}),/explicit scene mount/);
});
