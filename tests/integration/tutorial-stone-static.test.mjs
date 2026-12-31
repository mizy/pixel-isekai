import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {resolve} from 'node:path';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';
const load=async f=>(await runnerImport(resolve(f),{configFile:false})).module;const {drawTutorialStoneStatic}=await load('src/scenes/overworld/tutorial-stone-static.ts');
const key='tutorial-stone-static-v1',sprite={img:{naturalWidth:90,naturalHeight:69}},env={hdScale:3,props:{[key]:[sprite]}};
const context=()=>{const calls=[],c={save(){},restore(){},drawImage(...v){calls.push(v)}};return{c,calls};};
test('original small stone uses same local position and prior max footprint; optional bad dimensions/missing untouched',()=>{
 const a=context();assert.equal(drawTutorialStoneStatic(a.c,env),true);assert.deepEqual(a.calls,[[sprite.img,-15,-15,30,23]]);
 for(const e of [null,{...env,props:{}},{...env,props:{[key]:[{img:{naturalWidth:89,naturalHeight:69}}]}}]){const {c,calls}=context();assert.equal(drawTutorialStoneStatic(c,e),false);assert.deepEqual(calls,[]);}
});
test('selected art exact original source and runtime bytes, knowingly excludes overlapping tree/lamp candidates',async()=>{
 const src=JSON.parse(fs.readFileSync('art-source/tutorial-stone-static-v1/source.json')),reg=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json'));const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
 assert.equal(src.assets.length,1);assert.equal(hash('art-source/tutorial-stone-static-v1/original-atlas.png'),src.original.sha256);assert.equal(hash(src.assets[0].file),src.assets[0].sha256);assert.deepEqual([reg.props[key][0].ox,reg.props[key][0].oy],[-15,-15]);assert.ok(src.excludedCandidates.length===2);
 const {worldLayout}=await load('src/world/generation/layout.ts');const w=worldLayout('full');assert.ok(w.lamps.some(l=>l.x===2520&&l.y===2530&&l.kind==='lamp'));
});
