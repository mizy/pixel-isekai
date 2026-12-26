import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';

function testFiles(directory) {
  const files = readdirSync(directory).filter(name => name.endsWith('.test.mjs')).sort();
  if (!files.length) throw Error('No tests in ' + directory);
  return files.map(name => directory + '/' + name);
}
for (const args of [
  ['--test',...testFiles('tests/architecture')],
  ['--test',...testFiles('tests/unit'),...testFiles('tests/integration')],
  ['scripts/verify/content.mjs'],
  ['scripts/architecture/check.mjs'],
  ['scripts/architecture/delivery.mjs'],
  ['scripts/architecture/contracts.mjs'],
  ['node_modules/typescript/bin/tsc','--noEmit'],
]) {
  console.log('Running', ...args);
  const result = spawnSync(process.execPath,args,{stdio:'inherit'});
  if (result.error || result.status !== 0) process.exitCode = 1;
}
