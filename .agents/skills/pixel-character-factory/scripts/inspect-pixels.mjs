import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,readdirSync,mkdirSync,mkdtempSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {inspectPair} from './pixel-diff.mjs';
import {standingArt} from './standing.mjs';
import {compare} from './compare.mjs';
import assert from 'node:assert/strict';

const args=process.argv.slice(2);
const read=file=>JSON.parse(readFileSync(file,'utf8'));
async function canvas(file){
  const image=await loadImage(readFileSync(file));
  const c=createCanvas(image.width,image.height);
  c.getContext('2d').drawImage(image,0,0);
  return c;
}
mkdirSync('.verify',{recursive:true});
const out=mkdtempSync(resolve('.verify','resident-diff-'));
let error;
try{
  if(args[0]==='--images'){
    assert(args.length===3,'--images reference.png assembled.png');
    inspectPair(out,'pair',await canvas(args[1]),await canvas(args[2]));
  }else{
    const [id,run]=args;
    assert(args.length<=2&&/^[a-z][a-z0-9_-]{1,48}$/.test(id??''),'用法: 角色ID [导出目录] 或 --images 原画 拼接图');
    const root=resolve('art-source/characters',id);
    const profile=read(join(root,'profile.json'));
    assert(profile.id===id&&profile.standing,'缺少已标注的五向站姿，请先完成原画与骨点标注');
    const art=await standingArt(join(root,'standing'),profile,out);
    if(run){
      assert(read(join(run,id+'.json')).id===id,'导出角色不匹配');
      await compare(out,id,art,run);
    }
  }
}catch(e){error=e.message}
const dir=join(out,'pixel-diff');
const reports=existsSync(dir)?readdirSync(dir).filter(f=>f.endsWith('.json')).map(file=>{
  const {pass,exact,iou,mae,extra,missing,color,hotspots,joints}=read(join(dir,file));
  const shifts=Object.entries(joints).filter(([,j])=>j.shift).map(([id,j])=>({id,...j.shift}));
  return {file,shifts,pass,exact,iou,mae,extra,missing,color,top:hotspots[0]??null};
}):[];
const pass=!error&&reports.length>0&&reports.every(r=>r.pass);
console.log(JSON.stringify({dir,pass,error,reports}));
process.exitCode=pass?0:1;
