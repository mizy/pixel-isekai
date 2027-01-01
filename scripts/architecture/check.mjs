import { sessionBoundaries } from './session-boundaries.mjs';
import { checkActorWrites } from './actor-writes.mjs';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync, readdirSync } from 'node:fs';
import { inspect } from './inspect.mjs';
import { domains, allowed } from './domains.mjs';

const listing = spawn('git', ['ls-files', '-co', '--exclude-standard', '-z'], {stdio:['ignore','pipe','inherit']});
const listed = new Promise(resolve => listing.once('close', code => resolve(code === 0)));
const names = new Set();
let pending = '';
for await (const chunk of listing.stdout.setEncoding('utf8')) {
  const paths = (pending+chunk).split('\0');
  pending = paths.pop();
  for (const path of paths) names.add(path);
}
if (!await listed || pending) throw Error('无法完整读取 Git 文件列表');
const files = [...names].filter(f => f && existsSync(f) && statSync(f).isFile());
const read = path => readFileSync(path, 'utf8');
const issues = inspect(process.cwd(), files);
for (const file of files) {
  if (file.startsWith('src/') && file.endsWith('.ts') || file === 'tools/skeleton/studio/preview.mjs') {
    issues.push(...sessionBoundaries(file, read(file)));
  }
}
issues.push(...checkActorWrites(process.cwd()));
const active = new Set(), visited = new Set();
function validate(name) {
  if (active.has(name)) return issues.push('POLICY cycle at '+name);
  if (visited.has(name)) return;
  if (!Object.hasOwn(domains,name)) return issues.push('POLICY unknown target '+name);
  visited.add(name);
  active.add(name);
  for (const other of allowed(name)) validate(other);
  active.delete(name);
}
for (const name of Object.keys(domains)) validate(name);
const folders = readdirSync('src', {withFileTypes:true}).filter(d => d.isDirectory()).map(d => d.name);
const tree = read('docs/technical/architecture.md').split('```text\nsrc/\n')[1]?.split('```')[0] ?? '';
const stack = ['src'];
const documented = new Set();
for (const row of tree.trimEnd().split('\n')) {
  const match = row.match(/^([ │]*)(?:├|└)── ([\w-]+)\/$/);
  if (!match) { issues.push('TREE invalid directory line: ' + row); continue; }
  stack.length = 1 + match[1].length / 4;
  stack.push(match[2]);
  documented.add(stack.join('/'));
}
const actual = new Set();
for (const f of files.filter(f => f.startsWith('src/'))) {
  const parts = f.split('/');
  while (parts.pop() && parts.length > 1) actual.add(parts.join('/'));
}
for (const path of new Set([...actual, ...documented])) {
  if (!actual.has(path) || !documented.has(path)) issues.push('TREE directory mismatch ' + path);
}
for (const name of new Set([...folders, ...Object.keys(domains)])) {
  const path = 'docs/technical/modules/' + name + '.md';
  if (!folders.includes(name) || !Object.hasOwn(domains,name) || !existsSync(path)) {
    issues.push('DOMAIN missing directory, policy or documentation: ' + name);
  } else if (!read(path).includes('允许直接依赖：' + (allowed(name).join('、') || '无') + '。')) {
    issues.push('POLICY dependency list differs: ' + name);
  }
}
console.log('Architecture:', files.length, 'files,', folders.length, 'domains,', issues.length, 'violations');
if (issues.length) {
  console.error(issues.join('\n'));
  process.exitCode = 1;
}
