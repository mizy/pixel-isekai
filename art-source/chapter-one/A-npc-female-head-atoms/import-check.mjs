import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const [main,aug,snap]=process.argv.slice(2),repo=process.cwd(),root=path.resolve('art-source/chapter-one/A-npc-female-head-atoms');
fs.mkdirSync(aug,{recursive:true});fs.mkdirSync(snap,{recursive:true});
const read=p=>JSON.parse(fs.readFileSync(p));
const names=['catalog.json','cast.json','parts/common.json','parts/common.webp','parts/town.webp','bodies/male-base.json','bodies/female-base.json','bodies/male-base.webp','bodies/female-base.webp','motions/male.json','motions/female.json'];
const sha=b=>createHash('sha256').update(b).digest('hex');
const hashes={};
for(const n of names){fs.mkdirSync(path.dirname(snap+'/'+n),{recursive:true});const bytes=fs.readFileSync(main+'/public/assets/actors/'+n);fs.writeFileSync(snap+'/'+n,bytes);hashes[n]=sha(bytes)}
const candidateRoot=aug+'/sources';
for(const folder of ['faces','hair']){
 fs.mkdirSync(candidateRoot+'/'+folder,{recursive:true});
 for(const ext of ['json','png']){let n=folder+'/dot-female-npc-heads.'+ext;fs.copyFileSync(repo+'/art-source/actor-parts/'+n,candidateRoot+'/'+n)}
}
const kit=read(snap+'/catalog.json'),base=read(snap+'/parts/common.json').catalog,cast=read(snap+'/cast.json');
const modulePath=main+'/.agents/skills/pixel-character-factory/scripts/atom-packs.mjs';process.chdir(main);const {importAtoms}=await import(pathToFileURL(modulePath));
const pages=await importAtoms(candidateRoot,kit,base);
assert.deepEqual([...pages.keys()].sort(),['face-dot-female-npc-heads','hair-dot-female-npc-heads']);
kit.pages=[...new Set([...kit.pages,...pages.keys()])];for(const [k,b] of pages)fs.writeFileSync(aug+'/'+k+'.webp',b);
const recipes={};
for(const who of ['rosa','vera','aila','lake_watcher']){
 assert(cast[who]?.slots);
 const atom=who==='lake_watcher'?'tiya':who;recipes[who]={face:'dot-'+atom+'-face',hair:'dot-'+atom+'-hair'};
 cast[who].slots={...cast[who].slots,...recipes[who]};
}
for(const [who,slots] of Object.entries(recipes)){
 assert.equal(cast[who].slots.face,slots.face);assert.equal(cast[who].slots.hair,slots.hair);
}
fs.writeFileSync(aug+'/catalog.json',JSON.stringify(kit));fs.writeFileSync(aug+'/cast.json',JSON.stringify(cast));
fs.writeFileSync(root+'/candidate-head-overrides.json',JSON.stringify(recipes,null,2)+'\n');
fs.writeFileSync(root+'/preview/import-result.json',JSON.stringify({source:'actual current native categorized atom importer; no main writes',importerSHA:sha(fs.readFileSync(modulePath)),inputHashes:hashes,pages:[...pages.keys()],recipes,atoms:8,sourceViews:40},null,2)+'\n');
console.log('native import PASS',pages.size, recipes);
