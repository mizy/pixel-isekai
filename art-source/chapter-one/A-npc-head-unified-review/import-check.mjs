import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const [main,aug,snap]=process.argv.slice(2),repo=process.cwd(),root=path.resolve('art-source/chapter-one/A-npc-head-unified-review');
fs.mkdirSync(aug,{recursive:true});fs.mkdirSync(snap,{recursive:true});
const read=p=>JSON.parse(fs.readFileSync(p)),sha=b=>createHash('sha256').update(b).digest('hex');
const names=['catalog.json','cast.json','parts/common.json','parts/common.webp','parts/town.webp','bodies/male-base.json','bodies/female-base.json','bodies/male-base.webp','bodies/female-base.webp','motions/male.json','motions/female.json'],hashes={};
for(const n of names){fs.mkdirSync(path.dirname(snap+'/'+n),{recursive:true});const bytes=fs.readFileSync(main+'/public/assets/actors/'+n);fs.writeFileSync(snap+'/'+n,bytes);hashes[n]=sha(bytes)}
const candidateRoot=aug+'/sources';
for(const folder of ['faces','hair']){fs.mkdirSync(candidateRoot+'/'+folder,{recursive:true});for(const stem of ['dot-adult-npc-heads','dot-female-npc-heads'])for(const ext of ['json','png']){let n=folder+'/'+stem+'.'+ext;fs.copyFileSync(repo+'/art-source/actor-parts/'+n,candidateRoot+'/'+n)}}
const kit=read(snap+'/catalog.json'),base=read(snap+'/parts/common.json').catalog,original=read(snap+'/cast.json'),cast=structuredClone(original);
const modulePath=main+'/.agents/skills/pixel-character-factory/scripts/atom-packs.mjs';process.chdir(main);const {importAtoms}=await import(pathToFileURL(modulePath));
const pages=await importAtoms(candidateRoot,kit,base);
assert.deepEqual([...pages.keys()].sort(),['face-dot-adult-npc-heads','face-dot-female-npc-heads','hair-dot-adult-npc-heads','hair-dot-female-npc-heads']);
kit.pages=[...new Set([...kit.pages,...pages.keys()])];for(const [k,b] of pages)fs.writeFileSync(aug+'/'+k+'.webp',b);
const recipes={...read(repo+'/art-source/chapter-one/A-npc-adult-head-atoms/candidate-head-overrides.json'),...read(repo+'/art-source/chapter-one/A-npc-female-head-atoms/candidate-head-overrides.json')};
assert.equal(Object.keys(recipes).length,7);
for(const [who,slots] of Object.entries(recipes)){assert(cast[who]?.slots);cast[who].slots={...cast[who].slots,...slots};}
for(const id of Object.keys(original)){assert.equal(cast[id].id,original[id].id);assert.equal(cast[id].body,original[id].body);if(!recipes[id])assert.deepEqual(cast[id],original[id]);else for(const [slot,key] of Object.entries(original[id].slots))if(!['face','hair'].includes(slot))assert.equal(cast[id].slots[slot],key)}
fs.writeFileSync(aug+'/catalog.json',JSON.stringify(kit));fs.writeFileSync(aug+'/cast.json',JSON.stringify(cast));fs.writeFileSync(root+'/candidate-head-overrides.json',JSON.stringify(recipes,null,2)+'\n');
fs.writeFileSync(root+'/preview/import-result.json',JSON.stringify({source:'actual current native categorized importer; all 4 pages together, existing cast only temporary face/hair overrides',importerSHA:sha(fs.readFileSync(modulePath)),inputHashes:hashes,pages:[...pages.keys()],recipes,registeredOriginal:0,atoms:14,sourceViews:70},null,2)+'\n');
console.log('unified native import PASS',pages.size,Object.keys(recipes).length);
