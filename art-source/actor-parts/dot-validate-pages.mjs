import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
const [main,out]=process.argv.slice(2).map(p=>path.resolve(p));fs.mkdirSync(out,{recursive:true});process.chdir(main);const root=path.dirname(new URL(import.meta.url).pathname);const repo=path.resolve(root,'../..');const assets=main+'/public/assets/actors/';
const read=p=>JSON.parse(fs.readFileSync(assets+p));
const {importAtoms}=await import(pathToFileURL(path.join(main,'.agents/skills/pixel-character-factory/scripts/atom-packs.mjs')).href);
const kit=read('town-kit.json'),cast=read('cast.json'),common=read('parts/common.json');
const oldPages=kit.pages||[],pages=await importAtoms(root,kit,common.catalog);
kit.pages=[...new Set([...oldPages,...pages.keys()])];for(const [k,b]of pages)fs.writeFileSync(out+'/'+k+'.webp',b);
const scene='art-source/chapter-one/';const recipes={};
for(const batch of ['A-npc-occupational-gear','A-npc-outdoor-wardrobe','A-npc-service-wardrobe','A-npc-lakeside-wardrobe','A-npc-townswomen-wardrobe','A-npc-adventure-child-wardrobe']){
 const m=JSON.parse(fs.readFileSync(path.join(repo,scene,batch,'asset-manifest.json')));
 if(m.recipes)Object.assign(recipes,m.recipes);
 else for(const c of m.candidates)recipes[c.actor]=c.slots;
}
for(const [actor,slots]of Object.entries(recipes))Object.assign(cast[actor].slots,slots);
fs.writeFileSync(out+'/town-kit.json',JSON.stringify(kit));fs.writeFileSync(out+'/cast.json',JSON.stringify(cast));
const counts=Object.fromEntries([...pages.keys()].map(key=>[key,JSON.parse(fs.readFileSync(root+'/'+key+'.json')).length]));
const receipt={scope:'actual main importAtoms source page validation; candidate temporary kit+cast only; no formal registration',counts,actors:Object.keys(recipes),recipeCount:Object.keys(recipes).length,importerSha256:createHash('sha256').update(fs.readFileSync(main+'/.agents/skills/pixel-character-factory/scripts/atom-packs.mjs')).digest('hex')};
fs.writeFileSync(root+'/dot-import-receipt.txt',JSON.stringify(receipt,null,2)+'\n');console.log(receipt)
