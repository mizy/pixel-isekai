import { init, root } from './actor-source.mjs';
import { readdirSync } from 'node:fs';
import { faceFile } from './portrait.mjs';
import { readFileSync, mkdirSync, mkdtempSync, copyFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
mkdirSync('.verify', { recursive: true });
const out = mkdtempSync(resolve('.verify', 'faces-'));
const faces = {};
init();
for (const id of readdirSync('art-source/actor-parts/expressions')
  .sort()
  .filter((k) => /^[a-z][a-z0-9_-]*$/.test(k))) {
  const folder = join(out, id);
  mkdirSync(folder);
  faces[id] = await faceFile(resolve('art-source/actor-parts/expressions', id, 'dialogue.png'), folder);
}
for (const id of Object.keys(faces))
  copyFileSync(join(out, id, 'dialogue.webp'), root + 'expressions/' + id + '-dialogue.webp');
writeFileSync('src/assets/atlases/dialogue-faces.json', JSON.stringify(faces, null, 2) + '\n');
console.log(out, faces);
