import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('./',import.meta.url);
const priorBytes=readFileSync(new URL('../dot-prop-edge-repair-v2/preview/prop-library-quality.json',root)),prior=JSON.parse(priorBytes);
const source=JSON.parse(readFileSync(new URL('preview/prop-quality.json',root)));
const native=JSON.parse(readFileSync(new URL('preview/native-scene-review.json',root)));
assert.equal(prior.distinctOriginals,26);assert.equal(prior.count,28);assert.equal(prior.rows.filter(r=>r.status==='FAIL').length,2);
assert.equal(source.count,4);assert.equal(source.observed,4);assert.equal(native.atoms.length,4);
for(const r of source.rows){assert(native.atoms.some(a=>a.id===r.id&&a.nativePixelsExact));assert(!prior.rows.some(a=>a.id===r.id));}
const rows=[...prior.rows,...source.rows.map(r=>({...r,sourceBatch:'dot-village-supply-v2',replaces:null}))];
const {measuredMs:priorMeasuredMs,...priorReport}=prior;const combined={...priorReport,priorMeasuredMs,newMeasuredMs:source.measuredMs,scope:'30 distinct original props plus two repair candidates; exact early 28 rows preserved, all four new native props measured independently.',count:rows.length,distinctOriginals:30,originalObserved:prior.originalObserved+4,observed:prior.observed+4,rows,priorRowsSha256:createHash('sha256').update(priorBytes).digest('hex'),newNativeBatch:native.batch,addedRows:source.count};
assert.deepEqual(combined.rows.slice(0,28),prior.rows);
writeFileSync(new URL('preview/aggregate-quality.json',root),JSON.stringify(combined,null,2)+'\n');
console.log({count:combined.count,distinct:combined.distinctOriginals,observed:combined.observed,oldFailures:combined.rows.filter(r=>r.status==='FAIL').map(r=>r.id)});
