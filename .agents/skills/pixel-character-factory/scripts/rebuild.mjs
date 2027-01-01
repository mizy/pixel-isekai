// Rebuild only the human asset package. No save files, staging submissions or game data.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import {
  mkdirSync,
  mkdtempSync,
  existsSync,
  renameSync,
  copyFileSync,
  rmSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from 'node:fs';
import assert from 'node:assert/strict';
const scripts = fileURLToPath(new URL('.', import.meta.url));
process.chdir(resolve(scripts, '../../../..'));
mkdirSync('.verify', { recursive: true });
const staging = mkdtempSync(resolve('.verify/actors-'));
const output = join(staging, 'actors'),
  live = 'public/assets/actors';
const backup = join(staging, 'previous');
const tables = [
  'weapon-art',
  'face-expressions',
  'weapon-tracks',
  'dialogue-faces',
  'production',
  'guild',
  'arrival',
  'sword-lesson',
  'bodies',
].map((id) => 'src/assets/atlases/' + id + '.json');
const saved = new Map(tables.map((file) => [file, existsSync(file) ? readFileSync(file) : null]));
const run = (file, ...args) =>
  execFileSync(process.execPath, [file, ...args], {
    stdio: 'inherit',
    env: { ...process.env, ACTOR_OUTPUT: output },
  });
const skill = (id, ...args) => run(join(scripts, id + '.mjs'), ...args);
const hero = (id) => run('tools/art/hero-four/' + id + '.mjs');
const check = process.argv.includes('--check');
let installed = false;
try {
  mkdirSync(output);
  skill('appearance');
  skill('wardrobe');
  skill('wardrobe', '--male');
  skill('pack-parts');
  skill('faces');
  copyFileSync('art-source/characters/cast.json', join(output, 'cast.json'));
  for (const id of ['publish', 'forms', 'guild', 'arrival', 'lesson']) hero(id);
  skill('audit-atoms');
  if (check) {
    const files = (dir) =>
      readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => join(e.parentPath, e.name).slice(dir.length + 1))
        .sort();
    assert.deepEqual(files(output), files(live), '正式目录与空目录重建文件不一致');
    for (const path of files(output))
      assert(readFileSync(join(output, path)).equals(readFileSync(join(live, path))), path);
    for (const [path, bytes] of saved) assert(bytes?.equals(readFileSync(path)), path);
    console.log('空目录重建逐字节一致', files(output).length, '个公开文件', tables.length, '份绑定表');
  } else {
    if (existsSync(live)) renameSync(live, backup);
    renameSync(output, live);
    installed = true;
    console.log('正式角色包已替换');
  }
} finally {
  if (!installed) {
    if (existsSync(backup) && !existsSync(live)) renameSync(backup, live);
    for (const [path, bytes] of saved) {
      if (bytes === null) rmSync(path, { force: true });
      else if (!existsSync(path) || !bytes.equals(readFileSync(path))) writeFileSync(path, bytes);
    }
  }
  rmSync(staging, { recursive: true, force: true });
}
