import {existsSync, copyFileSync, writeFileSync, mkdirSync, readFileSync, renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {render} from './render.mjs';
import {prepare,prompt} from './templates.mjs';
import assert from 'node:assert/strict';

// A local renderer accepts a UTF-8 prompt on stdin and an absolute output filename.
// Only an explicitly configured executable may send a brief to a provider.
export async function materialize(root,profile,out){
  assert(profile.body==='quadruped','人形必须从完整五向站姿拆件');
  const brief=prompt(profile);
  writeFileSync(join(out,'prompt.txt'),brief);
  if(existsSync(join(root,'turnaround.png')))return prepare(root,profile);
  const renderer=process.env.RESIDENT_IMAGE_COMMAND;
  assert(renderer,'缺少分件原图，请配置 RESIDENT_IMAGE_COMMAND 或使用 '+join(out,'prompt.txt')+' 生成 turnaround.png');
  for(let n=1;n<=2;n++){
    const folder=join(out,'attempt-'+n);
    mkdirSync(folder);
    const path=join(folder,'turnaround.png');
    await render(brief,path);
    let result;
    try{result=await prepare(folder,profile)}
    catch(e){
      writeFileSync(join(folder,'failure.txt'),e.message);
      if(n===2)throw e;
      continue;
    }
    copyFileSync(path,join(root,'turnaround.png'));
    return result;
  }
}

export function register(profile,out){
  const {id,name,body}=profile;
  const root=resolve('.verify/residents',id);
  mkdirSync(root,{recursive:true});
  const run=out.split('/').pop();
  const temp=join(root,run+'.tmp');
  writeFileSync(temp,JSON.stringify({id,name,body,run}));
  renameSync(temp,join(root,'current.json'));
}

export function loadBrief(arg){
  const external=arg.endsWith('.json');
  const file=external?resolve(arg):resolve('art-source/characters',arg,'profile.json');
  const p=JSON.parse(readFileSync(file,'utf8'));
  prompt(p);
  if(!external)assert.equal(p.id,arg);
  const root=resolve('art-source/characters',p.id);
  if(external){
    mkdirSync(root,{recursive:true});
    const local=join(root,'profile.json');
    if(existsSync(local))assert.deepEqual(JSON.parse(readFileSync(local)),p,'同名角色已有不同人设');
    else {
      assert(!existsSync(join(root,'recipe.json'))&&!existsSync(join(root,'turnaround.png')),'已有资产未绑定该人设');
      copyFileSync(file,local);
    }
  }
  return p;
}
