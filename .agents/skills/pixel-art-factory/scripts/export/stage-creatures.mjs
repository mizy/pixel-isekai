import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { id, verify } from '../validation/checks.mjs';
import { validateCreature } from '../rigging/creatures.mjs';

// Explicit local opt-in. A preview or a collected design never registers itself.
export function stageCreatures(
  dir,
  registry = 'art-source/creatures/sources.json',
  dest = 'art-source/creatures',
) {
  const { proof } = verify(dir);
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const atlas = existsSync(registry) ? read(registry) : {};
  const pending = new Map();
  for (const item of read(join(dir, 'library.json')).items) {
    if (item.type !== 'creature' || !item.kind) continue;
    const kind = id(item.kind);
    const result = proof.rigs.find((r) => r.id === item.id);
    if (
      !result?.hits?.length ||
      !result.checks ||
      pending.has(kind) ||
      !/^parts\.(png|webp)$/.test(item.file)
    )
      throw Error('Unverified or duplicate ' + kind);
    const folder = join(dir, id(item.id));
    const rig = read(join(folder, 'creature.json'));
    validateCreature(rig);
    const bytes = readFileSync(join(folder, item.file));
    if(!rig.views.ne||!rig.views.se)throw Error('Missing diagonal views for '+kind);
    const file=kind+'/'+item.file;
    const project=kind+'/creature.json';
    atlas[kind]={file,project};
    pending.set(kind,{bytes,rig});
  }
  if (!pending.size) throw Error('No verified creature');
  for (const [kind,{bytes,rig}] of pending) {
    mkdirSync(join(dest,kind),{recursive:true});
    writeFileSync(join(dest,atlas[kind].file),bytes);
    writeFileSync(join(dest,atlas[kind].project),JSON.stringify(rig)+'\n');
  }
  writeFileSync(registry, JSON.stringify(atlas) + '\n');
  return [...pending.keys()];
}
