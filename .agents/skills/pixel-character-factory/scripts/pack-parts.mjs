import { importAtoms } from './atom-packs.mjs';
import { init, root, read, startup, folders, parts } from './actor-source.mjs';
import { page } from './actor-page.mjs';
import { writeFileSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import assert from 'node:assert/strict';
init();
const out = page();
const kit = await startup('town', out.pack);
const common = {};
for (const [slot, folder] of Object.entries(folders)) {
  const file = parts + folder + '/common.json';
  for (const { id, name } of existsSync(file) ? read(file) : []) {
    assert(!Object.hasOwn(kit.names[slot] ?? {}, id), '同槽重名 ' + id);
    (common[slot] ??= {})[id] = name;
  }
}
const pages = await importAtoms('art-source/actor-parts', kit, common);
kit.gear = read('art-source/equipment/appearances.json');
for (const [id, slots] of Object.entries(kit.gear)) {
  assert(Object.keys(slots).length, id);
  for (const [slot, k] of Object.entries(slots))
    assert(
      Object.hasOwn(folders, slot) &&
        (k === 'none' || Object.hasOwn(kit.names[slot] ?? {}, k) || Object.hasOwn(common[slot] ?? {}, k)),
      id + '/' + slot,
    );
}
kit.pages = [...pages.keys()];
for (const [key, bytes] of pages) writeFileSync(root + 'parts/' + key + '.webp', bytes);
writeFileSync(root + 'parts/town.webp', out.finish().toBuffer('image/webp', 96));
writeFileSync(root + 'catalog.json', JSON.stringify(kit));
for (const file of readdirSync(root + 'parts')) {
  if (
    /^[a-z][a-z0-9_-]*\.webp$/.test(file) &&
    file !== 'common.webp' &&
    file !== 'town.webp' &&
    !pages.has(file.slice(0, -5))
  )
    unlinkSync(root + 'parts/' + file);
}
