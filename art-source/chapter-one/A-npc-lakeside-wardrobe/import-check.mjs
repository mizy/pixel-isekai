import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
const [main,src,out]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const {importAtoms}=await import(pathToFileURL(path.join(main,'.agents/skills/pixel-character-factory/scripts/atom-packs.mjs')).href);
const assets=main+'/public/assets/actors/';const read=p=>JSON.parse(fs.readFileSync(assets+p));
const kit=read('town-kit.json'),cast=read('cast.json'),common=read('parts/common.json');const original=kit.pages||[];
const manifest=JSON.parse(fs.readFileSync(new URL('./asset-manifest.json',import.meta.url)));const pages=await importAtoms(src,kit,common.catalog);
for(const [k,b]of pages){fs.writeFileSync(path.join(out,k+'.webp'),b)}
kit.pages=[...new Set([...original,...pages.keys()])];
for(const [id,slots]of Object.entries(manifest.recipes)){Object.assign(cast[id].slots,slots)}
fs.writeFileSync(out+'/town-kit.json',JSON.stringify(kit));fs.writeFileSync(out+'/cast.json',JSON.stringify(cast));
const receipt={scope:'actual main native importAtoms read-only execution, input candidate source page, outputs temp only',pages:[...pages.keys()],entries:manifest.candidates.length,recipes:manifest.recipes,commonSha256:createHash('sha256').update(fs.readFileSync(assets+'parts/common.json')).digest('hex'),importerSha256:createHash('sha256').update(fs.readFileSync(main+'/.agents/skills/pixel-character-factory/scripts/atom-packs.mjs')).digest('hex')};
fs.writeFileSync(new URL('./preview/import-report.json',import.meta.url),JSON.stringify(receipt,null,2)+'\n');console.log(receipt)
