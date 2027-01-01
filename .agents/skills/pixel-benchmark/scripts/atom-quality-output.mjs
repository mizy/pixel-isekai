// Presentation summary stays small; all numeric samples preserved in compressed per-asset evidence.
import { mkdirSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { qualityMarkdown } from './atom-quality-legacy.mjs';
export function writeQualityReport(folder,report){
  const detailDir=join(folder,'quality-details');mkdirSync(detailDir,{recursive:true});
  const assets=report.assets.map(asset=>{
    assert(/^[a-z][a-z0-9_-]*$/.test(asset.slot)&&/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(asset.id),'unsafe asset id');
    const rel='quality-details/'+asset.slot+'--'+asset.id+'.json.gz';
    writeFileSync(join(folder,rel),gzipSync(JSON.stringify(asset),{level:5}));
    const dimensions=Object.fromEntries(Object.entries(asset.dimensions).map(([k,d])=>[k,{...d,metrics:d.metrics.map(({measurements,...summary})=>summary)}]));
    const reference=asset.reference?{...asset.reference,expectedSamples:undefined}:null;
    return {...asset,reference,detail:rel,dimensions};
  });
  const result={...report,assets};
  writeFileSync(join(folder,'quality.json'),JSON.stringify(result,null,2)+'\n');
  writeFileSync(join(folder,'quality.md'),qualityMarkdown(result));
  return result;
}
