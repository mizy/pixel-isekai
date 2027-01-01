// Read Git objects in bounded batches. Never validate a different copy from the worktree.
import { execFileSync, spawnSync, spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
const [mode, base, head] = process.argv.slice(2);
if (mode !== '--check') {
  const result = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--check', ...process.argv.slice(2)], {
    stdio: 'inherit', timeout: 8500, killSignal: 'SIGKILL',
  });
  if (result.error) console.error('Git 快检未完成', result.error.message);
  process.exit(result.status ?? 1);
}
const git = (args, input) => execFileSync('git', args, { input, maxBuffer: 128 * 1024 * 1024 });
const range = base === '--cached' ? ['--cached'] : [
  /^0+$/.test(base) ? git(['hash-object', '-t', 'tree', '--stdin'], '').toString().trim() : base, head,
];
// Whitespace and blob checks are independent. Both must finish within the same deadline.
const whitespace = spawn('git', ['diff', '--check', ...range, '--'], {stdio:'inherit'});
const checked = new Promise(resolve => whitespace.once('close', code => resolve(code === 0)));
const raw = git(['diff','--raw','--no-abbrev','--no-renames','--diff-filter=AMT','-z', ...range,'--']);
const fields = raw.toString().split('\0');
const files = [];
for (let i = 0; i < fields.length - 1; i += 2) {
  const [,mode,,oid] = fields[i].split(' ');
  const name = fields[i + 1];
  if (!mode.startsWith('100') || /^(node_modules|dist|coverage|vendor)\//.test(name)) continue;
  if (/\.(?:[cm]?[jt]sx?|css|scss|html|sh|py|wgsl|glsl|vert|frag|lua|rs|c|cpp|h|json)$/i.test(name))
    files.push({name,oid});
}
const batches = [];
if (files.length) {
  const sizes = git(['cat-file','--batch-check=%(objectsize)'], files.map(f=>f.oid+'\n').join('')).toString().split('\n');
  let bytes = 0;
  for (const [i,file] of files.entries()) {
    const size = Number(sizes[i]);
    if (!Number.isSafeInteger(size)) throw Error('无法读取 '+file.name);
    if (!batches.length || bytes + size > 48*1024*1024) {
      batches.push([]);
      bytes = 0;
    }
    batches.at(-1).push(file);
    bytes += size + 100;
  }
}
const run = promisify(execFile);
async function worker(){
  while (batches.length) {
    const batch = batches.shift();
    const task = run('git',['cat-file','--batch'],{encoding:'buffer',maxBuffer:128*1024*1024});
    task.child.stdin.end(batch.map(f=>f.oid+'\n').join(''));
    const {stdout} = await task;
    await checkBatch(batch,stdout);
  }
}
await Promise.all(Array.from({length:Math.min(3,batches.length)},worker));
if (!(await checked)) process.exitCode=1;
console.log('Git 快检', files.length, '个代码或数据文件');

async function checkBatch(batch,blobs){
  let offset = 0;
  for (const {name,oid} of batch) {
    const end = blobs.indexOf(10,offset);
    const [id,type,size] = blobs.toString('ascii',offset,end).split(' ');
    if (id!==oid || type!=='blob') throw Error('无法读取 '+name);
    const body = blobs.toString('utf8',end+1,end+1+Number(size));
    offset = end+2+Number(size);
    if (/\.json$/i.test(name)) {
      try { JSON.parse(body); } catch(e) { throw Error(name+' '+e.message); }
      continue;
    }
    const {lines} = await import('./inspect.mjs');
    if (lines(body)>500) throw Error(name+' 超过 500 行');
    if (!/\.[cm]?[jt]sx?$/i.test(name)) continue;
    const {default:ts} = await import('typescript');
    const source = ts.createSourceFile(name,body,ts.ScriptTarget.Latest,false);
    for(const error of source.parseDiagnostics) {
      console.error(name+':'+(source.getLineAndCharacterOfPosition(error.start).line+1),ts.flattenDiagnosticMessageText(error.messageText,' '));
      process.exitCode=1;
    }
  }
}
