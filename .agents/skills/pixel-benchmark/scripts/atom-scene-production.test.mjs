import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseSceneProductionArgs,validateSceneLayout,gateSceneRows} from './atom-scene-production.mjs';
const batch='art-source/scene-kit-v1/dot-village-supply-v2/';
const read=p=>JSON.parse(readFileSync(batch+p));
test('ground scene production accepts only named isolated unique batches',()=>{
 assert.deepEqual(parseSceneProductionArgs(['test','--batch=dot-village-supply-v2']),{run:'test',batches:['dot-village-supply-v2']});
 for(const input of [['../unsafe','--batch=dot-test'],['x','--batch=../dot-test'],['x'],['x','--batch=dot-test','--batch=dot-test'],['x','--batch=dot-test','--out=/tmp']])assert.throws(()=>parseSceneProductionArgs(input));
});
test('real layout requires both shadow planes with correct placement and layer order',()=>{
 const m=read('asset-manifest.json'),kit=read('kit.json').kit;assert.equal(validateSceneLayout(m,kit).length,2);
 const bad=clone=>{assert.throws(()=>validateSceneLayout(m,clone));};
 const omitted=structuredClone(kit);omitted.modules.find(x=>x.id.endsWith('-on')).parts.splice(16,1);bad(omitted);
 const shifted=structuredClone(kit);shifted.modules.find(x=>x.id.endsWith('-on')).parts[16].box[0]+=.1;bad(shifted);
 const before=structuredClone(kit),l=before.modules.find(x=>x.id.endsWith('-on')).parts;[l[16],l[18]]=[l[18],l[16]];bad(before);
 const dup=structuredClone(kit);dup.modules.push(dup.modules[0]);bad(dup);
});
test('historical actual measured facts, missing rows and altered shadow are refused',()=>{
 const old=read('preview/prop-quality.json');assert.equal(gateSceneRows(old.rows,old).status,'CANDIDATE_COMPLETE');
 const wrong=structuredClone(old.rows);wrong[0].alphaIoU=99.01;assert.match(gateSceneRows(wrong,old).errors.join(';'),/historic facts/);
 const shadow=structuredClone(old.rows);shadow[0].shadow.status='FAIL';assert.equal(gateSceneRows(shadow,old).status,'REVIEW');
 assert.equal(gateSceneRows(old.rows.slice(1),old).status,'REVIEW');
});
test('source preflight independently finds all four genuine dirty source cells without penalizing transparent originals',async()=>{
 const {inspectKnownBatch}=await import('./atom-scene-source-preflight.mjs');
 const old=await inspectKnownBatch('art-source/scene-kit-v1/dot-craft-furnishings-v2'),recent=await inspectKnownBatch(batch);
 assert.equal(old.length,4);assert.equal(recent.length,4);
 assert(old.every(r=>r.status==='MATTE_REVIEW'&&r.clearFraction===0&&r.edgeOccupiedFraction===1));
 assert(recent.every(r=>r.status==='TRANSPARENT_CONTROL'&&r.clearFraction>.4&&r.edgeOccupiedFraction===0));
});
