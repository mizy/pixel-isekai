import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),src=path.join(root,'source'),project=path.join(root,'fountain'),tmp=path.join(root,'.fountain-parts'),source='public/assets/web/dawn-decor.webp',sha=b=>createHash('sha256').update(b).digest('hex'),size=[160,160],base=[80,160],duration=3200;
fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists');
const image=await loadImage(source),c=createCanvas(160,160),ctx=c.getContext('2d');ctx.drawImage(image,320,320,160,160,0,0,160,160);
fs.writeFileSync(path.join(src,'fountain-original-cell10.png'),c.toBuffer('image/png'));
const bones={root:[null,...base]},parts=[],tracks={};
function part(id,canvas,x,y,pivot=[0,0]){fs.writeFileSync(path.join(tmp,id+'.png'),canvas.toBuffer('image/png'));bones[id]=['root',x,y];parts.push({id,path:id+'.png',pivot,license:'Original town fountain water texture pixels only'});}
part('baseFountain',c,0,0);
const specs=[
 ['upperLeft',[54,60,7,10],9,0],['upperRight',[98,60,7,10],9,8],
 ['lowerLeft',[45,87,9,10],12,3],['lowerCenter',[76,88,9,12],10,7],['lowerRight',[102,88,9,10],12,11],
 ['basin',[70,110,22,4],0,5]
];
const staticLayers=[];
for(const [id,[x,y,w,h],travel,phase] of specs){
 const small=createCanvas(w+2,h+2),s=small.getContext('2d');s.drawImage(c,x,y,w,h,1,1,w,h);const data=s.getImageData(0,0,w+2,h+2);let count=0;
 for(let j=0;j<h+2;j++)for(let i=0;i<w+2;i++){const k=(j*(w+2)+i)*4,R=data.data[k],G=data.data[k+1],B=data.data[k+2],a=data.data[k+3];if(a&&G>R*1.13&&B>R*1.14&&G>95){const edge=Math.min(1,j/3,(h+1-j)/3,i/2,(w+1-i)/2);data.data[k+3]=Math.round(a*edge*.85);if(data.data[k+3]>20)count++;}else data.data[k+3]=0;}
 if(!count)throw Error('water channel empty '+id);s.putImageData(data,0,0);part(id,small,x,y,[1,1]);staticLayers.push({id,sourceBox:[x,y,w,h],travel,texturePixels:count,phase});
 // Water texture follows the existing waterfall; invisible at its reset, no geometry is generated.
 const period=800,ticks=Array.from({length:161},(_,i)=>i*20),alpha=[],ys=[];
 for(const t of ticks){const u=((t+phase*20)%period)/period,a=Math.sin(Math.PI*u)**1.5;alpha.push([t,a*(travel?.8:.5)]);ys.push([t,travel*u]);}
 tracks[id+'.alpha']=alpha;tracks[id+'.y']=ys;
}
const input={template:'custom',fps:25,parts,rig:{size,bones,layers:parts.map(p=>p.id)},clips:{water_flow:{duration,loop:true,tracks,events:[]},water_still:{duration,loop:true,tracks:Object.fromEntries(staticLayers.map(p=>[p.id+'.alpha',[[0,0],[duration,0]]])),events:[]}}};
const made=await command('new',{project,root:tmp,input});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
const p=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async x=>[x.id,await loadImage(path.join(project,x.texture))]))),sdk=review(p,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
const drawCanvas=createCanvas(...size),frames={},proof={};for(const [name,clip] of Object.entries(p.clips)){const list=[],uniq=new Set();let drift=0,lateAlpha=0;
 for(let t=0;t<duration;t+=40){const q=sample(p,name,t);drift=Math.max(drift,Math.hypot(q.bones.baseFountain[0],q.bones.baseFountain[1]));if(name==='water_still')for(const s of staticLayers)lateAlpha=Math.max(lateAlpha,q.layers.find(x=>x.id===s.id)?.color[3]??0);
 draw(drawCanvas.getContext('2d'),p,images,q);const png=drawCanvas.toBuffer('image/png');list.push(png.toString('base64'));uniq.add(sha(png))}
 if(drift>1e-8||lateAlpha>1e-8)throw Error('water proof');frames[name]={frames:list,duration,fps:25,unique:uniq.size};proof[name]={frames:list.length,unique:uniq.size,baseDrift:drift,stillAlpha:lateAlpha};}
fs.writeFileSync(path.join(root,'fountain-report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',source,sourceSha256:sha(fs.readFileSync(source)),sourceCell:[320,320,160,160],staticLayers,sdk:sdk.metrics,clips:proof,scope:'actual existing fountain texture only; proposed cosmetic replacement for simple water lines, no gameplay heal or collision change'},null,2)+'\n');
fs.writeFileSync(path.join(root,'.fountain-frames.json'),JSON.stringify(frames));fs.rmSync(tmp,{recursive:true});console.log('source fountain textured water',sdk.metrics,proof)
