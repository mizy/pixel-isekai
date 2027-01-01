import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import {writeQualityReport} from './atom-quality-output.mjs';
import {scoreAtom,measure} from './atom-quality.mjs';
test('small summary links lossless per-asset evidence containing all samples',t=>{
 const root=mkdtempSync(join(tmpdir(),'atom-quality-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const asset=scoreAtom({id:'test',slot:'hair',measurements:[measure('geometry.anchor',1,'a'),measure('geometry.anchor',4,'b')]});
 const report={assets:[asset]};const result=writeQualityReport(root,report);
 const row=result.assets[0];assert.equal(row.detail,'quality-details/hair--test.json.gz');
 assert.equal(row.dimensions.G.metrics[1].measurements,undefined);
 const saved=JSON.parse(gunzipSync(readFileSync(join(root,row.detail))));assert.deepEqual(saved,asset);
 assert.match(readFileSync(join(root,'quality.md'),'utf8'),/quality-details\/hair--test.json.gz/);
});
