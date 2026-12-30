import {readFileSync,existsSync,globSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const [key='list',mode]=process.argv.slice(2);
const entries=globSync('.agents/skills/pixel-*/check.json').sort().map(path=>{
  const name=path.split('/')[2];
  const {tests}=JSON.parse(readFileSync(path,'utf8'));
  if(!tests.length||!tests.every(file=>/^(tests|\.agents\/skills)\/[\w/-]+\.test\.mjs$/.test(file)&&existsSync(file)))
    throw Error('无效专项入口 '+name);
  return [name,tests];
});
if(key==='list')console.table(entries.map(([name,tests])=>({name,tests:tests.length})));
else{
  const pair=entries.find(([name])=>name===key||name==='pixel-'+key);
  if(!pair)throw Error('使用 pnpm skill:check list 查看入口');
  console.log(pair[0],pair[1]);
  if(mode!=='--list'){
    const result=spawnSync(process.execPath,['--test',...pair[1]],{stdio:'inherit'});
    if(result.error)throw result.error;
    process.exitCode=result.status??1;
  }
}
