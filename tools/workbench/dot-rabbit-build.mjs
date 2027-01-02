import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateCreature} from '../../scripts/art-factory/creatures.mjs';
const path='art-source/chapter-one/dot-creature-moonbud-rabbit-v1/';
const sha=b=>createHash('sha256').update(b).digest('hex');
const source=readFileSync(path+'source-atlas.png'),image=await loadImage(source),raw=createCanvas(image.width,image.height),g=raw.getContext('2d');
g.drawImage(image,0,0);
const views=['down','se','right','ne','up'],types=['body','head','ears','front','hind','tail'];
const xs=[0,250,500,750,1000,1254],ys=[0,220,439,660,835,1055,1254];
const widths=[[12.8,16.6,18,16,12.6],[11,11.5,11.5,10.6,10.8],[10.2,10.2,13,11.6,10.2],[4.7,4.9,5.2,4.9,4.7],[6.7,7.5,8,7.5,6.7],[5,5,5,5,5]];
// Per-authored-direction attachment positions in the actual part silhouette.
const pivots=[[.5,.5,.5,.5,.5],[.5,.5,.5,.5,.5],[.5,.71,.85,.82,.5],[.5,.38,.36,.39,.5],[.5,.40,.40,.40,.5],[.5,.55,.65,.55,.5]];
const py=[.5,.5,.94,.15,.17,.5];
const tex=createCanvas(640,896),tg=tex.getContext('2d'),parts={},manifest=[],footTips={};
function bbox(a,w,h,threshold=36){let x0=w,y0=h,x1=-1,y1=-1,n=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(a[(y*w+x)*4+3]>=threshold){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);n++;}if(!n)throw Error('empty alpha');return [x0,y0,x1-x0+1,y1-y0+1,n];}
for(let r=0;r<types.length;r++)for(let i=0;i<views.length;i++){
 const cell=[xs[i],ys[r],xs[i+1]-xs[i],ys[r+1]-ys[r]],im=g.getImageData(...cell),a=im.data;
 // Source matte has 1–6 alpha RGB artifacts; keep real edge coverage.
 for(let j=3;j<a.length;j+=4){if(a[j]<36)a[j]=0;else if(a[j]>=246)a[j]=255;}
 const [x,y,w,h,n]=bbox(a,cell[2],cell[3]),c=createCanvas(cell[2],cell[3]);c.getContext('2d').putImageData(im,0,0);
 const tw=Math.round(widths[r][i]*4),th=Math.round(tw*h/w),id=types[r]+'_'+views[i],tx=i*128+3,ty=r*128+3;
 if(th>122||tw>122)throw Error(id+' too large');
 tg.drawImage(c,x,y,w,h,tx,ty,tw,th);
 const p={x:tx-2,y:ty-2,width:tw+4,height:th+4,pivotX:2+Math.round(tw*pivots[r][i]),pivotY:2+Math.round(th*py[r])};parts[id]=p;
 const rel=[cell[0]+x,cell[1]+y,w,h];
 manifest.push({id,view:views[i],slot:types[r],sourceRect:rel,targetRect:[tx,ty,tw,th],pivot:[p.pivotX,p.pivotY],sourceVisiblePixels:n,sourceHash:sha(source)});
 if(r===3||r===4){const a=tg.getImageData(tx,ty,tw,th).data;let ys=[];for(let yy=th-5;yy<th;yy++)for(let xx=0;xx<tw;xx++)if(a[(yy*tw+xx)*4+3]>=128)ys.push([xx,yy]);const ysMax=Math.max(...ys.map(q=>q[1]));let bot=ys.filter(q=>q[1]>=ysMax-1);footTips[id]=[(bot.reduce((s,q)=>s+q[0],0)/bot.length+2-p.pivotX)/4,(ysMax+2-p.pivotY)/4];}
}
// Shared stock ground-contact shadow, not part of the 30 newly painted cutouts.
const stock=JSON.parse(readFileSync('public/assets/chapter-one/forest_wolf.json')),stockBuf=readFileSync('public/assets/monsters/rigs/'+stock.file),stockImg=await loadImage(stockBuf),stockPart=stock.rig.parts.shadow;
if(sha(stockBuf)!==stock.hash)throw Error('stock shadow hash mismatch');
tg.drawImage(stockImg,stockPart.x,stockPart.y,stockPart.width,stockPart.height,3,771,64,16);
parts.shadow={x:1,y:769,width:68,height:20,pivotX:34,pivotY:10};
function rigView(dir,i){
 const n=[],add=(id,parent,x,y,z,part,flip=false)=>n.push({id,parent,x,y,z,angle:0,...(part?{part:part+'_'+dir}:{}),...(flip?{flip:true}:{})});
 const side=[0,.72,1,.72,0][i],forwards=[1,.7,0,-.7,-1][i];
 add('root',null,0,0,-20);n[0].part='shadow';add('body','root',0,-8,0,'body');
 const fX=side*4.8,hX=-side*5.1,fY=forwards*2.5-0.4,hY=-forwards*2.5-0.6;
 const frontP=footTips['front_'+dir][1],hindP=footTips['hind_'+dir][1];
 // Foot attachment y solved from the actual sprite terminal and rest ground plane.
 for(const s of [-1,1]){
  const near=s===1,offX=s*(1-side)*3.2,offY=s*side*1.15;
  const fy=forwards*1.8+offY,hy=-forwards*1.8+offY;
  add(near?'frontNear':'frontFar','body',fX+offX,8+fy-frontP,near?2:-3,'front',!side&&!near);
  add(near?'hindNear':'hindFar','body',hX+s*(1-side)*4.1,8+hy-hindP,near?1:-4,'hind',!side&&!near);
 }
 add('tail','body',-side*8.0,-forwards*5.7-0.6,forwards<0?3:-2,'tail');
 // The neck overlaps the body from all true authored angles. Ear root nestles
 // beneath the cheek layer, rather than treating ears as a whole body sprite.
 const hx=side*6.7,hy=-3.2+forwards*2.0;
 add('head','body',hx,hy,forwards<0?-1:4,'head');
 add('ears','head',[-.0,1.6,2,1.7,0][i],[-2.8,-2.7,-2.6,-2.7,-2.8][i],forwards<0?-2:3,'ears');
 return n;
}
const nodes=Object.fromEntries(views.map((v,i)=>[v,rigView(v,i)]));
const clip=(id,frames,fps,loop,poses)=>{
 const keys=[];
 for(const [frame,bodyY,ear,head,fore,far,hind,back]of poses){
  const put=(bone,x,y,angle,view)=>keys.push({bone,frame,x,y,angle,...(view?{view}:{})});
  put('body',0,bodyY,0);put('ears',0,0,ear);put('head',0,head,0);put('tail',0,0,-ear*.38);
  for(const [bone,dy,a]of [['frontNear',fore,0],['frontFar',far,0],['hindNear',hind,0],['hindFar',back,0]])put(bone,0,dy,a);
  for(const [j,v]of views.entries()){
   const s=[0,.7,1,.7,0][j];
   // side-local swing travels through shoulder/hock, not a global rotated torso
   for(const [bone,dy,sign]of [['frontNear',fore,-1],['frontFar',far,-1],['hindNear',hind,1],['hindFar',back,1]]){
    const aerial=(id==='walk'&&frame>=6&&frame<=15)||(id==='attack'&&frame>=4&&frame<=12);
    const fore=bone.startsWith('front'),takeoff=frame<=(id==='walk'?9:5),gather=frame>=(id==='walk'?15:12);
    const swing=aerial?(fore?(takeoff?-.65:gather?.95:1.0):(takeoff?-1.7:gather?.9:-.65)):0;
    const angle=aerial?(fore?(takeoff?15:-14):(takeoff?20:-9)):0;
    put(bone,s*swing,0,s*(dy*3*sign+angle),v);
   }
  }
 }
 return{id,frames,fps,loop,keys};
};
const clips=[
 clip('idle',32,24,true,[[0,0,0,0,0,0,0,0],[8,-.25,5,-.2,.25,.25,.25,.25],[16,0,0,0,0,0,0,0],[24,.2,-3,.1,-.2,-.2,-.2,-.2],[31,0,0,0,0,0,0,0]]),
 // Crouch → forepaw lifts while hind paws support → bilateral aerial phase → forepaw-first contact → hind feet gather.
 clip('walk',24,30,true,[[0,0,0,0,0,0,0,0],[3,1.15,8,.5,-1.15,-1.15,-1.15,-1.15],[6,-.25,-12,-.4,-2.2,-1.8,.25,.25],[9,-4.5,-22,-.25,-.8,-.8,1,1],[12,-5.6,-25,-.2,.3,.3,-.3,-.3],[15,-3,-12,0,1.1,1.1,-1.4,-1.4],[18,-.8,12,.1,.8,.8,-1.2,-1.2],[21,0,6,.1,0,0,0,0],[23,0,0,0,0,0,0,0]]),
 clip('windup',17,30,false,[[0,0,0,0,0,0,0,0],[5,.7,9,.2,-.7,-.7,-.7,-.7],[10,1.6,18,.4,-1.6,-1.6,-1.6,-1.6],[16,2,24,.65,-2,-2,-2,-2]]),
 clip('attack',19,42,false,[[0,2,24,.65,-2,-2,-2,-2],[4,-1,-18,-.6,-2,-2,1,1],[8,-6.5,-27,-.5,1.2,1.2,-.6,-.6],[12,-3,-8,-.1,1.4,1.4,-1.1,-1.1],[15,-.5,12,.1,.5,.5,-.3,-.3],[18,0,0,0,0,0,0,0]]),
 clip('hurt',13,40,false,[[0,0,0,0,0,0,0,0],[3,.8,-24,.8,-.8,-.8,-.8,-.8],[6,-1.2,14,-.5,.4,.4,.4,.4],[12,0,0,0,0,0,0,0]])
];
const rig={version:1,density:4,parts,views:nodes,clips};validateCreature(rig);
writeFileSync(path+'candidate.json',JSON.stringify(rig,null,2)+'\n');
writeFileSync(path+'atlas.png',tex.toBuffer('image/png'));
writeFileSync(path+'source-manifest.json',JSON.stringify({sourceHash:sha(source),density:4,viewOrder:views,partCount:manifest.length,parts:manifest,footTips,shadowSource:{file:stock.file,hash:stock.hash,rect:stockPart}},null,2)+'\n');
writeFileSync(path+'studio.json',JSON.stringify([{factory:'actor',target:'moonbud_rabbit',name:'DOT 月芽兔 · 五向独立原子 / 八向跳跃骨架',kind:'creature',version:'dot-moonbud-rabbit-v1',file:'candidate.json',image:'atlas.png'}],null,2)+'\n');
console.log('Built',manifest.length,'independent cutouts; native creature schema passes',footTips);
