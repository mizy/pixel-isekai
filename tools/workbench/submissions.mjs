// Data-only preview. Never execute a submitted module or serve a whole worktree.
import { readdirSync, readFileSync, realpathSync, existsSync, lstatSync } from 'node:fs';
import { join, resolve, sep, relative } from 'node:path';

const valid = /^[a-z0-9_.-]+$/i;
const formats = {
  actor: ['motions', 'creature', 'project', 'portrait'],
  skill: ['project', 'effect'],
  weapon: ['project', 'weapon'],
  dress: ['project', 'garment'],
  scene: ['image', 'project'],
  quest: ['quest'],
};
export function submissions(root = resolve(process.env.STUDIO_CHAPTER_ONE || 'art-source/chapter-one'), installed = new Set()) {
  const files = new Map(),
    items = [],
    errors = [],
    keys = new Set();
  if (!existsSync(root)) return { files, items, errors };
  const base = realpathSync(root);
  function scan(dir) {
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, file.name);
      if (file.isDirectory()) scan(path);
      if (!file.isFile() || file.name !== 'studio.json') continue;
      const batch = relative(base, dir).split(sep).join('/');
      try {
        if (!batch || !batch.split('/').every((k) => valid.test(k)))
          throw Error('批次目录只用字母、数字、点、横线或下划线');
        const rows = JSON.parse(readFileSync(path, 'utf8'));
        if (!Array.isArray(rows) || !rows.length) throw Error('需要非空条目数组');
        for (const r of rows) {
          try {
            const { factory: id, target: value, name, kind, version } = r;
            if (
              !Object.hasOwn(formats, id) ||
              !formats[id].includes(kind) ||
              ![value, version].every((v) => typeof v === 'string' && /^[a-z][a-z0-9_-]*$/i.test(v)) ||
              !name ||
              typeof name !== 'string'
            )
              throw Error('检查 factory、target、version、kind 和 name');
            const run = 'candidate/' + [batch, id, value, version].join('/');
            if (installed.has(run)) continue;
            if (keys.has(run)) throw Error('重复版本 ' + run);
            const links = new Map();
            function url(file, type) {
              if (
                typeof file !== 'string' ||
                !file.split('/').every((v) => valid.test(v) && !['.', '..'].includes(v)) ||
                !type.test(file)
              )
                throw Error('无效素材路径 ' + file);
              const p = join(dir, file);
              if (!lstatSync(p).isFile() || realpathSync(p) !== p) throw Error('需要批次内普通文件 ' + file);
              const key = '/candidate/' + batch + '/' + file;
              links.set(key, p);
              return key;
            }
            const image = (f) => url(f, /\.(png|webp)$/);
            const json = (f) => JSON.parse(readFileSync(links.get(url(f, /\.json$/)), 'utf8'));
            const preview = { kind };
            if (kind === 'project') {
              preview.views = {};
              for (const [key, project] of Object.entries(r.views)) {
                if (!['down', 'up', 'right', 'left', 'se', 'ne', 'sw', 'nw'].includes(key))
                  throw Error('无效朝向 ' + key);
                const rig = json(project + '/project.json');
                if (!rig.parts?.length || !rig.clips || !Object.keys(rig.clips).length)
                  throw Error('工程缺分件或动作');
                for (const part of rig.parts) image(project + '/' + part.texture);
                preview.views[key] = '/candidate/' + batch + '/' + project;
              }
              if (!Object.keys(preview.views).length) throw Error('缺工程朝向');
              preview.feet = r.feet;
            } else if (['image', 'portrait'].includes(kind)) preview.image = image(r.image);
            else {
              preview.config = json(r.file);
              if (r.image) preview.image = image(r.image);
              if (!preview.config || typeof preview.config !== 'object' || Array.isArray(preview.config))
                throw Error('需要配置对象');
              const clips = preview.config.clips;
              if (kind === 'motions' || kind === 'creature' || (kind === 'effect' && clips !== undefined)) {
                if (
                  !Array.isArray(clips) ||
                  !clips.length ||
                  new Set(clips.map((c) => c.id)).size !== clips.length
                )
                  throw Error('需要不重复的动作');
                for (const c of clips) {
                  if (
                    typeof c.id !== 'string' ||
                    !valid.test(c.id) ||
                    !Number.isInteger(c.frames) ||
                    c.frames < 2 ||
                    !Number.isFinite(c.fps) ||
                    c.fps <= 0 ||
                    typeof c.loop !== 'boolean' ||
                    !Array.isArray(c.keys) ||
                    (kind !== 'creature' &&
                      ![
                        'idle',
                        'walk',
                        'run',
                        'guard',
                        'dodge',
                        'dash',
                        'jump',
                        'cast',
                        'strike1',
                        'strike2',
                        'strike3',
                      ].includes(c.base)) ||
                    c.keys.some(
                      (k) =>
                        !k.bone ||
                        !Number.isInteger(k.frame) ||
                        k.frame < 0 ||
                        k.frame >= c.frames ||
                        ![k.x, k.y, k.angle].every(Number.isFinite),
                    )
                  )
                    throw Error('请检查动作时间、基础姿态及关键帧 ' + c.id);
                }
              }
              if (kind === 'garment' && (!preview.image || !['coat', 'trousers'].includes(r.slot)))
                throw Error('缺服装图或槽位');
              if (kind === 'weapon' && (!preview.image || !r.base)) throw Error('缺武器图或基础武器');
            }
            for (const [k, v] of links) files.set(k, v);
            keys.add(run);
            items.push({
              id,
              value,
              run,
              name,
              preview,
              ok: true,
              builtin: true,
              category: '待审 · ' + batch,
              version,
              slot: r.slot,
              base: r.base,
              summary: batch + ' · ' + version,
            });
          } catch (e) {
            errors.push(batch + ' / ' + (r?.name ?? '?') + ' · ' + e.message);
          }
        }
      } catch (e) {
        errors.push(batch + ' · ' + e.message);
      }
    }
  }
  scan(base);
  return { files, items, errors };
}

export function readCandidate(files, path) {
  const file = files.get(path);
  if (file && existsSync(file) && realpathSync(file) === file && lstatSync(file).isFile())
    return readFileSync(file);
}
