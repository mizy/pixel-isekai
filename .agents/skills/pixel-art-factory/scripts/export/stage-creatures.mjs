import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { digest, id, verify } from '../validation/checks.mjs';
import { validateCreature } from '../rigging/creatures.mjs';

// Explicit local opt-in. A preview or a collected design never registers itself.
export function stageCreatures(
  dir,
  registry = 'src/assets/atlases/creatures.json',
  dest = 'public/assets/monsters/rigs',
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
    const hash = digest(bytes);
    const file = kind + '-' + hash.slice(0, 12) + item.file.slice(5);
    atlas[kind] = { file, hash, rig };
    pending.set(kind, bytes);
  }
  if (!pending.size) throw Error('No verified creature');
  mkdirSync(dest, { recursive: true });
  for (const [kind, bytes] of pending) {
    const path = join(dest, atlas[kind].file);
    if (!existsSync(path)) writeFileSync(path, bytes, { flag: 'wx' });
    else if (digest(readFileSync(path)) !== atlas[kind].hash) throw Error('Unexpected contents ' + path);
  }
  writeFileSync(registry, JSON.stringify(atlas) + '\n');
  return [...pending.keys()];
}
