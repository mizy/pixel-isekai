import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('./',import.meta.url);
const priorBytes=readFileSync(new URL('../dot-village-supply-v2/preview/aggregate-quality.json',root)),prior=JSON.parse(priorBytes);
const source=JSON.parse(readFileSync(new URL('preview/prop-quality.json',root)));
const native=JSON.parse(readFileSync(new URL('preview/native-scene-review.json',root)));
assert.equal(prior.distinctOriginals,30);assert.equal(prior.count,32);assert.equal(prior.rows.filter(r=>r.status==='FAIL').length,2);
assert.equal(source.count,4);assert.equal(source.observed,4);assert.equal(native.atoms.length,4);
for(const r of source.rows){assert(native.atoms.some(a=>a.id===r.id&&a.nativePixelsExact));assert(!prior.rows.some(a=>a.id===r.id));}
const archOpening=JSON.parse(readFileSync(new URL('preview/arch-opening.json',root)));assert(archOpening.original.every(x=>x.status==='OBSERVED')&&archOpening.filledNegative.every(x=>x.status==='REVIEW')&&archOpening.notIncludedInOfficialScore);
const rows=[...prior.rows,...source.rows.map(r=>({...r,sourceBatch:'dot-forest-landmarks-v2',replaces:null}))];
const {newMeasuredMs:priorBatchMeasuredMs,...priorReport}=prior;const combined={...priorReport,priorBatchMeasuredMs,newMeasuredMs:source.measuredMs,scope:'34 distinct original props plus two repair candidates; exact early 32 rows preserved, all four new native props measured independently.',count:rows.length,distinctOriginals:34,originalObserved:prior.originalObserved+4,observed:prior.observed+4,rows,priorRowsSha256:createHash('sha256').update(priorBytes).digest('hex'),newNativeBatch:native.batch,addedRows:source.count,semanticEvidence:{'dot-fl-broken-arch':archOpening}};
assert.deepEqual(combined.rows.slice(0,32),prior.rows);
writeFileSync(new URL('preview/aggregate-quality.json',root),JSON.stringify(combined,null,2)+'\n');
console.log({count:combined.count,distinct:combined.distinctOriginals,observed:combined.observed,oldFailures:combined.rows.filter(r=>r.status==='FAIL').map(r=>r.id)});
