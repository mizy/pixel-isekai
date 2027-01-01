import fs from 'node:fs';import path from 'node:path';import {pathToFileURL,fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {loadImage,createCanvas} from '@napi-rs/canvas';import {createHash} from 'node:crypto';
const {command,review,sample,draw}=await import(pathToFileURL(process.env.MZ_SDK??path.resolve('../mz-animate/sdk/index.mjs')).href);
const r=path.dirname(fileURLToPath(import.meta.url)),report=JSON.parse(fs.readFileSync(r+'/flow-report.json')),frames=report.frames,step=report.step,duration=report.duration,sha=b=>createHash('sha256').update(b).digest('hex'),rows=[],results={};
const ensure=p=>fs.mkdirSync(p,{recursive:true});const pix=(c)=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
async function load(p){return await loadImage(p)}
async function pad(source,dest,N){
 const img=await load(source),c=createCanvas(N+2,N+2);c.getContext('2d').drawImage(img,1,1);ensure(path.dirname(dest));fs.writeFileSync(dest,c.toBuffer('image/png'));
}
async function project(den,m){
 const N=48*den,W=N+2,center=W/2,id='river-'+m,baseDir=den===4?r+'/projects':r+'/.native-projects',dir=baseDir+'/'+id,source=r+'/source/'+den+'x/'+id+'.png';
 const partpath='flow/padded/'+den+'x/'+m;ensure(r+'/'+partpath);ensure(baseDir);
 await pad(source,r+'/'+partpath+'/base.png',N);
 let parts=[{id:'base',path:partpath+'/base.png',pivot:[center,center],license:'Original terrain base, immutable and independently toggleable'}],layers=['base'],attach={base:'root'},seqIds=[],keys=[[0,null]];
 // Only nonzero overlay frames are parts. The blank initial key reveals exact base.
 for(let i=1;i<frames;i++){
  const frame=String(i).padStart(2,'0'),src=r+'/flow/'+den+'x/'+m+'/'+frame+'.png';await pad(src,r+'/'+partpath+'/f'+frame+'.png',N);
  const part='f'+frame;parts.push({id:part,path:partpath+'/'+part+'.png',pivot:[center,center],license:'Original material periodic transported water surface; stationary bank mask'});
  layers.push(part);attach[part]='root';seqIds.push(part);keys.push([i*step,part]);
 }
 const input={template:'custom',fps:25,parts,rig:{size:[W,W],layers,bones:{root:[null,center,center]},attach},clips:{static:{duration,loop:true,events:[],tracks:{},sequences:[{parts:seqIds,keys:[[0,null]]}]},dynamic:{duration,loop:true,events:[],tracks:{},sequences:[{parts:seqIds,keys}]}}};
 assert(!fs.existsSync(dir));const a=await command('new',{project:dir,root:r,input});assert(a.ok,JSON.stringify(a));const b=await command('bind',{project:dir,base:1});assert(b.ok,JSON.stringify(b));
 const p=JSON.parse(fs.readFileSync(dir+'/project.json')),check=review(p);assert.equal(check.issues.length,0,JSON.stringify(check.issues));
 const images=Object.fromEntries(await Promise.all(p.parts.map(async a=>[a.id,await load(dir+'/'+a.texture)])));
 const c=createCanvas(W,W),ctx=c.getContext('2d'),constbase=createCanvas(N,N),cq=constbase.getContext('2d');cq.drawImage(await load(source),0,0);const base=pix(constbase);
 const fc=createCanvas(N,N),q=fc.getContext('2d'),framesDir=r+'/.proof/'+den+'x/'+m;ensure(framesDir);
 function render(clip,t){
  const pose=sample(p,clip,t);assert.equal(pose.errors.length,0,JSON.stringify(pose.errors));ctx.clearRect(0,0,W,W);draw(ctx,p,images,pose);
  const all=pix(c);for(let x=0;x<W;x++)assert(all[x*4+3]===0&&all[((W-1)*W+x)*4+3]===0);
  q.clearRect(0,0,N,N);q.drawImage(c,1,1,N,N,0,0,N,N);return pix(fc);
 }
 const static0=render('static',0);assert.deepEqual(static0,base);assert.deepEqual(render('static',duration/2),base);assert.deepEqual(render('dynamic',0),base);assert.deepEqual(render('dynamic',duration%duration),base);
 const hashes=new Set();let maxFixed=0,total=0;const mask=await load(r+'/source/'+den+'x/mask-'+m+'.png'),mc=createCanvas(N,N);mc.getContext('2d').drawImage(mask,0,0);const mp=pix(mc);
 for(let i=0;i<frames;i++){
  const actual=render('dynamic',i*step),overlay=await load(r+'/flow/'+den+'x/'+m+'/'+String(i).padStart(2,'0')+'.png'),expected=createCanvas(N,N),ec=expected.getContext('2d');ec.drawImage(await load(source),0,0);ec.drawImage(overlay,0,0);const want=pix(expected);
  assert.deepEqual(actual,want,[den,m,i]);hashes.add(sha(actual));for(let j=0;j<actual.length;j++)if(mp[j-j%4]===0)maxFixed=Math.max(maxFixed,Math.abs(actual[j]-base[j]));
  fs.writeFileSync(framesDir+'/'+String(i).padStart(2,'0')+'.png',fc.toBuffer('image/png'));total++;
 }
 assert.equal(maxFixed,0);assert.equal(hashes.size,frames);
 if(den===4)rows.push({factory:'scene',target:'dot-terrain-river-'+m,kind:'project',name:'河面流动 · '+m+' · N/E/S/W',version:'river-surface-phase2',views:{down:'projects/'+id},feet:{down:[center,W-1]}});
 return {mask:m,size:N,duration,sequenceFrames:frames,actualUnique:hashes.size,actualSamples:total,stillExact:true,loopExact:true,expectedCompositionExact:true,fixedBankMaxDiff:maxFixed,reviewIssues:check.issues,projectSha:sha(fs.readFileSync(dir+'/project.json'))};
}
for(const den of [1,4]){
 results[den]=[];for(let m=0;m<16;m++){results[den].push(await project(den,m));console.log('native',den,m,frames,'frames')};
}
fs.writeFileSync(r+'/animation-report.json',JSON.stringify({scope:'actual MZ SDK native compositions at two densities; high-res candidate projects tracked; native low-density temporary projects validate exchange textures',duration,step,frames,results},null,2)+'\n');fs.writeFileSync(r+'/studio.json',JSON.stringify(rows,null,2)+'\n');
