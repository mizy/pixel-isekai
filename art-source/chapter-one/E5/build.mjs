import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json'))),env=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json')),project=path.join(root,'forest'),partsRoot=path.join(root,'source/parts'),size=[420,200],duration=4800,anchorY=177,center=[76,205,332],ticks=Array.from({length:121},(_,i)=>i*40),parts=[],bones={root:[null,210,anchorY]},tracks={still:{},breeze:{},drift:{}},tRows=[];
const wave=t=>Math.sin(t*Math.PI*2/duration)*.72+Math.sin(t*Math.PI*4/duration)*.28;
function values(id,field,fn,group){tracks[group][id+'.'+field]=ticks.map(t=>[t,fn(t)])}
function add(row,pos,license){bones[row.id]=['root',...pos];parts.push({id:row.id,path:row.id+'.png',pivot:row.pivot,license});}
const baseline=createCanvas(...size),bc=baseline.getContext('2d');bc.imageSmoothingEnabled=false;
for(const [i,row] of meta.tree.entries()){
 const img=await loadImage(row.source),ctx=createCanvas(...row.size).getContext('2d');ctx.drawImage(img,0,0);const a=ctx.getImageData(0,0,...row.size).data;let pad=0;scan:for(let y=row.size[1]-1;y>=0;y--)for(let x=0;x<row.size[0];x++)if(a[(y*row.size[0]+x)*4+3]>90){pad=row.size[1]-1-y;break scan}
 const e=env.props.tree[i];assert.equal(row.size[0]/2,-e.ox*3);const top=anchorY+e.oy*3+pad,x=center[i];
 bc.drawImage(img,x+e.ox*3,top);tRows.push({i,center:x,top,pad,baseY:top+row.cut,width:row.size[0],height:row.size[1]});
 for(const band of row.bands){add(band,[x,top+band.y],'Original Pixel Isekai tree texture, exact lossless source strip');const amp=[5.0,3.8,4.4][i],phase=[0,440,980][i],movement=t=>band.weight*amp*(wave(t+phase)-wave(phase));
  for(const [g,fn] of Object.entries({still:()=>0,breeze:movement,drift:movement}))values(band.id,'x',fn,g);
 }
}
const leafPlan=[{id:'leaf00',x:115,y:93,dx:35,dy:68,start:120,end:2600},{id:'leaf04',x:244,y:71,dx:24,dy:88,start:1220,end:3700},{id:'leaf08',x:350,y:103,dx:43,dy:63,start:650,end:3250},{id:'leaf11',x:102,y:107,dx:54,dy:63,start:2240,end:4740}];
const clamp=t=>Math.max(0,Math.min(1,t));
for(const [i,p] of leafPlan.entries()){
 const row=meta.leaves.find(x=>x.id===p.id);add(row,[p.x,p.y],'New original isolated leaf material texture');
 for(const g of ['still','breeze','drift']){
  const u=t=>clamp((t-p.start)/(p.end-p.start)),active=t=>g==='drift'&&t>=p.start&&t<=p.end,
    opacity=t=>active(t)?Math.min(1,u(t)/.16,(1-u(t))/.16)*.9:0;
  values(p.id,'x',t=>active(t)?p.dx*u(t)+4*Math.sin(u(t)*Math.PI*3):0,g);
  values(p.id,'y',t=>active(t)?p.dy*u(t)+3*Math.sin(u(t)*Math.PI*2):0,g);
  values(p.id,'r',t=>active(t)?(i%2?-1:1)*(40*Math.sin(u(t)*Math.PI*2)+u(t)*148):0,g);
  values(p.id,'scaleX',t=>active(t)?.72+.28*Math.abs(Math.cos(u(t)*Math.PI*3)):1,g);
  values(p.id,'alpha',opacity,g);
 }
}
const source={template:'custom',fps:25,parts,rig:{size,bones,layers:parts.map(p=>p.id)},clips:{forest_still:{duration,loop:true,tracks:tracks.still,events:[]},canopy_breeze:{duration,loop:true,tracks:tracks.breeze,events:[]},forest_leaf_drift:{duration,loop:true,tracks:tracks.drift,events:[]}}};
if(!process.argv.includes('--render-only')){const made=await command('new',{project,root:partsRoot,input:source});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound))}
const p=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async x=>[x.id,await loadImage(path.join(project,x.texture))]))),sdk=review(p,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
const cv=createCanvas(...size),ctx=cv.getContext('2d'),frames={},proof={},baseImage=bc.getImageData(0,0,...size).data;let baseDiff=0,rootDrift=0,loopGap=0,maxCrown=0,maxLeaves=0,noLeafLeak=0,lowerDiff=0;
const sha=x=>createHash('sha256').update(x).digest('hex'),diff=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if([0,1,2,3].some(k=>a[i+k]!==b[i+k]))n++;return n;};
for(const [id,c] of Object.entries(p.clips)){
 const list=[],uniq=new Set(),first=sample(p,id,0),last=sample(p,id,c.duration-1);
 for(const row of meta.tree)for(const b of row.bands)loopGap=Math.max(loopGap,Math.abs(first.bones[b.id][0]-last.bones[b.id][0]));
 for(let t=0;t<c.duration;t+=40){const q=sample(p,id,t),leaves=leafPlan.filter(l=>(q.layers.find(x=>x.id===l.id)?.color[3]??0)>.02);maxLeaves=Math.max(maxLeaves,leaves.length);if(id!=='forest_leaf_drift')noLeafLeak+=leaves.length;
  for(const row of meta.tree)for(const b of row.bands){const a=bones[b.id],v=q.bones[b.id],d=Math.hypot(v[0]-a[1],v[1]-a[2]);if(b.weight===0)rootDrift=Math.max(rootDrift,d);else maxCrown=Math.max(maxCrown,d)}
  ctx.clearRect(0,0,...size);ctx.imageSmoothingEnabled=false;draw(ctx,p,images,q);const d=ctx.getImageData(0,0,...size).data;
  if(id==='forest_still'||t===0)baseDiff=Math.max(baseDiff,diff(d,baseImage));if(id==='canopy_breeze'){for(let y=0;y<size[1];y++)for(const row of tRows)if(y>=row.baseY){for(let x=row.center-row.width/2;x<row.center+row.width/2;x++){const k=(y*size[0]+x)*4;if([0,1,2,3].some(j=>d[k+j]!==baseImage[k+j]))lowerDiff++;}}}
  const png=cv.toBuffer('image/png');list.push(png.toString('base64'));uniq.add(sha(png));
 }
 frames[id]={frames:list,duration:c.duration,fps:25};proof[id]={frames:list.length,unique:uniq.size};
}
assert.equal(baseDiff,0);assert.equal(lowerDiff,0);assert.equal(rootDrift,0);assert.equal(noLeafLeak,0);assert(loopGap<.04);assert(maxCrown>=2&&maxCrown<10);assert(maxLeaves>=2&&maxLeaves<=4);assert(proof.forest_still.unique===1&&proof.canopy_breeze.unique>50&&proof.forest_leaf_drift.unique>80);
fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(frames));fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',sdk:sdk.metrics,proof,baseDiff,lowerDiff,rootDrift,loopGap,maxCrown,maxLeaves,noLeafLeak,originalAnchors:tRows,leafPlan,scope:'Original texture only for tree crown, new original leaf textures; no scene map, lighting, collision or state change.'},null,2)+'\n');console.log('E5 native material',proof,{baseDiff,lowerDiff,rootDrift,loopGap,maxCrown,maxLeaves,noLeafLeak})
