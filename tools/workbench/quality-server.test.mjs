import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync,mkdtempSync,writeFileSync,symlinkSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { qualityRepository,qualityFiles } from './quality-server.mjs';
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'atom-quality-workbench-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));const base=join(root,'atoms');mkdirSync(base);
 const run=join(base,'batch');mkdirSync(join(run,'quality-details'),{recursive:true});
 const asset={slot:'hair',id:'test',candidateScore:92,status:'PENDING',detail:'quality-details/hair--test.json.gz'};
 writeFileSync(join(run,'quality.json'),JSON.stringify({schema:'atom-quality-v2.0-draft.1',assets:[asset],assetCount:1,counts:{PENDING:1},provenance:{profile:'quick'},revision:'test'}));
 writeFileSync(join(run,asset.detail),gzipSync(JSON.stringify(asset)));
 writeFileSync(join(run,'report.json'),JSON.stringify({rows:[{id:'ATM-003',target:'hair/test',metrics:{page:1,line:2}}]}));
 writeFileSync(join(run,'parts-1.png'),Buffer.from([137,80,78,71]));
 symlinkSync(run,join(base,'linked'));
 return {base,run,asset};
}
test('quality repository serves proven records and selected native evidence, ignores unrelated paths',t=>{
 const {base,asset}=fixture(t),r=qualityRepository(base);
 assert.deepEqual(r.runs().map(x=>x.id),['batch']);
 assert.equal(r.summary('batch').assetCount,1);
 const a=r.asset('batch','hair','test');
 assert.deepEqual(a.asset,asset);assert.deepEqual(a.evidence.crop,[280,138,1024,128]);
 assert.equal(r.preview('batch','hair','test').length,4);
 assert.equal(r.summary('../batch'),null);assert.equal(r.summary('linked'),null);
 assert.equal(r.asset('batch','hair','../test'),null);
 assert.equal(r.asset('batch','coat','test'),null);
});
test('quality routes are read-only, explicit, safe and serve no guessed asset detail',t=>{
 const {base}=fixture(t),serve=qualityFiles(qualityRepository(base));
 let state={};const res={writeHead(status,headers){state={status,headers};},end(data){state.data=data;}};
 assert(serve('/quality-data',res));assert.equal(state.status,200);
 assert(serve('/quality-data/batch/asset/hair/test/preview',res));assert.equal(state.headers['Content-Type'],'image/png');
 assert(serve('/quality-data/batch/asset/hair/nope',res));assert.equal(state.status,404);
 assert.equal(serve('/quality-data/batch/asset/hair/%2e%2e',res),false);
 assert.equal(serve('/quality-data/../summary',res),false);
 assert(serve('/quality',res));assert.match(String(state.data),/原子质量检测/);
});

test('workbench embeds the quality panel and serves only listed PNG samples',async()=>{
 const {default:groups}=await import('./quality-samples.json',{with:{type:'json'}});
 const {diagnosticRepository}=await import('./quality-diagnostics.mjs');
 const repo=diagnosticRepository();
 for(const group of Object.values(groups)) {
   assert.ok(group.images.length);
   for(const file of group.images)assert.equal(repo.sample(file)?.subarray(1,4).toString(),'PNG',file);
 }
 assert.equal(repo.sample('../package.json'),null);
 assert.equal(repo.sample('chapter-one/unknown.png'),null);
 let html;
 assert.ok(qualityFiles()('/quality',{writeHead(){},end(value){html=String(value)}}));
 assert.match(html,/id="quality-panel"/);
 assert.match(html,/src="\/studio.js"/);
});
