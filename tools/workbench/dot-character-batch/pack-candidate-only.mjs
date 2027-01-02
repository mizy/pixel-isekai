// Development-only incremental pack for one existing independent Dot
// candidate. It calls the current official importAtoms validator and
// encoder, never edits another slot. Perform full official pack before
// final delivery and compare output semantic data/texture hashes.
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {importAtoms} from '../../../.agents/skills/pixel-character-factory/scripts/atom-packs.mjs';
import {folders} from '../../../.agents/skills/pixel-character-factory/scripts/actor-source.mjs';
const id=process.argv[2];assert(/^dot-[a-z][a-z0-9_-]+$/.test(id??''),'own Dot candidate only');
const f='public/assets/actors/catalog.json',kit=JSON.parse(readFileSync(f)),before=JSON.parse(JSON.stringify(kit)),tmp=mkdtempSync(join(tmpdir(),'dot-one-candidate-'));
try{
 let count=0;
 for(const[slot,folder]of Object.entries(folders)){
  const src='art-source/actor-parts/'+folder+'/'+id+'.json';if(!existsSync(src))continue;
  const entries=JSON.parse(readFileSync(src));assert(Array.isArray(entries)&&entries.length===1&&entries[0].id===id+'-'+slot&&entries[0].slot===slot);
  const key=slot+'-'+id;assert(kit.pages.includes(key),'full first pack required before increment: '+key);
  if(!kit.names[slot]||!Object.hasOwn(kit.names[slot],id+'-'+slot))throw Error('candidate missing in existing generated catalog');
  delete kit.names[slot][id+'-'+slot];for(const view of Object.values(kit.views))delete view[slot][id+'-'+slot];
  mkdirSync(join(tmp,folder),{recursive:true});copyFileSync(src,join(tmp,folder,id+'.json'));copyFileSync(src.replace(/\.json$/,'.png'),join(tmp,folder,id+'.png'));count++;
 }
 assert(count>=5);
 const pages=await importAtoms(tmp,kit,{});
 assert.equal(pages.size,count);assert([...pages.keys()].every(k=>before.pages.includes(k)));
 function unchangedOther(a,b){let o=JSON.parse(JSON.stringify(a));let n=JSON.parse(JSON.stringify(b));for(const slot of Object.keys(folders)){delete o.names[slot]?.[id+'-'+slot];delete n.names[slot]?.[id+'-'+slot];for(const [d,v] of Object.entries(o.views)){delete v[slot]?.[id+'-'+slot];delete n.views[d][slot]?.[id+'-'+slot]}}assert.deepEqual(n,o);}
 unchangedOther(before,kit);
 for(const[k,bytes]of pages)writeFileSync('public/assets/actors/parts/'+k+'.webp',bytes);
 writeFileSync(f,JSON.stringify(kit));console.log(count,'candidate sources validated and encoded by official importer; other catalog objects exact.');
}finally{rmSync(tmp,{recursive:true,force:true});}
