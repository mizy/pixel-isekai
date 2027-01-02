import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
const path = resolve('src/data/characters/life.json');
let api;
async function load() {
  const { module: data } = await runnerImport(resolve('src/data/index.ts'), { configFile: false });
  const { module: world } = await runnerImport(resolve('src/world/index.ts'), { configFile: false });
  const roster = world.createWorldQuery().npcSpawns.map(({ id, name }) => ({ id, name }));
  const ids = new Set(roster.map((n) => n.id));
  return {
    roster,
    life: (config) => data.readLifeConfig(config, ids),
    lines: (config) => data.readLineCatalog(config, ids),
  };
}
export function lifeStore(request, file = path) {
  return store(request, file, 'life');
}
export function lineStore(request, file = resolve('src/data/dialogues/resident-lines.json')) {
  return store(request, file, 'lines');
}
async function store(request, file, kind) {
  const rules = await (api ??= load());
  const { roster } = rules,
    validate = rules[kind];
  if (!request) return { roster, config: validate(JSON.parse(readFileSync(file, 'utf8'))) };
  let body = '';
  request.setEncoding('utf8');
  for await (const part of request) {
    body += part;
    if (body.length > (kind === 'lines' ? 2097152 : 262144)) throw Error('配置过大');
  }
  const { previous, config } = JSON.parse(body);
  const next = validate(config);
  const current = validate(JSON.parse(readFileSync(file, 'utf8')));
  if (JSON.stringify(current) !== JSON.stringify(previous)) throw Error('其他窗口已修改配置，请刷新后合并');
  const tmp = file + '.' + process.pid + '.tmp';
  try {
    writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', { flag: 'wx' });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
  return { roster, config: next };
}
