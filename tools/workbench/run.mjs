import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
  renameSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { catalog, resolveJob } from './catalog.mjs';
import { art } from './art.mjs';
import { labs } from './labs.mjs';
import { execFileSync } from 'node:child_process';

export const root = resolve('.verify/workbench');
const store = (file, obj) => writeFileSync(file, JSON.stringify(obj));
export function history() {
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .filter((n) => /^run-[a-zA-Z0-9]+$/.test(n))
    .flatMap((n) => {
      const path = join(root, n, 'receipt.json');
      return existsSync(path) ? [JSON.parse(readFileSync(path))] : [];
    })
    .sort((a, b) => b.time.localeCompare(a.time));
}
export function result(run) {
  if (!history().some((h) => h.run === run && h.ok)) throw Error('无可用产物');
  return JSON.parse(readFileSync(join(root, run, 'output.json')));
}
export async function run(id, value, inputs = [], options = {}) {
  const job = resolveJob(id, value);
  mkdirSync(root, { recursive: true });
  const out = mkdtempSync(join(root, 'run-'));
  const receipt = {
    id,
    value: job.value,
    inputs,
    run: out.slice(root.length + 1),
    time: new Date().toISOString(),
    head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  };
  try {
    const data = await { ...art, ...labs }[id](job.value, out, inputs.map(result), options);
    const { frames, ...details } = data;
    store(join(out, 'recipe.json'), { ...receipt, ...details });
    store(join(out, 'output.json'), { ...receipt, ...data });
    Object.assign(receipt, { ok: true, summary: data.summary, check: data.check });
  } catch (e) {
    Object.assign(receipt, { ok: false, error: e.message.slice(0, 450) });
  }
  store(join(out, 'receipt.tmp'), receipt);
  renameSync(join(out, 'receipt.tmp'), join(out, 'receipt.json'));
  return receipt;
}
export function latest() {
  const rows = history();
  return catalog.flatMap(({ id }) => {
    const h = rows.find((x) => x.id === id && x.ok);
    return h ? [result(h.run)] : [];
  });
}
