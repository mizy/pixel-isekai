import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
const round=n=>Math.round(n*1000)/1000;
const point=(x,y)=>[round(x),round(y)];
const tileSize=48;
function region(a,b,w,[left,top,right,bottom],heat,tiles){
  let union=0,both=0,error=0,extra=0,missing=0,color=0,changed=0;
  let ax=0,ay=0,bx=0,by=0,peak=0,worst=null;
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const i=4*(y*w+x),l=a[i+3],r=b[i+3];
    if(!l&&!r)continue;
    const dr=Math.abs(a[i]*l-b[i]*r)/255;
    const dg=Math.abs(a[i+1]*l-b[i+1]*r)/255;
    const db=Math.abs(a[i+2]*l-b[i+2]*r)/255;
    const delta=Math.max(dr,dg,db,Math.abs(l-r));
    if(delta>0)changed++;
    if(delta>peak){peak=delta;worst=[x,y]}
    if(Math.max(l,r)>=128){
      union++;error+=dr+dg+db;
      if(l>=128){ax+=x;ay+=y}
      if(r>=128){bx+=x;by+=y}
      if(l>=128&&r>=128)both++;
    }
    let rgb;
    if(l<128&&r>=128){extra++;rgb=[255,55,70]}
    else if(l>=128&&r<128){missing++;rgb=[37,151,255]}
    else if(delta>=16){color++;rgb=[255,205,30]}
    if(!heat)continue;
    if(rgb){
      heat.set([...rgb,255],i);
      const key=Math.floor(y/tileSize)*w+Math.floor(x/tileSize);
      let t=tiles.get(key);
      if(!t){
        t={x:x-x%tileSize,y:y-y%tileSize,count:0,score:0};
        tiles.set(key,t);
      }
      t.count++;t.score+=delta;
    }else if(l>=128)heat.set([63,78,96,255],i);
  }
  const n=both+missing,m=both+extra;
  return {box:[left,top,right,bottom],iou:union?both/union:null,mae:union?error/(3*union):null,
    union,changed,extra,missing,color,peak:round(peak),worst,
    centroidDelta:n&&m?point(bx/m-ax/n,by/m-ay/n):null};
}

export function diagnose(ref,frame,bones={}){
  const {width:w,height:h}=ref;
  assert(w===frame.width&&h===frame.height,'两图宽高必须相同，禁止自动缩放');
  const a=pixels(ref),b=pixels(frame),tiles=new Map();
  const heat=createCanvas(w,h),ctx=heat.getContext('2d'),im=ctx.createImageData(w,h);
  const total=region(a,b,w,[0,0,w,h],im.data,tiles);
  assert(total.union>0,'空站姿');
  ctx.putImageData(im,0,0);
  const joints={};
  for(const [id,[,cx,cy]] of Object.entries(bones)){
    const x=Math.round(cx),y=Math.round(cy);
    const box=[Math.max(0,x-48),Math.max(0,y-48),Math.min(w,x+48),Math.min(h,y+48)];
    const local=region(a,b,w,box);
    const shift=local.changed?estimateShift(a,b,w,h,box):null;
    joints[id]={pivot:point(cx,cy),...local,shift};
  }
  const hotspots=[...tiles.values()].sort((a,b)=>b.score-a.score).slice(0,8)
    .map(({x,y,count,score})=>({box:[x,y,Math.min(x+tileSize,w),Math.min(y+tileSize,h)],count,score:round(score)}));
  const pass=total.iou>.97&&total.mae<10;
  return {heat,report:{width:w,height:h,pass,exact:total.changed===0,...total,hotspots,joints}};
}

export function inspectPair(out,name,ref,frame,bones){
  const {heat,report}=diagnose(ref,frame,bones);
  const root=join(out,'pixel-diff');
  mkdirSync(root,{recursive:true});
  const width=Math.max(128,Math.min(360,ref.width)),height=Math.max(1,Math.min(640,Math.round(ref.height*width/ref.width)));
  const board=createCanvas(width*4,height+32),c=board.getContext('2d');
  c.fillStyle='#172334';c.fillRect(0,0,board.width,board.height);
  c.fillStyle='#dfefff';c.font='bold 14px sans-serif';
  const scale=Math.min(width/ref.width,height/ref.height);
  const dw=ref.width*scale,dh=ref.height*scale;
  for(const [i,label] of ['REFERENCE','ASSEMBLY','OVERLAY 50%','PIXEL DIFF'].entries()){
    const x=i*width;
    c.fillText(label,x+8,21);
    c.drawImage([ref,frame,ref,heat][i],x,32,dw,dh);
    if(i===2){c.globalAlpha=.5;c.drawImage(frame,x,32,dw,dh);c.globalAlpha=1}
  }
  const prefix=join(root,name);
  writeFileSync(prefix+'.png',board.toBuffer('image/png'));
  writeFileSync(prefix+'.heat.png',heat.toBuffer('image/png'));
  writeFileSync(prefix+'.json',JSON.stringify(report,null,2)+'\n');
  return report;
}

// Compare the same interior samples for every offset. A flat or ambiguous
// patch is not evidence for moving a bone.
function estimateShift(a,b,w,h,[l,t,r,d]){
  const radius=6;
  const indices=[];
  for(let y=Math.max(t,radius);y<Math.min(d,h-radius);y++){
    for(let x=Math.max(l,radius);x<Math.min(r,w-radius);x++)indices.push((y*w+x)*4);
  }
  if(indices.length<16)return null;
  let base,best=Infinity,second=Infinity,offset;
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
    const shift=(dy*w+dx)*4;
    let score=0;
    for(const i of indices){
      const j=i+shift;
      score+=Math.abs(a[i+3]-b[j+3]);
      for(let k=0;k<3;k++)score+=Math.abs(a[i+k]*a[i+3]-b[j+k]*b[j+3])/255;
    }
    if(!dx&&!dy)base=score;
    if(score<best){second=best;best=score;offset=[dx,dy]}
    else second=Math.min(second,score);
  }
  if(!base||second===best||best>.8*base)return null;
  return {offset,gain:round(1-best/base),atLimit:offset.some(n=>Math.abs(n)===radius)};
}
