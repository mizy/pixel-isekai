import fs from 'node:fs';import path from 'node:path';import {createCanvas,loadImage} from '@napi-rs/canvas';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),src=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(src,'receipt.json'))),project=path.join(root,'room');
const names=meta.cells.map(x=>x.id),body={root:[null,0,0],base:['root',0,0],wrist:['root',945,427]},parts=[{id:'base',path:'base.png',pivot:[2,2],license:'Exact production key art, resampled for project preview'}];
for(const p of meta.cells){body[p.id]=['wrist',945,427];parts.push({id:p.id,path:p.id+'.png',pivot:p.pivot,license:'Original generated hand articulation preserving existing teal-black windbreaker'});}
const spec={duration:1120,loop:false,tracks:{
 'wrist.x':[[0,44],[200,20],[440,0],[680,0],[950,28],[1110,80]],
 'wrist.y':[[0,108],[200,75],[440,-24],[680,-22],[950,45],[1110,140]],
 'wrist.r':[[0,5],[200,3],[440,0],[680,0],[950,6],[1110,10]],
},events:[]};
const ranges=[[0,240],[240,440],[440,720],[720,1040]];
for(let i=0;i<names.length;i++){const [a,b]=ranges[i],n=names[i];spec.tracks[n+'.alpha']=[...(a>0?[[0,0,'step']]:[]),[a,1,'step'],[b,0,'step']]}
const original={duration:1120,loop:false,tracks:Object.fromEntries(names.map(n=>[n+'.alpha',[[0,0,'step']]])),events:[]};
const clips={prologue_touch_original:original,prologue_touch_candidate:spec};
if(!fs.existsSync(path.join(project,'project.json'))){
 const r=await command('new',{project,root:src,input:{template:'custom',fps:25,parts,rig:{size:[960,540],bones:body,layers:['base',...names]},clips}});assert(r.ok,JSON.stringify(r));const bound=await command('bind',{project,base:1});assert(bound.ok,JSON.stringify(bound));
}
const p=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async q=>[q.id,await loadImage(path.join(project,q.texture))])));const reviewResult=review(p,images,createCanvas);assert.deepEqual(reviewResult.issues,[]);
const cv=createCanvas(960,540),c=cv.getContext('2d'),overlay=createCanvas(960,540),oc=overlay.getContext('2d'),baseCv=createCanvas(960,540),bc=baseCv.getContext('2d');bc.drawImage(images.base,-2,-2);
const sha=x=>createHash('sha256').update(x).digest('hex'),baseBytes=bc.getImageData(0,0,960,540).data;
const results={};
for(const clip of Object.keys(clips)){
 const hashes=new Set(),states=[],folder=path.join(root,'frames',clip);fs.mkdirSync(folder,{recursive:true});
 for(let t=0;t<1120;t+=40){const pose=sample(p,clip,t);assert.deepEqual(pose.errors,[]);const layers=pose.layers.filter(x=>x.id!=='base'),visible=layers.filter(x=>x.color[3]>.01).map(x=>x.id);
  assert(visible.length<=1,[t,visible]);draw(c,p,images,pose);draw(oc,p,images,{...pose,layers});const bytes=overlay.toBuffer('image/png');
  fs.writeFileSync(path.join(folder,String(t).padStart(4,'0')+'.png'),bytes);hashes.add(sha(bytes));states.push({t,visible});
  const full=c.getImageData(0,0,960,540).data;
  // Entire left and upper area unchanged; effect is a personal foreground cue only.
  for(let y=0;y<540;y+=2)for(let x=0;x<640;x+=2){const i=(y*960+x)*4;assert(full[i]===baseBytes[i]&&full[i+1]===baseBytes[i+1]&&full[i+2]===baseBytes[i+2],[clip,t,x,y]);}
  if([0,240,440,680,840,1080].includes(t))fs.writeFileSync(path.join(root,clip+'-'+t+'.png'),cv.toBuffer('image/png'));
 }
 assert(clip.endsWith('original')?hashes.size===1:hashes.size>16);assert.deepEqual(states.at(-1).visible,[]);results[clip]={frames:states.length,uniqueOverlay:hashes.size,states};
}
const studio=[{factory:'scene',target:'modern_room_touch',name:'D.A5 现代主角 · 原序章触碰屏幕',kind:'project',version:'modern-touch-v1',views:{down:'room'},feet:{down:[480,540]}}];
fs.writeFileSync(path.join(root,'studio.json'),JSON.stringify(studio,null,2)+'\n');fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({source:meta,review:reviewResult.metrics,results},null,2)+'\n');console.log('MODERN_TOUCH_SDK_PASS',Object.values(results).map(x=>[x.frames,x.uniqueOverlay]));
