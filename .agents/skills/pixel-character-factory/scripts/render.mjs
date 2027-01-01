import {nativeImage} from "./native.mjs";
import {execFileSync} from 'node:child_process';
import {homedir} from 'node:os';
import {resolve,dirname,join} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import assert from 'node:assert/strict';

// Opt-in project CAH backend. No automatic provider switch on refusal or quota errors.
export async function render(brief,path,reference){
  const command=process.env.RESIDENT_IMAGE_COMMAND;
  if(command==="codex")return nativeImage(brief,path,reference);
  if(command==='local-image'){
    const script=join(homedir(),'.codex/skills/local-image/scripts/render.py');
    const args=['--tier','fine','--out',resolve(path)];
    if(reference)args.push('--ref',resolve(reference));
    execFileSync(script,[...args,'--',brief],{stdio:['ignore','inherit','inherit']});
    assert(readFileSync(path).subarray(1,4).toString()==='PNG','本机生图未返回 PNG');
    return;
  }
  assert(command,'未配置生图程序');
  if(command!=='cah'){
    execFileSync(command,reference?[path,reference]:[path],{
      input:brief,timeout:360000,stdio:['pipe','inherit','inherit']});
    return;
  }
  const out=join(dirname(path),'cah-'+(reference?'portrait':'sheet'));
  const args=['doubao:image','--new-chat','--out-dir',out,'--prompt',
    brief.replace(/transparent/ig,'flat vivid chroma green #00ff00 background')+' Use solid #00ff00 outside cutouts only.'];
  if(reference)args.push('--reference',reference);
  execFileSync('pnpm',args,{cwd:process.env.CAH_REPO_ROOT||resolve('../claude-agent-hub'),timeout:360000});
  const {images}=JSON.parse(readFileSync(join(out,'doubao-result.json')));
  assert(images?.length,'生图没有返回图片');
  const img=await loadImage(images[0]);
  const canvas=createCanvas(img.width,img.height),ctx=canvas.getContext('2d');
  ctx.drawImage(img,0,0);
  const raw=ctx.getImageData(0,0,img.width,img.height),p=raw.data;
  for(let i=0;i<p.length;i+=4){
    const green=p[i+1]-Math.max(p[i],p[i+2]);
    if(green>50&&p[i+1]>145)p[i+3]*=Math.max(0,1-(green-50)/75);
  }
  ctx.putImageData(raw,0,0);
  writeFileSync(path,canvas.toBuffer('image/png'));
}
