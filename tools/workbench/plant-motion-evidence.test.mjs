import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';import{measuredPlantMotion}from'./plant-motion-evidence.mjs';import{diagnosticRepository}from'./quality-diagnostics.mjs';
const source='chapter-one/A-wild-ecology-motion-v2/preview/native-quality.json';
const read=path=>readFileSync('art-source/'+path);
const official=()=>JSON.parse(read(source));
function altered(fn){const q=official();fn(q);return p=>p===source?Buffer.from(JSON.stringify(q)):read(p);}
test('actual optional native dual-density plant motion passes without increasing prop score',()=>{const r=measuredPlantMotion(read);assert.equal(r.rows.length,4);assert.equal(r.contexts.length,4);const d=diagnosticRepository().detail('props');assert.equal(d.total,56);assert.equal(d.failed,2);for(const row of d.rows.filter(x=>['dot-we-moonbell-flowers','dot-we-cattail-reeds'].includes(x.id))){assert.equal(row.score,100);assert.match(row.summary,/双密度48帧/);}});
test('copied phase, localized root/crown damage and changed art do not retain motion evidence',()=>{
 for(const fn of [q=>q.rows[0].actual.metrics[1]=q.rows[0].actual.metrics[0],q=>q.rows[1].actual.metrics[2].rootChanged=1,q=>q.densityChecks[0].samples[9].missing=1,q=>q.contexts[0].frames[12].protectedPx=1,q=>q.contexts[1]=q.contexts[0]])assert.equal(measuredPlantMotion(altered(fn)),null);
 const raw='chapter-one/A-wild-ecology-motion-v2/projects/moonbell-flowers-1x/textures/wind-04.png';assert.equal(measuredPlantMotion(p=>p===raw?Buffer.from('changed texture'):read(p)),null);
});
