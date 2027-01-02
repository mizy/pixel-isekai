// Development only. Keep the same assembly protocol, using the original UVs and PNGs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { dirs, folders, parts } from './actor-source.mjs';

function source(path) {
  const file = resolve(path);
  assert.equal(realpathSync(file), file, '不允许链接到其他源文件');
  return file;
}
function json(path) {
  return JSON.parse(readFileSync(source(path)));
}

export function liveCatalog() {
  const images = new Map();
  const names = Object.create(null);
  const views = Object.fromEntries(dirs.map(d => [d, {}]));
  for (const [slot, folder] of Object.entries(folders)) {
    names[slot] = Object.create(null);
    for (const d of dirs) views[d][slot] = Object.create(null);
    const dir = parts + folder + '/';
    for (const file of readdirSync(dir).sort()) {
      if (!file.endsWith('.json')) continue;
      const stem = file.slice(0, -5);
      assert(/^[a-z][a-z0-9_-]*$/.test(stem), file);
      const batch = json(dir + file);
      const single = !Array.isArray(batch);
      if (single) assert(batch.id === stem && /^chapter-one\/[a-zA-Z0-9_/-]+\.png$/.test(batch.image), file);
      const page = (single ? 'gear' : slot) + '-' + stem;
      assert(!images.has(page), page);
      images.set(page, source(single ? 'art-source/' + batch.image : dir + stem + '.png'));
      for (const entry of single ? [batch] : batch) {
        const { id, name } = entry;
        assert(entry.slot === slot && /^[a-z][a-z0-9_-]*$/.test(id) && id !== 'none' && name, file);
        assert(!Object.hasOwn(names[slot], id), '重复部件 ' + slot + '/' + id);
        names[slot][id] = name;
        for (const d of dirs) {
          const pieces = entry.views[d];
          assert(pieces && Object.keys(pieces).length, file + '/' + d);
          for (const piece of Object.values(pieces)) piece.page = page;
          views[d][slot][id] = pieces;
        }
      }
    }
  }
  const gear = json('art-source/equipment/appearances.json');
  return { images, kit: { sourcePages: true, names, views, gear, pages: [...images.keys()] } };
}

export function liveParts() {
  let images;
  return (path, res) => {
    if (!path.startsWith('/assets/actors/')) return false;
    let content, type = 'application/json';
    if (path === '/assets/actors/catalog.json') {
      const current = liveCatalog();
      images = current.images;
      content = JSON.stringify(current.kit);
    } else if (path === '/assets/actors/cast.json') {
      content = readFileSync(source('art-source/characters/cast.json'));
    } else {
      const match = /^\/assets\/actors\/parts\/([a-z][a-z0-9_-]*)\.png$/.exec(path);
      if (!match) return false;
      images ??= liveCatalog().images;
      const file = images.get(match[1]);
      if (!file) return false;
      type = 'image/png';
      content = readFileSync(source(file));
    }
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(content);
    return true;
  };
}
