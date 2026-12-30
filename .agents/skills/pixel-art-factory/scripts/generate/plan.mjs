// Pin authored inputs, without copying images into JSON or rewriting the source recipe.
import {readFileSync,realpathSync,writeFileSync,mkdirSync} from 'node:fs';
import {relative,isAbsolute,join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {digest,id} from '../validation/checks.mjs';

function local(path){
  const name=relative(process.cwd(),realpathSync(path));
  if(!name||isAbsolute(name)||name==='..'||name.startsWith('../'))throw Error('Expected project asset');
  return name;
}
const sum=value=>digest(Buffer.from(JSON.stringify(value)));
const types=new Set(['rig','creature','legacy','sword','hammer','lantern','texture','district']);

export function describe(row){
  const files={};
  function pin(path){
    if(!path||path.startsWith('data:'))return;
    const name=local(path);
    files[name]=digest(readFileSync(name));
  }
  pin(row.project);
  pin(row.image);
  pin(row.source);
  for(const op of row.ops??[])if(op.op==='bindImage')pin(op.image);
  return {id:id(row.id),type:row.type,entry:sum(row),files};
}
export function checkPlan(spec){
  if(spec.version!==1||!Array.isArray(spec.items)||!spec.items.length)throw Error('Invalid batch');
  const ids=new Set();
  for(const item of spec.items){
    if(!types.has(item.type))throw Error('Unknown type '+item.type);
    if(ids.has(id(item.id)))throw Error('Duplicate item '+item.id);
    ids.add(item.id);
  }
  if(Object.hasOwn(spec,'masterLocks')&&!isDeepStrictEqual(spec.items.map(describe),spec.masterLocks))
    throw Error('Master or recipe changed. Review the edited source and create a new plan.');
}
export function select(spec,selection=[]){
  checkPlan(spec);
  const targets=new Set(selection.map(id));
  const items=spec.items.filter(item=>!targets.size||targets.has(item.id));
  if(targets.size!==selection.length||(targets.size&&items.length!==targets.size))
    throw Error('Unknown or duplicate selection');
  return {version:1,items,masterLocks:items.map(describe)};
}
export function plan(batch,file,selection){
  const path=local(file);
  if(!path.endsWith('.json'))throw Error('Expected recipe JSON');
  const result=select(JSON.parse(readFileSync(path)),selection);
  const dir='.verify/art-factory/plans';
  const output=join(dir,id(batch)+'.json');
  mkdirSync(dir,{recursive:true});
  writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  return {output,items:result.items.map(({id,type,focus,kind,anchor,grip,locks})=>({
    id,type,focus,kind,anchor,grip,locks:locks?.length??0,
  }))};
}
