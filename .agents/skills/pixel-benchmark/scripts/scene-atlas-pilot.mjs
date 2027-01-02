import assert from'node:assert/strict';
import{readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync}from'node:fs';
import{resolve}from'node:path';
import{gpuProbe}from'./scene-gpu.mjs';
import{decode,compare,hash}from'./scene-metrics.mjs';
const mode=process.argv[3]??'compact';assert(['compact','pot','offline'].includes(mode));const key=process.argv[2];assert(/^[a-z0-9-]{1,60}$/.test(key??''));const out=resolve('.verify/scene-atlas-pilot',key);assert(!existsSync(out),'new run required');mkdirSync(out,{recursive:true});
const base=resolve('art-source/scene-kit-v1'),input=[],buffers=[];
for(const batch of readdirSync(base).filter(s=>/^dot-.*-v2$/.test(s)).sort()){
 const dir=resolve(base,batch),file=resolve(dir,'asset-manifest.json');if(!existsSync(file))continue;
 const b=readFileSync(file),m=JSON.parse(b);
 for(const item of m.items){const bytes=readFileSync(resolve(dir,item.art4x));input.push({id:item.id,batch,manifestHash:hash(b),artHash:hash(bytes)});buffers.push(bytes);}
}
assert.equal(input.length,48);assert.equal(new Set(input.map(x=>x.id)).size,48);assert.equal(new Set(input.map(x=>x.artHash)).size,48);
const baselineDir=resolve(out,'baseline'),atlasDir=resolve(out,'atlas');mkdirSync(baselineDir);mkdirSync(atlasDir);
const packed=mode==='offline'?readFileSync('art-source/scene-kit-v1/dot-shared-static-atlas-v1/props-4x.png'):null;
const baseline=await gpuProbe(buffers,baselineDir),atlas=await gpuProbe(buffers,atlasDir,{atlas:mode==='offline'?'compact':mode,...(packed?{atlasImage:'data:image/png;base64,'+packed.toString('base64')}:{})});const comparisons=[];
for(const row of atlas.rows){
 const a=baseline.rows.find(x=>x.count===row.count);assert(a&&a.probe.unique===48&&row.probe.unique===1&&row.probe.variants===48&&row.probe.atlas.allPixelExact);if(packed)assert(row.probe.atlas.offlineAtlasVerified);
 assert(a.probe.frames.every(f=>f.items===row.count)&&row.probe.frames.every(f=>f.items===row.count));
 for(const hours of [10,15,22]){
  const b=await decode(readFileSync(resolve(baselineDir,'gpu-'+row.count+'-'+hours+'.png'))),v=await decode(readFileSync(resolve(atlasDir,'gpu-'+row.count+'-'+hours+'.png'))),{metrics,heat}=compare(b,v);
  const changed=b.data.filter((z,i)=>i%4===0&&[0,1,2,3].some(c=>b.data[i+c]!==v.data[i+c])).length;
  const maxDelta=b.data.reduce((m,z,i)=>Math.max(m,Math.abs(z-v.data[i])),0);
  writeFileSync(resolve(out,'difference-'+row.count+'-'+hours+'.png'),heat);comparisons.push({count:row.count,hours,...metrics,changed,maxDelta,totalPixels:b.width*b.height});
 }
}
const result={schema:'scene-atlas-pilot-v1',mode,...(packed?{offlineAtlasHash:hash(packed)}:{}),scope:'paired same 48 actual original source images, same main scene builder then benchmark-only texture rect adapter; no official world renderer modified; preserve default benchmark',input,baseline,atlas,comparisons};
writeFileSync(resolve(out,'report.json'),JSON.stringify(result,null,2)+'\n');console.log({baseline:baseline.metric,atlas:atlas.metric,comparisons});
if(!atlas.metric?.ok||comparisons.some(x=>x.iou<.999||x.ssim<.995||x.color<.995))process.exitCode=1;
