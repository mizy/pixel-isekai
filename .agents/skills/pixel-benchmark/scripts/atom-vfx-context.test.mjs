import {test} from 'node:test';import assert from 'node:assert/strict';import {auditCuePair} from './atom-vfx-context.mjs';
const f=(pixels)=>({width:pixels.length,height:1,data:Uint8ClampedArray.from(pixels.flat())});
const base=f([[40,40,40,255],[100,100,100,255]]),mask=f([[255,255,255,128],[0,0,0,0]]);
test('actual aligned on/off cue shows RGB and luma change solely in cue mask',()=>{const r=auditCuePair(base,f([[80,40,40,255],[100,100,100,255]]),mask);assert.equal(r.diagnostic,'REVIEW_OBSERVED');assert.equal(r.changedOutside,0);assert.equal(r.weakFraction,0);assert.equal(r.medianMaxRGBDelta,40);});
test('invisible cue and unexpected off-mask change are not silently treated as visible',()=>{assert.equal(auditCuePair(base,base,mask).diagnostic,'REVIEW_LOW_DELTA');assert.equal(auditCuePair(base,f([[80,40,40,255],[100,101,100,255]]),mask).diagnostic,'INVALID_ALIGNMENT');});
test('inactive frame distinct from weak cue; mismatched dimensions rejected',()=>{const blank=f([[0,0,0,0],[0,0,0,0]]);assert.equal(auditCuePair(base,base,blank).diagnostic,'INACTIVE');assert.throws(()=>auditCuePair(base,f([[0,0,0,0]]),blank),/identical/);});
