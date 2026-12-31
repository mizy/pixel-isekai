import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {resolve} from 'node:path';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';
const {drawForestVineStatic}=(await runnerImport(resolve('src/scenes/overworld/forest-vine-static.ts'),{configFile:false})).module;
const key=n=>'forest-vine-static-'+n+'-v3',sprite=n=>({img:{name:n,naturalWidth:252,naturalHeight:264}}),env={hdScale:3,props:{[key('closed')]:[sprite('closed')],[key('open')]:[sprite('open')]}};
const context=()=>{const calls=[],c={save(){},restore(){},drawImage(...v){calls.push(['draw',...v])},fillRect(...v){calls.push(['marker',this.fillStyle,...v])}};return{c,calls};};
test('two exact original vine states share the 84×88 footprint, state marker unchanged and no new geometry',()=>{
 for(const [opened,claimed] of [[false,false],[true,false],[true,true]]){const {c,calls}=context(),id=opened?'open':'closed';assert.equal(drawForestVineStatic(c,env,opened,claimed),true);assert.deepEqual(calls[0],['draw',env.props[key(id)][0].img,4158,2608,84,88]);assert.equal(calls.length,opened?2:1);if(opened)assert.deepEqual(calls[1],['marker',claimed?'#8f7e86':'#ffd564',4193,2627,14,10]);}
});
test('each optional image absence or malformed dimensions returns false without drawing, preserving procedural fallback',()=>{
 for(const opened of [false,true]){const name=key(opened?'open':'closed'),props={...env.props};delete props[name];for(const e of [null,{...env,props},{...env,props:{...env.props,[name]:[{img:{naturalWidth:251,naturalHeight:264}}]}}]){const {c,calls}=context();assert.equal(drawForestVineStatic(c,e,opened,false),false);assert.deepEqual(calls,[]);}}
});
test('source and independent published assets hash match and bind original footprint',()=>{
 const m=JSON.parse(fs.readFileSync('art-source/forest-vine-static-v3/source.json')),reg=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json'));const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');assert.equal(hash('art-source/forest-vine-static-v3/original-atlas.png'),m.original.sha256);for(const a of m.assets){assert.deepEqual([reg.props[a.id][0].ox,reg.props[a.id][0].oy],[-42,-44]);assert.equal(hash(a.file),a.sha256);}
});
