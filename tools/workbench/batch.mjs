import { mkdirSync, writeFileSync, readFileSync, renameSync, mkdtempSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { root, run, result } from './run.mjs';
import { resolveJob } from './catalog.mjs';
const path = (id) => {
  if (!/^batch-[A-Za-z0-9]+$/.test(id)) throw Error('Invalid batch');
  return join(root, id, 'plan.json');
};
export const plan = (id) => JSON.parse(readFileSync(path(id)));
export function activate(id) {
  const record = plan(id);
  if (!record.complete) throw Error('Incomplete batch');
  const items = record.jobs.map((j) => result(j.receipt.run));
  const active = join(root, 'active.json'),
    temp = join(root, id, 'activate.tmp');
  writeFileSync(temp, JSON.stringify({ id }));
  renameSync(temp, active);
  return items;
}
export function active() {
  const pointer = join(root, 'active.json');
  if (!existsSync(pointer)) return [];
  return plan(JSON.parse(readFileSync(pointer)).id).jobs.map((j) => result(j.receipt.run));
}
export async function batch(request, executor = run) {
  const previous = typeof request === 'string' ? plan(request) : null;
  const spec = previous ? previous.jobs : request;
  if (!Array.isArray(spec) || !spec.length || spec.length > 9) throw Error('Invalid batch size');
  const done = new Set();
  const jobs = spec.map(({ id, value, requires = [] }) => {
    const job = resolveJob(id, value);
    if (done.has(id) || !Array.isArray(requires) || !requires.every((dep) => done.has(dep)))
      throw Error('Duplicate or unordered dependency ' + id);
    done.add(id);
    return { id, value: job.value, requires };
  });
  mkdirSync(root, { recursive: true });
  const id = mkdtempSync(join(root, 'batch-')).slice(root.length + 1);
  const record = { id, parent: previous?.id, jobs, complete: false };
  const save = () => {
    writeFileSync(path(id) + '.tmp', JSON.stringify(record));
    renameSync(path(id) + '.tmp', path(id));
  };
  save();
  for (const [i, job] of jobs.entries()) {
    const inputs = job.requires.map((k) => jobs.find((j) => j.id === k).receipt);
    if (inputs.some((r) => !r?.ok)) {
      job.blocked = true;
      save();
      continue;
    }
    job.inputs = inputs.map((r) => r.run);
    const last = previous?.jobs[i];
    if (last?.receipt?.ok && JSON.stringify(last.inputs) === JSON.stringify(job.inputs)) {
      try {
        result(last.receipt.run);
        job.receipt = last.receipt;
      } catch {}
    }
    if (!job.receipt) {
      try {
        job.receipt = await executor(job.id, job.value, job.inputs);
      } catch (e) {
        job.receipt = { ok: false, error: e.message };
      }
    }
    save();
  }
  record.complete = jobs.every((j) => j.receipt?.ok);
  save();
  return record;
}
