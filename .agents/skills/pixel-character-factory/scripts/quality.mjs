import {frontStride} from './shoulders.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import assert from 'node:assert/strict';
import {directions} from './templates.mjs';

export function classify(matrix,labels){
  return labels.map((label,i)=>{
    const row=matrix[i];
    const nearest=labels.map((_,j)=>j).filter(j=>i!==j&&j<15).sort((a,b)=>row[a]-row[b])[0];
    assert(row[nearest]>0&&labels[nearest]===label,'多视图特征不一致 '+i+' → '+nearest);
    return {label,nearest,distance:row[nearest]};
  });
}
function features(run,animal,portrait){
  const classes=['head','body',animal?'nearFront':'near'];
  const labels=directions.flatMap(()=>classes);
  const paths=directions.flatMap(dir=>classes.map(key=>join(run,dir,key+'.png')));
  if(portrait){labels.push('head');paths.push(join(run,'dialogue.webp'))}
  const output=execFileSync('swift',[fileURLToPath(new URL('features.swift',import.meta.url)),...paths],{encoding:'utf8',timeout:120000});
  const matrix=JSON.parse(output);
  writeFileSync(join(run,'features.json'),output);
  return classify(matrix,labels);
}

// Count detached opaque islands after compositing the packed layers in game order.
export function islands(data,w){
  const mask=new Uint8Array(data.length/4),queue=new Int32Array(mask.length);
  let total=0,largest=0;
  for(let i=0;i<mask.length;i++)if(data[i*4+3]>100){mask[i]=1;total++}
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    let start=0,end=1;queue[0]=i;mask[i]=0;
    while(start<end){
      const p=queue[start++];
      for(let row=p-w;row<=p+w;row+=w)for(let j=row-1;j<=row+1;j++){
        if(mask[j]){queue[end++]=j;mask[j]=0}
      }
    }
    largest=Math.max(largest,end);
  }
  assert(total>0,'空帧');
  return (total-largest)/total;
}
export async function inspect(run,pack){
  const image=await loadImage(join(run,pack.id+'.webp'));
  const canvas=createCanvas(224,224),ctx=canvas.getContext('2d');
  let frames=0,detached=0,slip=0,reversed=0;
  const faults=[];
  for(const [key,seq] of Object.entries(pack.clips)){
    const feet=new Map();
    for(const [tick,rows] of seq.entries()){
      ctx.resetTransform();ctx.clearRect(0,0,224,224);
      ctx.translate(40,36);ctx.scale(.125,.125);
      for(const [idx,x,y,r,sx,sy,px,py,alpha] of rows){
        const part=pack.parts[idx],uv=part.variants[0];
        assert([x,y,r,sx,sy,px,py,alpha].every(Number.isFinite));
        assert(x>-320&&x<1472&&y>-288&&y<1504,key+' 分件越界 '+part.id);
        ctx.save();ctx.translate(x,y);ctx.rotate(r*Math.PI/180);ctx.scale(sx*2,sy*2);
        ctx.globalAlpha=alpha;
        ctx.drawImage(image,...uv,-px,-py,uv[2],uv[3]);ctx.restore();
        if(key.endsWith('-walk')&&part.id.endsWith('Boot')){
          const track=feet.get(part.id)??[];
          track.push(x-(uv[3]-py)*sy*2*Math.sin(r*Math.PI/180));
          feet.set(part.id,track);
        }
      }
      const ratio=islands(ctx.getImageData(0,0,224,224).data,224);
      if(ratio>.01)faults.push([key,tick,ratio]);
      detached=Math.max(detached,ratio);frames++;
    }
    for(const [side,track] of feet){
      const half=track.length/2,offset=side==='nearBoot'?0:half;
      const stance=Array.from({length:half+1},(_,i)=>track[(offset+i)%track.length]);
      const speed=(stance[0]-stance[half])/half;
      for(let i=1;i<=half;i++){
        const step=stance[i]-stance[i-1];
        reversed=Math.max(reversed,step);slip=Math.max(slip,Math.abs(step+speed));
      }
    }
  }
  return {frames,detached,slip,reversed,faults};
}
export async function qualify(run,profile){
  const read=name=>JSON.parse(readFileSync(join(run,name+'.json')));
  const pack=read(profile.id),report=read('report');
  const metrics=await inspect(run,pack);
  if(profile.body!=='quadruped')metrics.shoulderDrift=frontStride(pack);
  metrics.features=features(run,profile.body==='quadruped',profile.body!=='quadruped');
  writeFileSync(join(run,'quality.json'),JSON.stringify(metrics,null,2));
  assert(metrics.detached<=.01,'分件断开 '+JSON.stringify(metrics.faults.slice(0,4)));
  assert(metrics.reversed<1&&metrics.slip< 1152/48,'支撑脚滑步 '+metrics.slip);
  for(const dir of directions){
    assert(report.checks[dir].soleError<1);
    for(const key of ['idle','walk','run','jump','greet','bow'])assert(pack.clips[dir+'-'+key]?.length);
  }
  return metrics;
}
