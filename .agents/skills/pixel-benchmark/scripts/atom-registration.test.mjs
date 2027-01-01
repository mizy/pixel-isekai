import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceMatch,registrationFacts,atomShape,mirrorFacts} from './atom-registration.mjs';
const source={},part={source,uv:[0,0,20,20]};
const layer={name:'head',source,x:20,y:30,part:{x:0,y:0,width:20,height:20}};
test('native binding source matches correct page and partial source bands not other rectangles',()=>{
 assert(sourceMatch(layer,part));
 assert(sourceMatch({...layer,part:{x:2,y:4,width:14,height:8}},part));
 assert(!sourceMatch({...layer,source:{}},part));
 assert(!sourceMatch({...layer,part:{x:22,y:0,width:3,height:3}},part));
});
test('same-pose anchor detects genuine displacement, absent control is pending not perfect',()=>{
 const a=registrationFacts({layers:[layer]},{layers:[layer]},{head:part},'front');
 assert.equal(a.measurements[0].value,0);assert.equal(a.measurements[0].score,100);
 const bad=registrationFacts({layers:[{...layer,x:24}]},{layers:[layer]},{head:part},'front');
 assert.equal(bad.measurements[0].value,4);assert.equal(bad.measurements[0].score,0);
 const missing=registrationFacts({layers:[layer]},{layers:[]},{head:part},'front');
 assert.equal(missing.measurements.length,0);assert.equal(missing.pending.length,1);
});
test('mirrored shape delta flags source mask deformation; does not count raw base pixels',()=>{
 const a=atomShape({layers:[{layer,mask:new Set([0,1,192,193])},{layer:{...layer,source:{}},mask:new Set([500])}]},{head:part});
 assert.deepEqual(a,{area:4,box:{x:0,y:0,w:2,h:2,bottom:2}});
 assert(mirrorFacts(a,a,'east/west').measurements.every(m=>m.score===100));
 const bad=mirrorFacts(a,{area:1,box:{x:0,y:0,w:1,h:1,bottom:1}},'east/west');
 assert(bad.measurements.every(m=>m.score===0));
 assert(mirrorFacts(a,null,'east/west').pending);
});

test('shared UV on opposite limbs does not contaminate per-bone registration',()=>{
 const near={...layer,name:'near',x:20},far={...layer,name:'far',x:60};
 const r=registrationFacts({layers:[{...far,name:'farShoe'},{...near,name:'nearShoe'}]},{layers:[near,far]},{near:part,far:part},'shared');
 assert.equal(r.measurements.length,2);assert(r.measurements.every(m=>m.value===0));
});

test('declared helmet offset is a renderer-authored anchor; actual residual remains strict',()=>{
 const hat={...part,hideHair:true},unit=.1,expected={...layer,name:'hat',y:26.8};
 const result=registrationFacts({layers:[expected]},{layers:[layer]},{head:hat},'helmet',{nativeUnit:unit});
 assert(result.measurements[0].value<1e-9);assert.equal(result.measurements[0].score,100);
 const bad=registrationFacts({layers:[{...expected,y:30.8}]},{layers:[layer]},{head:hat},'helmet',{nativeUnit:unit});
 assert(Math.abs(bad.measurements[0].value-4)<1e-9);assert.equal(bad.measurements[0].score,0);
 const missing=registrationFacts({layers:[expected]},{layers:[layer]},{head:hat},'helmet');
 assert.equal(missing.measurements.length,0);assert.equal(missing.pending.length,1);
 const normal=registrationFacts({layers:[expected]},{layers:[layer]},{head:part},'normal',{nativeUnit:unit});
 assert(Math.abs(normal.measurements[0].value-3.2)<1e-9);assert(normal.measurements[0].score<100);
});
