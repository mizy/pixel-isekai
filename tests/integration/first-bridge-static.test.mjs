import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {resolve} from 'node:path';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';
const {drawFirstBridgeStatic}=(await runnerImport(resolve('src/scenes/overworld/first-bridge-static.ts'),{configFile:false})).module;
const key=n=>'first-bridge-static-'+n+'-v1',sprite=n=>({img:{name:n,naturalWidth:222,naturalHeight:84}}),env={hdScale:3,props:{[key('broken')]:[sprite('broken')],[key('restored')]:[sprite('restored')]}};
const context=()=>{const calls=[],c={save(){},restore(){},drawImage(...v){calls.push(v)}};return{c,calls};};
test('same original first bridge coordinate and footprint with broken versus restored asset',()=>{
 for(const done of [false,true]){const {c,calls}=context(),name=key(done?'restored':'broken');assert.equal(drawFirstBridgeStatic(c,env,done),true);assert.deepEqual(calls,[[env.props[name][0].img,-37,-14,74,28]]);}
});
test('each optional bridge texture failure or malformed size returns legacy rendering control with no draw',()=>{
 for(const done of [false,true]){const name=key(done?'restored':'broken'),props={...env.props};delete props[name];for(const e of [null,{...env,props},{...env,props:{...env.props,[name]:[{img:{naturalWidth:221,naturalHeight:84}}]}}]){const {c,calls}=context();assert.equal(drawFirstBridgeStatic(c,e,done),false);assert.deepEqual(calls,[]);}}
});
test('original paired texture source, asset hashes and registered logical anchors match',()=>{
 const m=JSON.parse(fs.readFileSync('art-source/first-bridge-static-v1/source.json')),reg=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json'));const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');assert.equal(hash('art-source/first-bridge-static-v1/original-atlas.png'),m.original.sha256);for(const a of m.assets){assert.deepEqual([reg.props[a.id][0].ox,reg.props[a.id][0].oy],[-37,-14]);assert.equal(hash(a.file),a.sha256);}
});
