import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const source = path.join(root, 'art-source/interior-isekai-v1/studies/outdoor-building-props/baked');
const defaultOut = path.join(root, 'public/assets/ai/env');
export function stageOutdoorBuildings(out = defaultOut) {
  const spec = JSON.parse(fs.readFileSync(path.join(source, 'art.json'), 'utf8'));
  fs.mkdirSync(path.join(out, 'buildings'), { recursive: true });
  return Object.fromEntries(spec.assets.map(a => {
    const file = `buildings/${a.id}.webp`;
    execFileSync('cwebp', ['-quiet', '-lossless', '-exact', '-z', '6', path.join(source, a.file), '-o', path.join(out, file)]);
    return [a.id, {file, ox: a.tile[2] * spec.logicalTileSize / 2 - a.anchor.x, oy: a.tile[3] * spec.logicalTileSize - a.anchor.y}];
  }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const manifestPath = path.join(defaultOut, 'env.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  Object.assign(manifest.buildings, stageOutdoorBuildings());
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}
