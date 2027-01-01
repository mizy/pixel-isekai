import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const [main,aug,snap]=process.argv.slice(2),repo=process.cwd(),root=path.resolve('art-source/chapter-one/A-user-five-character-atoms');
fs.mkdirSync(aug,{recursive:true});fs.mkdirSync(snap,{recursive:true});
const read=p=>JSON.parse(fs.readFileSync(p)),sha=b=>createHash('sha256').update(b).digest('hex');
const names=['catalog.json','cast.json','parts/common.json','parts/common.webp','parts/town.webp','bodies/male-base.json','bodies/female-base.json','bodies/male-base.webp','bodies/female-base.webp','motions/male.json','motions/female.json'],hashes={};
for(const n of names){fs.mkdirSync(path.dirname(snap+'/'+n),{recursive:true});const bytes=fs.readFileSync(main+'/public/assets/actors/'+n);fs.writeFileSync(snap+'/'+n,bytes);hashes[n]=sha(bytes)}
const candidateRoot=aug+'/sources';
for(const folder of ['faces','hair','coats','skirts','socks','shoes']){fs.mkdirSync(candidateRoot+'/'+folder,{recursive:true});for(const ext of ['json','png']){let n=folder+'/user-five-npc-atoms.'+ext;fs.copyFileSync(repo+'/art-source/actor-parts/'+n,candidateRoot+'/'+n)}}
const kit=read(snap+'/catalog.json'),base=read(snap+'/parts/common.json').catalog,original=read(snap+'/cast.json'),cast=structuredClone(original);
const modulePath=main+'/.agents/skills/pixel-character-factory/scripts/atom-packs.mjs';process.chdir(main);const {importAtoms}=await import(pathToFileURL(modulePath));
const pages=await importAtoms(candidateRoot,kit,base);
assert.deepEqual([...pages.keys()].sort(),['coat','face','hair','shoes','skirt','socks'].map(k=>k+'-user-five-npc-atoms').sort());
kit.pages=[...new Set([...kit.pages,...pages.keys()])];for(const [k,b] of pages)fs.writeFileSync(aug+'/'+k+'.webp',b);
const recipes=read(root+'/candidate-recipes.json'),map={rosa:'tavern_singer',luna:'tower_scribe',vera:'market_perfumer',nico:'forest_scout',portal_bookbinder:'portal_keeper'};
for(const [who,newid] of Object.entries(map)){assert.equal(cast[who].body,recipes[newid].body);cast[who].slots={...recipes[newid].slots};}
for(const id of Object.keys(original)){assert.equal(cast[id].id,original[id].id);assert.equal(cast[id].body,original[id].body);if(!map[id])assert.deepEqual(cast[id],original[id]);}
fs.writeFileSync(aug+'/catalog.json',JSON.stringify(kit));fs.writeFileSync(aug+'/cast.json',JSON.stringify(cast));
fs.writeFileSync(root+'/preview/import-result.json',JSON.stringify({source:'actual current native categorized importer; six user ZIP pages together',importerSHA:sha(fs.readFileSync(modulePath)),inputHashes:hashes,pages:[...pages.keys()],placeholderMap:map,recipes,registeredOriginal:0,atoms:Object.values(recipes).reduce((a,v)=>a+Object.keys(v.slots).length,0)},null,2)+'\n');
console.log('native import PASS',pages.size,Object.keys(recipes).length);
