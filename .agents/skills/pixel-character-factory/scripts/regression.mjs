import {promisify} from 'node:util';
import {execFile,execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {withStudio} from './verify.mjs';

mkdirSync('.verify',{recursive:true});
const out=mkdtempSync(resolve('.verify','resident-regression-'));
console.log(out);
const report={builds:{},checks:{}};
function run(file,args=[]){
  return execFileSync(process.execPath,[file,...args],{encoding:'utf8',timeout:240000});
}
await Promise.all([['geln','sturdy'],['xiaoman_cat','quadruped']].map(async ([id,body])=>{
  const args=['--verify-only'];
  const {stdout}=await promisify(execFile)(process.execPath,['.agents/skills/pixel-character-factory/scripts/build.mjs',id,...args],{timeout:300000});
  const path=stdout.split(' {')[0].trim();
  const {checks}=JSON.parse(readFileSync(join(path,'report.json')));
  assert.equal(Object.keys(checks).length,5);
  if(id==='geln'){
    const src='art-source/characters/geln/parts.';
    assert(readFileSync(join(path,id+'.webp')).equals(readFileSync(src+'webp')));
    const donor=JSON.parse(readFileSync(src+'json')), result=JSON.parse(readFileSync(join(path,id+'.json')));
    assert.deepEqual(result.parts,donor.parts);
    for(const [name,frames] of Object.entries(donor.clips))assert.deepEqual(result.clips[name],frames);
  }
  report.builds[body]={path,checks};
  console.log(body,path);
}));
const tests=run('--test',['resident-pipeline','resident-hd','owned-residents','interface-views','production-actors','chapter-one']
  .map(name=>'tests/integration/'+name+'.test.mjs'));
writeFileSync(join(out,'tests.log'),tests);
const sources={geln:report.builds.sturdy.path,xiaoman_cat:report.builds.quadruped.path};
await withStudio(check=>{
  for(const id of ['mira','geln','xiaoman_cat']){
    report.checks[id]=check('check.mjs',id==='mira'?[id]:[id,'--candidate']);
  }
  report.checks.faces=check('check-faces.mjs');
},sources);
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));
console.log(report.checks);
