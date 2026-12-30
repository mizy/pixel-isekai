import {spawnSync} from 'node:child_process';
import {readdirSync,globSync} from 'node:fs';

function testFiles(directory) {
  const files = readdirSync(directory).filter(name => name.endsWith('.test.mjs')).sort();
  if (!files.length) throw Error('No tests in ' + directory);
  return files.map(name => directory + '/' + name);
}
function skillTests(){
  const paths=globSync('.agents/skills/pixel-*/**/*.test.mjs').sort();
  for(const name of ['benchmark','art-factory','world-rules'])
    if(!paths.some(p=>p.includes('/pixel-'+name+'/')))throw Error('Missing tool tests '+name);
  return paths;
}
for (const args of [
  ['--test',...testFiles('tests/architecture')],
  ['--test',...skillTests()],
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
