// Refresh Studio's texture-free MZ skeletons when the production part binding changes.
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from './rig.mjs';
mkdirSync('.verify',{recursive:true});
const root=mkdtempSync('.verify/preview-rigs-');
const rigs={};
for (const dir of ['down','right','se','up','ne']) {
  const path=root+'/'+dir;
  await build(dir,path);
  const rig=JSON.parse(readFileSync(path+'/runtime/runtime.json'));
  rig.clips={};
  rigs[dir]=rig;
}
writeFileSync('art-source/animation/rigs/sword-rigs.json',JSON.stringify(rigs));
