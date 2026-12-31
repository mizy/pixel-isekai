import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {resolve,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';

test('Dot e2e evidence scripts parse and all literal local import targets exist at their checked-in paths',()=>{
 const root=resolve('tests/e2e');
 const files=fs.readdirSync(root).filter(n=>n.startsWith('dot-')&&n.endsWith('.mjs'));
 assert.ok(files.length>=20);
 for(const name of files){
  const file=resolve(root,name);
  const syntax=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
  assert.equal(syntax.status,0,`${name}: ${syntax.stderr??''}`);
  const source=fs.readFileSync(file,'utf8');
  for(const [,specifier] of source.matchAll(/(?:from\s*|import\(\s*)['"](\.[^'"]+)['"]/g)){
   const target=resolve(dirname(file),specifier);
   assert.ok(fs.existsSync(target)&&fs.statSync(target).isFile(),`${name}: missing local import ${specifier}`);
  }
 }
});
