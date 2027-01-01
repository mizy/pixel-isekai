import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';const {command,review,sample,draw}=await import(process.env.MZ_SDK||'../../../../mz-animate/sdk/index.mjs');
const r=path.dirname(fileURLToPath(import.meta.url)),items=JSON.parse(fs.readFileSync(r+'/asset-manifest.json')).items,rows=[],reports={},frames={};
const shapes={
 relay:[[0,0,-22,.24,0],[0,0,-3,.80,1],[0,0,4,.88,.9],[3,0,12,.72,.38],[8,0,12,.56,0]],
 rime:[[0,7,-9,.20,0],[0,2,-5,.49,.72],[0,-6,5,1,1],[0,-17,13,1.05,.62],[0,-24,20,1.12,0]],
 well:[[0,0,-45,1.12,0],[0,0,-15,1.05,.62],[0,0,55,.74,1],[0,0,120,.37,.66],[0,0,190,.12,0]],
 halo:[[0,0,-12,.32,0],[0,0,-5,.67,.68],[0,0,0,1,1],[0,0,5,1.13,.48],[0,0,8,1.17,0]],
 mirror:[[0,14,-14,.23,0],[0,4,-7,.55,.78],[0,-7,4,.95,1],[0,-27,12,.96,.55],[0,-35,19,.82,0]],
 sundial:[[0,0,-34,.30,0],[0,0,-24,.62,.8],[0,0,12,.94,1],[0,0,43,1.02,.48],[0,0,67,1.08,0]],
 swarm:[[0,5,-25,.36,0],[0,2,-15,.55,.6],[0,-5,12,.90,1],[0,-15,29,1.03,.62],[0,-24,41,1.12,0]],
 compass:[[0,0,-10,.12,0],[0,0,-5,.62,1],[0,0,2,.84,.84],[0,0,8,.95,.35],[0,0,12,1,0]]
};
function tracks(id,frames,duration){const times=[0,.18,.40,.72,1].map(t=>Math.round(t*duration));return Object.fromEntries(['x','y','r','scaleX','scaleY','alpha'].map((k,i)=>[id+'.'+k,frames.map((f,j)=>[times[j],i===0?192+f[0]:i===1?192+f[1]:i===2?f[2]:i===3||i===4?f[3]:f[4],'smooth'])]));}
function blank(id,duration){return tracks(id,Array.from({length:5},()=>[0,0,0,1,0]),duration)}
const sha=b=>createHash('sha256').update(b).digest('hex');
for(const item of items){
 const id=item.id,secondary=items.find(x=>x.id===item.secondary),duration=item.durationMs,dir=r+'/projects/'+id;
 fs.mkdirSync(path.dirname(dir),{recursive:true});assert(!fs.existsSync(dir));
 const parts=[{id:'core',path:item.texture,pivot:[128,128],license:'Original Pixel Isekai generated spell texture'},{id:'accent',path:secondary.texture,pivot:[128,128],license:'Original Pixel Isekai modular spell texture'}];
 const core=tracks('core',shapes[id],duration),alt=tracks('accent',[[0,0,-30,.18,0],[12,-6,-16,.27,0],[18,-10,16,.46,.62],[29,-18,36,.58,.40],[40,-23,48,.62,0]],duration);
 const input={template:'custom',fps:25,parts,rig:{size:[384,384],bones:{root:[null,0,0],core:['root',0,0],accent:['root',0,0]},layers:['core','accent']},clips:{atom:{duration,loop:false,events:[],tracks:{...core,...blank('accent',duration)}},combination:{duration,loop:false,events:[],tracks:{...core,...alt}}}};
 const created=await command('new',{project:dir,root:r,input});assert(created.ok,JSON.stringify(created));const bound=await command('bind',{project:dir,base:1});assert(bound.ok,JSON.stringify(bound));
 const p=JSON.parse(fs.readFileSync(dir+'/project.json')),reviewed=review(p);
 assert(reviewed.issues.every(x=>x.code==='blank'&&(x.tick===0||x.tick===duration)),JSON.stringify(reviewed.issues));
 const img=Object.fromEntries(await Promise.all(p.parts.map(async a=>[a.id,await loadImage(dir+'/'+a.texture)])));
 const groups={};frames[id]={};
 for(const clip of ['atom','combination']){
  const c=createCanvas(384,384),ctx=c.getContext('2d'),hashes=new Set,images=[],counts=[];
  let edge=0;const n=duration/40+1;
  for(let i=0;i<n;i++){
   const t=Math.round(i*duration/(n-1));const pose=sample(p,clip,Math.min(t,duration-1));assert.equal(pose.errors.length,0);
   ctx.clearRect(0,0,384,384);draw(ctx,p,img,pose);
   const px=ctx.getImageData(0,0,384,384).data;let count=0;for(let y=0;y<384;y++)for(let x=0;x<384;x++){const a=px[(y*384+x)*4+3];if(a>20){count++;if(x<=1||y<=1||x>=382||y>=382)edge++}}
   const buf=c.toBuffer('image/png');hashes.add(sha(buf));images.push(buf.toString('base64'));counts.push(count);
  }
  assert.equal(edge,0);assert(hashes.size>=n*.7);assert.equal(counts[0],0);assert.equal(counts.at(-1),0);assert(Math.max(...counts)>100);
  groups[clip]={count:n,unique:hashes.size,coverage:counts,edge};frames[id][clip]={count:n,images,duration};
 }
 assert.notDeepEqual(frames[id].atom.images,frames[id].combination.images);
 reports[id]={visual:item.visual,secondary:secondary.id,duration,anchor:[192,192],groups,review:reviewed.metrics,expectedBlankEndpoints:reviewed.issues,project:'projects/'+id+'/project.json'};
 rows.push({factory:'skill',target:id,kind:'project',name:item.name+' · 独立纹理视觉候选',version:'atomic-resonance-v1',views:{down:'projects/'+id},feet:{down:[192,192]}});
 console.log(id,groups.atom.count,groups.atom.unique,groups.combination.unique);
}
fs.writeFileSync(r+'/studio.json',JSON.stringify(rows,null,2)+'\n');fs.writeFileSync(r+'/animation-report.json',JSON.stringify(reports,null,2)+'\n');fs.writeFileSync(r+'/.frames.json',JSON.stringify(frames));
