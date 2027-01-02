import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './frames.mjs';

const {templateSkills, ACTIVE_SKILL_IDS}=await load('data');
const source=resolve('src/data/skills/templates.ts');
const {runSkillTrial}=(await runnerImport(resolve('tools/workbench/live/skill-trial.js'),{configFile:false})).module;

export function checkCandidate(row) {
  const base=templateSkills.find(s=>s.action.kind===row?.action?.kind);
  if(!base)throw Error('action.kind 需为 launch 或 pulse');
  const fields=x=>Object.keys(x).sort().join(',');
  if(fields(row)!==fields(base)||fields(row.action)!==fields(base.action))throw Error('字段与模板不匹配');
  if(typeof row.id!=='string'||!/^[a-z][a-z0-9_]{1,40}$/.test(row.id) ||
    [...ACTIVE_SKILL_IDS,'slash','ward','step','attack','power','guard','kick','throw','jump','jump_attack','constructor'].includes(row.id))
    throw Error('请提供未占用的技能 ID');
  for(const k of ['name','short','desc'])if(typeof row[k]!=='string'||!row[k].trim())throw Error(k+' 不能为空');
  if([...row.short].length>2)throw Error('短名最多两个字');
  if(!['luna','geln'].includes(row.teacher) || !Number.isInteger(row.level)||row.level<1||row.level>99)
    throw Error('teacher / level 需为露娜或格伦及有效等级');
  if(!Number.isInteger(row.icon)||row.icon<0||row.icon>35||!/^#[a-f0-9]{6}$/i.test(row.color))
    throw Error('无效 icon 或 color');
  for(const k of ['mp','cooldown','windup','recover'])
    if(!Number.isFinite(row[k])||row[k]<0||row[k]>(k==='mp'?30:k==='cooldown'?120:3))throw Error(k+' 超出范围');
  if(!Number.isInteger(row.mp)||row.presentation!==base.presentation)throw Error('mp 或 presentation 无效');
  const radius=row.action.radius;
  if(base.action.kind==='pulse' ? !(Number.isFinite(radius)&&radius>=16&&radius<=96)
    : row.action.body!=='stone'||row.cooldown<1.4)throw Error('无效模板参数');
  const {mp,cooldown,windup,recover}=row;
  const candidate={mp,cooldown,windup,recover,radius};
  const trial=options=>runSkillTrial(base.id,{candidate,distance:radius?radius-2:60,...options});
  const hit=trial({});
  if(hit.hits.length!==1||hit.spent!==mp||trial({interrupt:true}).hits.length||trial({blocked:true}).hits.length)
    throw Error('命中、消耗、中断或遮挡对照失败');
  return {id:row.id,release:hit.release,hits:hit.hits,spent:hit.spent};
}

// AI authoring starts from the checked-in template. Review pages never write assets.
export function draftSkill(template,id){
  const base=templateSkills.find(s=>s.id===template);
  if(!base)throw Error('请选择已注册的技能模板');
  const row={...base,id};
  checkCandidate(row);
  return row;
}

export function registerSkill(file,write=false){
  const row=JSON.parse(readFileSync(file,'utf8'));
  const receipt=checkCandidate(row);
  if(write){
    const original=readFileSync(source,'utf8');
    const marker='] as const);';
    if(!original.endsWith(marker+'\n')||original.includes('"id":"'+row.id+'"'))throw Error('技能目录已变化');
    const temp=source+'.'+process.pid+'.tmp';
    writeFileSync(temp,original.replace(marker,()=> '  '+JSON.stringify(row)+',\n'+marker),{flag:'wx'});
    renameSync(temp,source);
  }
  return {...receipt,registered:write};
}
