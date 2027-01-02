// AI production entry. Validate the entire cast before replacing a single recipe.
import { load } from '../../../../tools/workbench/frames.mjs';
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
const { loadAssembly, withRecipe, assemblyFiles } = await load('assets');
const root = process.env.ACTOR_OUTPUT?process.env.ACTOR_OUTPUT+'/../':'public/assets/';
const json = (p) => JSON.parse(readFileSync(p));
const lib = await loadAssembly(
  (path) => readFileSync(root + path),
  (path) => json(root + path),
);
const [input, flag] = process.argv.slice(2);
if (input) {
  const value = json(input);
  const rows = Array.isArray(value) ? value : [value];
  if (!rows.length || new Set(rows.map((r) => r.id)).size !== rows.length) throw Error('空批次或重复身份');
  const target = root + assemblyFiles.cast;
  const source='art-source/characters/cast.json';
  const output = json(source);
  for (const recipe of rows) {
    const cell = Object.keys(lib.cells).find((k) => lib.cells[k].id === recipe.id);
    await lib.prepareAnatomy(recipe.body, recipe.anatomy ?? {});
    const next = withRecipe(lib, cell, recipe);
    await next.prepare(recipe.slots);
    if(next.missing.some(k=>k.startsWith('page/')))throw Error(next.missing.join(', '));
    output[recipe.id] = recipe;
  }
  if (flag === '--apply') {
    const temp = target + '.' + process.pid;
    try {
      writeFileSync(temp, JSON.stringify(output, null, 2) + '\n');
      writeFileSync(source,readFileSync(temp));
      renameSync(temp, target);
    } finally {
      rmSync(temp, { force: true });
    }
  } else if (flag) throw Error('仅支持 --apply');
  console.log(
    rows.map((r) => r.id),
    flag ? '已更新' : '校验通过，未写入',
  );
} else console.log(Object.keys(lib.cast).length, '个正式角色', lib.catalog);
