import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync,
  mkdtempSync,
  existsSync,
  readdirSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
export const root = '.verify/scene-v2';
export const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
export const valid = (id) => /^[a-f0-9]{16}$/.test(id);
export function published(kind, id) {
  if (!['assets', 'layouts'].includes(kind) || !valid(id)) throw Error('无效批次');
  return read(root + '/' + kind + '/' + id + '/index.json');
}
export function list(kind) {
  const dir = root + '/' + kind;
  return existsSync(dir)
    ? readdirSync(dir)
        .filter(valid)
        .map((id) => published(kind, id))
        .sort((a, b) => b.time - a.time)
        .map(({ id, spaces, assets, pieces, batch }) => ({
          batch,
          id,
          partitioned:!!spaces && existsSync(root+'/spaces/'+id+'/manifest.json'),
          label: spaces
            ? spaces.length - 1 + ' 户街区'
            : pieces?.length
              ? pieces.length + ' 构件 · ' + assets.length + ' 成品'
              : assets.length + ' 件资产',
        }))
    : [];
}
export function publish(kind, data, images) {
  const dir = root + '/' + kind;
  mkdirSync(dir, { recursive: true });
  const temp = mkdtempSync(dir + '/.draft-');
  try {
    const hash = createHash('sha256').update(JSON.stringify(data));
    for (const [key, bytes] of images) {
      if (!/^[a-z][a-z0-9-]{0,48}$/.test(key)) throw Error('无效文件名');
      hash.update(key).update(bytes);
      writeFileSync(temp + '/' + key + '.png', bytes);
    }
    const id = hash.digest('hex').slice(0, 16);
    writeFileSync(temp + '/index.json', JSON.stringify({ ...data, id, time: Date.now() }, null, 2));
    if (!existsSync(dir + '/' + id)) renameSync(temp, dir + '/' + id);
    return id;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
