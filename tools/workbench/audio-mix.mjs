import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const file=fileURLToPath(new URL('../../src/audio/mix.json',import.meta.url));
export function readMix(){return JSON.parse(readFileSync(file,'utf8'))}
export function applyMix(current,patch){
  const {bank,id,volume,routes}=patch;
  if(!['tracks','effects'].includes(bank)||typeof id!=='string'||!Object.hasOwn(current[bank],id)
    ||!Number.isInteger(volume)||volume<0||volume>100)throw Error('无效音量或资产');
  const next=structuredClone(current);
  next[bank][id].volume=volume;
  if(bank==='effects'){
    const source=patch.source;
    if(typeof source!=='string'||!Object.hasOwn(current.effects,source)||current.effects[source].kind!==current.effects[id].kind)
      throw Error('音效与事件类型不匹配');
    next.effects[id].source=source;
  }
  if(bank==='tracks'){
    for(const key of Object.keys(current.routes)){
      const value=routes?.[key];
      if(typeof value!=='string'||!Object.hasOwn(current.tracks,value))throw Error('无效场景配乐');
      next.routes[key]=value;
    }
  }
  return next;
}
export async function saveMix(req){
  let body='';
  req.setEncoding('utf8');
  for await(const part of req){
    body+=part;
    if(body.length>4096)throw Error('请求过大');
  }
  const current=readMix(),patch=JSON.parse(body);
  if(!['tracks','effects'].includes(patch.bank)||!Object.hasOwn(current[patch.bank],patch.id)
    ||current[patch.bank][patch.id].volume!==patch.previous ||
    (patch.bank==='effects'&&patch.originalSource!==current.effects[patch.id].source)||
    (patch.bank==='tracks'&&JSON.stringify(current.routes)!==JSON.stringify(patch.original)))
    throw Error('配置已变更，请刷新再调整');
  const next=applyMix(current,patch);
  const temp=file+'.'+process.pid+'.tmp';
  writeFileSync(temp,JSON.stringify(next,null,2)+'\n',{flag:'wx'});
  renameSync(temp,file);
  return next;
}
