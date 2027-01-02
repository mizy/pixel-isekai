import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';
import{measuredTroughMotion}from'./trough-motion-evidence.mjs';
const root=new URL('../../art-source/',import.meta.url),path='chapter-one/A-mining-trough-motion-v2/preview/native-quality.json',read=p=>readFileSync(new URL(p,root));
test('native trough receipt, every texture, actual source and dual-density evidence validate',()=>assert(measuredTroughMotion(read)));
test('missing texture or tampered receipt cannot confer independent approval',()=>{
 assert.equal(measuredTroughMotion(p=>p.endsWith('water-12.png')?Buffer.from('wrong'):read(p)),null);
 for(const mutate of [r=>{r.rows[0].actual.rows[1]=r.rows[0].actual.rows[0]},r=>{r.contexts[1].frames[0].outside=1},r=>{r.crossDensity[2].mae=.7},r=>{r.rows[0].sourceSha256='0'.repeat(64)}]){const r=JSON.parse(read(path));mutate(r);assert.equal(measuredTroughMotion(p=>p===path?Buffer.from(JSON.stringify(r)):read(p)),null);}
});
