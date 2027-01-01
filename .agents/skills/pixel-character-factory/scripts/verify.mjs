import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {register} from './create.mjs';

export async function withStudio(run,sources={}){
  const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{
    env:{...process.env,STUDIO_HD_RUNS:JSON.stringify(sources),STUDIO_PORT:'0',STUDIO_REVIEW_REDIRECT:''},stdio:['ignore','pipe','inherit']});
  try{
    const [line]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Studio 启动失败')})]);
    const port=new URL(line.toString().trim()).port;
    assert(port);
    const check=(file,args=[])=>execFileSync(process.execPath,['.agents/skills/pixel-character-factory/scripts/'+file,...args],{
      env:{...process.env,STUDIO_PORT:port},encoding:'utf8',timeout:120000}).split('\n')[0];
    return run(check);
  }finally{server.kill()}
}
export async function verifyCandidate(profile,out){
  const evidence=await withStudio(check=>check('check.mjs',[profile.id,'--candidate']),{[profile.id]:out});
  writeFileSync(join(out,'studio.json'),JSON.stringify({evidence}));
  register(profile,out);
  console.log('Studio',evidence);
}
