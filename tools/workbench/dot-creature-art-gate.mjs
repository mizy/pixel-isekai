import { createCanvas,loadImage } from '@napi-rs/canvas';
import { readFileSync,writeFileSync } from 'node:fs';
import { load } from './frames.mjs';
import { createHash } from 'node:crypto';

const {paintCreature,sampleCreature}=await load('animation');
const configs={cave_bat:['bat','wing'],cave_scorpion:['scorpion','tail']};
const dirs=[['down','down'],['se','right','se'],['right','right'],['ne','right','ne'],['up','up'],['nw','left','ne'],['left','left'],['sw','left','se']];
const sha=b=>createHash('sha256').update(b).digest('hex');
const blank=(w,h)=>createCanvas(w,h);
function without(img,part){const can=blank(img.width,img.height),g=can.getContext('2d');g.drawImage(img,0,0);g.clearRect(part.x,part.y,part.width,part.height);return can;}
function bounds(img,part){
 const can=blank(part.width,part.height),g=can.getContext('2d');g.drawImage(img,part.x,part.y,part.width,part.height,0,0,part.width,part.height);
 const a=g.getImageData(0,0,part.width,part.height).data;let left=part.width,top=part.height,right=-1,bottom=-1,n=0;
 for(let i=0;i<a.length/4;i++)if(a[i*4+3]>=24){let x=i%part.width,y=Math.floor(i/part.width);left=Math.min(x,left);top=Math.min(y,top);right=Math.max(x,right);bottom=Math.max(y,bottom);n++}
 return {left,top,right,bottom,n};
}
function frame(img,rig,monster,pose){const c=blank(256,256),g=c.getContext('2d');paintCreature(g,{kind:monster,rig,image:img},pose,128,190,2);return g.getImageData(0,0,256,256).data;}
function compare(a,b){let aN=0,bN=0,inter=0,union=0,border=0,diff=0;for(let k=0;k<a.length/4;k++){const aa=a[k*4+3]>=128,bb=b[k*4+3]>=128;if(aa)aN++;if(bb){bN++;if(k%256===0||k%256===255||k<256||k>=65280)border++}if(aa&&bb)inter++;if(aa||bb)union++;if(aa!==bb)diff++}
 return {aN,bN,iou:union?inter/union:1,ratio:aN?bN/aN:0,border,diff};
}
for(const monster of process.argv.length>2?process.argv.slice(2):Object.keys(configs)){
 const [name,negativePart]=configs[monster],dir='art-source/chapter-one/dot-creature-'+name+'-art-v2/',raw=JSON.parse(readFileSync('public/assets/chapter-one/'+monster+'.json')),oldRig=raw.rig,rig=JSON.parse(readFileSync(dir+'candidate.json')),oldBuf=readFileSync('public/assets/monsters/rigs/'+raw.file),buf=readFileSync(dir+'atlas.png');
 if(JSON.stringify(oldRig)!==JSON.stringify(rig))throw Error(monster+' rig changed');
 if(sha(oldBuf)!==raw.hash)throw Error(monster+' old atlas changed');
 const old=await loadImage(oldBuf),candidate=await loadImage(buf),parts=[];
 for(const [id,p] of Object.entries(rig.parts)){let a=bounds(old,p),b=bounds(candidate,p);let maxShift=Math.max(...['left','top','right','bottom'].map(k=>Math.abs(a[k]-b[k])));const coverage=b.n/a.n,pass=b.n>0&&maxShift<=4&&coverage>=.65&&coverage<=1.40;const geometryScore=pass?Math.round((100-5*maxShift-20*Math.abs(1-coverage))*100)/100:0;parts.push({id,old:a,next:b,maxShift,coverage,geometryScore,pass});}
 const a=without(old,rig.parts.shadow),b=without(candidate,rig.parts.shadow),negative=without(b,rig.parts[negativePart]);
 let minIoU=1,minRatio=1,maxRatio=0,empty=0,border=0,nonfinite=0,frames=0,negativeLost=0,negativeChanged=0;const groups=[];
 for(const [label,direction,diagonal] of dirs)for(const clip of rig.clips){let clipMin=1,clipRatio=1;for(let f=0;f<clip.frames;f++){
  const pose={dir:direction,diagonal,clip:clip.id,frame:f};const nodes=sampleCreature(rig,pose);nonfinite+=nodes.some(n=>![n.x,n.y,n.rotation].every(Number.isFinite))?1:0;
  const oldFrame=frame(a,rig,monster,pose),next=frame(b,rig,monster,pose),r=compare(oldFrame,next);frames++;if(clip.id!=='death'&&r.aN&&!r.bN)empty++;if(r.border)border++;if(r.aN){minIoU=Math.min(minIoU,r.iou);minRatio=Math.min(minRatio,r.ratio);maxRatio=Math.max(maxRatio,r.ratio);clipMin=Math.min(clipMin,r.iou);clipRatio=Math.min(clipRatio,r.ratio)}
  if(clip.id==='idle'&&f===0){const nr=compare(next,frame(negative,rig,monster,pose));negativeChanged+=nr.diff;negativeLost+=nr.aN-nr.bN;}
 }groups.push({dir:label,clip:clip.id,frames:clip.frames,minIoU:clipMin,minRatio:clipRatio});}
 const negativeDetected=!bounds(negative,rig.parts[negativePart]).n&&negativeChanged>0&&negativeLost>0;
 const result={monster,rigExact:true,atlasHash:sha(buf),sourceHash:sha(readFileSync(dir+'source-atlas.png')),frames,bodyOnly:true,parts,minIoU,minRatio,maxRatio,empty,border,nonfinite,negative:{removed:negativePart,changedPixels:negativeChanged,lostPixels:negativeLost,detected:negativeDetected},groups};
 result.pass=parts.every(p=>p.pass)&&!empty&&!border&&!nonfinite&&minIoU>=.75&&minRatio>=.75&&maxRatio<=1.25&&negativeDetected;
 writeFileSync(dir+'geometry-gate.json',JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({...result,parts:parts.map(p=>[p.id,p.maxShift,p.coverage,p.pass]),groups:undefined}));if(!result.pass)process.exitCode=1;
}
