import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';

const tests = readdirSync('tests/architecture').filter(f=>f.endsWith('.test.mjs'))
  .map(f=>'tests/architecture/'+f);
for (const args of [
  ['--test',...tests],
  ['--test','tests/integration/runtime.test.mjs'],
  ['scripts/architecture/check.mjs'],
  ['scripts/architecture/contracts.mjs'],
  ['node_modules/typescript/bin/tsc','--noEmit'],
]) {
  console.log('Running', ...args);
  const result = spawnSync(process.execPath,args,{stdio:'inherit'});
  if (result.error || result.status !== 0) process.exitCode = 1;
}
