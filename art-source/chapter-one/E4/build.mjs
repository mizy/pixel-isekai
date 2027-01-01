import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),project=path.join(root,'wheat'),tmp=path.join(root,'source/parts'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json'))),size=[576,256],duration=4000,bones={root:[null,288,256]},parts=[],tracks={},still={};assert.ok(!fs.existsSync(project)||process.argv.includes('--render-only'),'independent project exists');
const sha=x=>createHash('sha256').update(x).digest('hex'),soil=await loadImage(path.join(tmp,'soil.png'));
function add(id,x,y,pivot){bones[id]=['root',x,y];parts.push({id,path:id+'.png',pivot,license:'Original farm canopy actual source pixels'});}
for(let i=0;i<4;i++){
 const cv=createCanvas(578,50);cv.getContext('2d').drawImage(soil,0,i*48,576,48,1,1,576,48);const id='soil_'+i;fs.writeFileSync(path.join(tmp,id+'.png'),cv.toBuffer('image/png'));add(id,0,i*64+8,[1,1]);
}
for(const v of meta.parts){const [x,y]=v.root,id=v.id;add(id,x,y+v.row*16+8,v.pivot);const phase=x/170+v.row*.6,amp=5.5+Math.min(3,(v.pixels-300)/250),ticks=Array.from({length:81},(_,i)=>i*50);
 // Traveling wind: all roots fixed, slight planted-leaf tilt, staggered phase
 // and no soil translation. Original whole-rosette silhouette remains.
 tracks[id+'.r']=ticks.map(t=>[t,Math.sin(t/duration*2*Math.PI-phase)*amp]);
 still[id+'.r']=[[0,0],[duration,0]];
}
const input={template:'custom',fps:25,parts,rig:{size,bones,layers:parts.map(p=>p.id)},clips:{wheat_breeze:{duration,loop:true,tracks,events:[]},wheat_still:{duration,loop:true,tracks:still,events:[]}}};
if(!process.argv.includes('--render-only')){const made=await command('new',{project,root:tmp,input});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));}
const p=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),imgs=Object.fromEntries(await Promise.all(p.parts.map(async x=>[x.id,await loadImage(path.join(project,x.texture))]))),sdk=review(p,imgs,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
const native=createCanvas(...size),ctx=native.getContext('2d'),orig=await loadImage(path.join(root,'source/original-wheat.webp')),oc=createCanvas(576,192);oc.getContext('2d').drawImage(orig,0,0);
const origBytes=oc.getContext('2d').getImageData(0,0,576,192).data;
const frames={},proof={},roots=meta.parts.map(x=>[x.id,bones[x.id].slice(1)]);let maxRoot=0,maxSoil=0,maxLoop=0,maxAngle=0,staticDifference=0,maxBandOverflow=0;
for(const [name,clip] of Object.entries(p.clips)){const list=[],uniq=new Set(),end=sample(p,name,duration-1),start=sample(p,name,0);
 for(const [id] of roots)maxLoop=Math.max(maxLoop,Math.abs(end.bones[id][2]-start.bones[id][2]));
 for(let t=0;t<duration;t+=40){
  const q=sample(p,name,t);for(const [id,[x,y]] of roots){maxRoot=Math.max(maxRoot,Math.hypot(q.bones[id][0]-x,q.bones[id][1]-y));maxAngle=Math.max(maxAngle,Math.abs(q.bones[id][2]));}
  for(let i=0;i<4;i++){const v=q.bones['soil_'+i];maxSoil=Math.max(maxSoil,Math.hypot(v[0],v[1]-(i*64+8)),Math.abs(v[2]));}
  ctx.clearRect(0,0,...size);ctx.imageSmoothingEnabled=false;draw(ctx,p,imgs,q);
  if(name==='wheat_still'&&t===0)for(let i=0;i<4;i++){const pix=ctx.getImageData(0,i*64+8,576,48).data;for(let k=0;k<pix.length;k++)if(pix[k]!==origBytes[i*576*48*4+k])staticDifference++;}
  const pixels=ctx.getImageData(0,0,...size).data;for(let y=0;y<size[1];y++)if(y%64<4||y%64>59)for(let x=0;x<size[0];x++)if(pixels[(y*size[0]+x)*4+3])maxBandOverflow++;
  const png=native.toBuffer('image/png');list.push(png.toString('base64'));uniq.add(sha(png));
 }
 frames[name]={frames:list,duration,fps:25,unique:uniq.size};proof[name]={frames:list.length,unique:uniq.size};
}
assert.ok(maxRoot<1e-8&&maxSoil<1e-8&&maxLoop<.03&&staticDifference===0&&maxBandOverflow===0,[maxRoot,maxSoil,maxLoop,staticDifference,maxBandOverflow]);
assert.ok(proof.wheat_breeze.unique>80&&proof.wheat_still.unique===1);
fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(frames));fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',sdk:sdk.metrics,clips:proof,plants:44,rootDrift:maxRoot,soilDrift:maxSoil,staticDifference,loopGap:maxLoop,maxAngle,bandOverflow:maxBandOverflow,sourceRows:'separate preview bands, in-game use existing 16 span cells only; never add or move crop areas'},null,2)+'\n');console.log('WHEAT',sdk.metrics,proof,{maxRoot,maxSoil,maxLoop,maxAngle,staticDifference,maxBandOverflow});
