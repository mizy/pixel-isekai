// Original visual-only candidate art. Neither gameplay timing nor hit geometry
// is encoded here. Rows down/up/left/right; atlas phases follow existing art.
import { makeBuf, blit, mirrorFrame, C, px, rect, line, ellipse, writePng } from './pixel-buffer.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const CANDIDATE_ATLAS=Object.freeze({width:72,height:96,columns:16,rows:4,footY:84});
export const CANDIDATE_BOSSES=Object.freeze(['moon_water_demon','broken_thread_knight','faceless_puppet']);
const motion=Object.freeze([
 {s:-3,b:0},{s:0,b:-2},{s:3,b:0},{s:0,b:1},
 {s:0,b:0},{s:1,b:-1},
 {s:-3,b:4,a:1},{s:-2,b:-2,a:2},{s:1,b:-4,a:3},{s:3,b:3,a:4},
 {s:0,b:1,q:1},{s:-1,b:2,q:2},{s:-2,b:3,q:3},{s:-3,b:4,q:4},
 {s:-3,b:3,h:true},{s:2,b:1,h:true}
].map(Object.freeze));
const palettes=Object.freeze({
 moon_water_demon:{ink:'1a3047',deep:'2f5873',base:'397b8e',wave:'54aead',light:'9cdbcb',foam:'e3f4d2',gold:'d5b674',eye:'ffe5a6',hurt:'ae788b'},
 broken_thread_knight:{ink:'292d42',deep:'414859',base:'687580',light:'b4c5c4',rim:'e6d6a7',cape:'70536c',seam:'dba68e',steel:'b7d7d5',eye:'ffd69b',hurt:'ae727f'},
 faceless_puppet:{ink:'342b40',deep:'51425c',base:'99765f',wood:'c39979',rim:'e2c9ac',silk:'a46b86',light:'f0dfbe',thread:'d7a5ae',blank:'f6e9ce',hurt:'ca8e91'}
});
function paint(f,k){
 const cs=Object.fromEntries(Object.entries(palettes[k]).map(([key,value])=>[key,C(value)]));
 const B=(c,x,y,w,h)=>rect(f,x,y,w,h,cs[c]),E=(c,x,y,rx,ry)=>ellipse(f,x,y,rx,ry,cs[c]),L=(c,a,b)=>line(f,...a,...b,cs[c]);
 function P(c,p){
  for(let y=Math.min(...p.map(a=>a[1]));y<=Math.max(...p.map(a=>a[1]));y++){
   const xs=[];for(let i=0;i<p.length;i++){const [a,b]=p[i],[d,e]=p[(i+1)%p.length];if((b>y)!==(e>y))xs.push(a+(d-a)*(y-b)/(e-b));}
   xs.sort((a,b)=>a-b);for(let i=0;i+1<xs.length;i+=2)for(let x=Math.ceil(xs[i]);x<=Math.floor(xs[i+1]);x++)px(f,x,y,cs[c]);
  }
  for(let j=0;j<p.length;j++)L(c,p[j],p[(j+1)%p.length]);
 }
 function tube(c,p,r){
  for(let j=0;j<p.length-1;j++){
   const [x,y]=p[j],[a,b]=p[j+1],n=Math.max(Math.abs(a-x),Math.abs(b-y),1);
   for(let t=0;t<=n;t++)E(c,Math.round(x+(a-x)*t/n),Math.round(y+(b-y)*t/n),r,r);
  }
 }
 function plate(c,p,scale=.8){
  P('ink',p);const x=p.reduce((s,a)=>s+a[0],0)/p.length,y=p.reduce((s,a)=>s+a[1],0)/p.length;
  P(c,p.map(([a,b])=>[Math.round(x+(a-x)*scale),Math.round(y+(b-y)*scale)]));
 }
 return{B,E,L,P,tube,plate};
}
// Water demon: a serpentine, buoyant tide figure with a distinct crescent
// crest and a broad liquid hem. No attack range, projectile, or hitbox art.
function water(f,row,i){
 const {B,E,L,P,tube,plate}=paint(f,'moon_water_demon'),v=motion[i],back=row===1,side=row>=2,x=36+(side?2:0),y=35+v.b;
 const fill=v.h?'hurt':'base',spread=v.q?21-v.q:v.a===4?29:v.a?23+v.a:24+Math.abs(v.s);
 const end=84,tail=x+(side?Math.round(v.s/2):v.s);
 // Three water ribbons merge into one grounded wave silhouette.
 plate(fill,[[x-12,y+12],[x+12,y+12],[x+16,58],[tail+spread-5,70],[tail+spread,76],[tail+spread-5,82],[tail+10,84],[tail-12,84],[tail-spread+3,82],[tail-spread,75],[tail-spread+5,67],[x-13,58]],.89);
 P('deep',[[x-10,y+15],[x+7,y+17],[x+4,58],[tail-6,72],[tail-17,81],[tail-5,81],[tail+13,72],[x+13,60],[x+15,54]]);
 P('wave',[[x-9,y+19],[x-2,y+21],[x-4,56],[tail-12,68],[tail-20,76],[tail-12,79],[tail-6,76],[tail+3,65],[x+4,57],[x+5,y+17]]);
 P('light',[[tail-20,76],[tail-11,73],[tail-4,74],[tail+2,78],[tail+12,76],[tail+spread-4,78],[tail+spread-7,81],[tail+6,82],[tail-10,81]]);
 // Separate the three ribbon ends with broad dark/foam folds, which
 // remain legible at the actual 24×32 drawing size.
 P('deep',[[tail-12,69],[tail-8,72],[tail-10,79],[tail-15,82],[tail-10,82],[tail-5,78],[tail-4,73]]);
 P('deep',[[tail+4,69],[tail+10,72],[tail+5,80],[tail+1,82],[tail+7,82],[tail+13,77],[tail+12,72]]);
 L('foam',[tail-19,77],[tail-14,79]);L('foam',[tail-2,77],[tail+2,78]);L('foam',[tail+14,78],[tail+spread-5,79]);
 // Sweeping fin arms compress visibly in the charge poses.
 for(const sign of [-1,1]){
  const reach=v.q?13+v.q:v.a===4?27:v.a?19+v.a:21+Math.abs(v.s);
  const tip=x+sign*(reach-(side&&sign===-1?5:0)),ty=v.q?y-7+v.q:v.a===4?y+24:y+9+sign*v.s;
  plate('wave',[[x+sign*9,y-3],[x+sign*12,y+3],[tip,ty-6],[tip+sign*2,ty+3],[tip-sign*6,ty+13],[x+sign*12,y+15],[x+sign*7,y+9]]);
  L('light',[x+sign*10,y+3],[tip-sign*1,ty]);L('foam',[tip-sign*2,ty+2],[tip-sign*5,ty+6]);
 }
 // Large head and flowing fin crown. Crescent is a raised connected silhouette.
 const hx=x+(side?3:0),hy=y-8;
 plate(fill,[[hx-14,hy-8],[hx-9,hy-16],[hx+8,hy-16],[hx+14,hy-7],[hx+14,hy+7],[hx+7,hy+17],[hx-7,hy+17],[hx-14,hy+7]]);
 for(const sign of [-1,1]){
  plate('wave',[[hx+sign*8,hy-9],[hx+sign*16,hy-20],[hx+sign*12,hy-1],[hx+sign*20,hy+6],[hx+sign*10,hy+9]]);
 }
 E('deep',hx,hy-10,9,10);E('gold',hx,hy-12,7,7);
 E('deep',hx+3,hy-15,5,6);E('foam',hx-4,hy-10,2,2);
 if(back){P('light',[[hx-6,hy-2],[hx,hy-5],[hx+6,hy-2],[hx+3,hy+8],[hx-3,hy+8]]);L('deep',[hx,hy-3],[hx,hy+8]);}
 else{
  const eyes=side?[hx+5]:[hx-6,hx+6];
  for(const ex of eyes){B('ink',ex-4,hy-1,8,7);B('eye',ex-3,hy+1,6,3);}
  B('deep',hx-2,hy+10,5,3);
 }
 if(back){
  P('deep',[[x-8,y+7],[x+7,y+7],[x+8,y+16],[x,y+25],[x-8,y+16]]);
  P('wave',[[x-6,y+12],[x,y+8],[x+6,y+12],[x,y+20]]);
  L(v.q?'foam':'light',[x,y+11],[x,y+22]);
 }else{
  E('deep',x,y+16,8,8);E(v.q?'gold':'wave',x,y+16,6,6);E('foam',x-1,y+15,3,3);
  if(v.q)B('foam',x-3,y+18,7,2);
 }
}
// Oversized stitched armour with a long, unmistakable snapped sword. Raised
// vs dropped weapon and cape asymmetry are visual poses, not a hit contract.
function knight(f,row,i){
 const {B,E,L,P,tube,plate}=paint(f,'broken_thread_knight'),v=motion[i],back=row===1,side=row>=2,x=36,y=43+v.b,fill=v.h?'hurt':'base';
 const waist=y+18;
 for(const sign of [-1,1]){
  const fx=x+sign*(side?9:13)+v.s*sign,fy=84-(v.s*sign>0?3:0);
  tube('ink',[[x+sign*8,waist],[fx,fy-7]],7);tube(fill,[[x+sign*8,waist],[fx,fy-7]],5);
  B('ink',fx-8,fy-5,16,6);B('light',fx-6,fy-4,12,3);
  B('deep',fx-5,fy-13,10,2);
 }
 const capeX=back?x+v.s:side?x-7:x-4;
 plate('cape',[[capeX-17,y-11],[capeX+16,y-11],[capeX+18,70],[capeX+15+v.s,80],[capeX+6,76],[capeX-2,80],[capeX-11,76],[capeX-18,82],[capeX-21,70]]);
 for(let j=0;j<4;j++)L('seam',[capeX-8+j*4,y+5],[capeX-5+j*4,y+9]);
 plate(fill,[[x-19,y-11],[x-11,y-16],[x+11,y-16],[x+20,y-10],[x+17,y+8],[x+10,waist],[x-10,waist],[x-17,y+10]]);
 if(back){
  plate('cape',[[x-15,y-10],[x+15,y-10],[x+12,waist+6],[x,waist+9],[x-12,waist+6]]);
  L('deep',[x,y-8],[x,waist+6]);
  for(let j=0;j<5;j++){const sy=y-5+j*5;B('seam',x-3,sy,6,2);}
 }else{
 plate('light',[[x-16,y-8],[x-5,y-13],[x+4,y-8],[x-5,y+2],[x-15,y+2]]);
 B('deep',x-10,y+10,20,7);B('rim',x-4,y+11,8,5);
 L('seam',[x-10,y+5],[x+12,y-8]);for(let j=0;j<4;j++){const sx=x-8+j*5,sy=y+3-j*3;L('rim',[sx-2,sy-2],[sx+2,sy+2]);}
 }
 // Sword grip is connected to the shoulder. Blade has a chipped angled end.
 const handX=v.q?(back?18:55):side?46:(back?22:49),handY=v.q?y-6-v.q:v.a===4?y+18:v.a===3?y+5:y+12;
 const shX=side?44:back?21:50;
 tube('ink',[[shX,y-7],[shX,handY-5],[handX,handY]],7);
 tube(fill,[[shX,y-7],[shX,handY-5],[handX,handY]],5);
 E('ink',handX,handY,7,6);E('rim',handX,handY,5,4);
 // Blade angles chosen by pose; bounded in physical cell.
 const dx=v.q?(back?-4:4):v.a===4?(back?-13:13):v.a===3?(back?-15:15):back?-9:9;
 const dy=v.q?-28:v.a===4?20:v.a===3?4:-23;
 const ex=Math.max(8,Math.min(63,handX+dx)),ey=Math.max(7,Math.min(79,handY+dy));
 const vx=ex-handX,vy=ey-handY,len=Math.hypot(vx,vy)||1,nx=-vy/len,ny=vx/len;
 const point=(t,w)=>[Math.round(handX+t*vx+w*nx),Math.round(handY+t*vy+w*ny)];
 plate('steel',[point(.11,-5),point(.9,-5),point(1,-1),point(.82,1),point(1,4),point(.9,5),point(.11,5)],.82);
 L('rim',point(.25,-3),point(.86,-3));L('deep',point(.55,4),point(.68,2));
 tube('ink',[point(.12,-8),point(.12,8)],2);L('rim',point(.12,-7),point(.12,7));
 const other=side?28:back?50:20;
 tube('ink',[[other,y-8],[other-2,y+6],[other,y+13]],6);tube(fill,[[other,y-8],[other-2,y+6],[other,y+13]],4);
 E('ink',other,y+14,6,5);E('light',other,y+14,4,3);
 const hx=x+(side?4:0),hy=y-18;
 plate(fill,[[hx-12,hy-10],[hx-5,hy-15],[hx+5,hy-15],[hx+12,hy-9],[hx+12,hy+8],[hx+6,hy+13],[hx-7,hy+13],[hx-12,hy+8]]);
 P('rim',[[hx-5,hy-14],[hx-3,hy-19],[hx+2,hy-17],[hx+5,hy-12],[hx+2,hy-5],[hx-3,hy-5]]);
 if(back){B('deep',hx-8,hy-2,16,8);L('seam',[hx-5,hy+2],[hx+5,hy+2]);}
 else{B('ink',hx-9+(side?6:0),hy-2,side?12:18,7);B('eye',hx-7+(side?6:0),hy,side?9:14,3);B('light',hx-3,hy+7,7,2);}

}
// A face-free porcelain puppet with long segmented wooden limbs and a
// wooden crown/crossbar. Its ivory oval has intentionally no eye or mouth.
function puppet(f,row,i){
 const {B,E,L,P,tube,plate}=paint(f,'faceless_puppet'),v=motion[i],back=row===1,side=row>=2,x=36,y=40+v.b,hx=x+(side?4:0),hy=y-11;
 const body=v.h?'hurt':'wood',shoulder=v.q?12-v.q: v.a===4?23:17;
 for(const sign of [-1,1]){
  const fx=x+sign*(side?9:13)+v.s*sign,fy=84-(v.s*sign>0?3:0),knee=[fx,y+31];
  tube('ink',[[x+sign*6,y+23],knee,[fx,fy-6]],5);tube(body,[[x+sign*6,y+23],knee,[fx,fy-6]],3);
  E('ink',...knee,5,5);E('rim',...knee,3,3);
  plate('base',[[fx-7,fy-6],[fx+6,fy-6],[fx+8,fy],[fx-7,fy]]);
 }
 // Narrow body, wide jointed arms, puppet skirt panels; all joints visible.
 plate('silk',[[x-11,y+9],[x+11,y+9],[x+16,y+29],[x+6,y+31],[x-1,y+27],[x-8,y+31],[x-15,y+29]]);
 plate(body,[[x-13,y-5],[x+13,y-5],[x+11,y+19],[x+4,y+24],[x-5,y+24],[x-11,y+19]]);
 E('ink',x,y+8,8,9);E('rim',x,y+8,6,7);L('deep',[x-3,y+8],[x+3,y+8]);L('deep',[x,y+4],[x,y+12]);
 for(const sign of [-1,1]){
  const sx=x+sign*12,sy=y-1,ax=x+sign*(shoulder-(side&&sign===-1?5:0)),ay=v.q?y-9+v.q:v.a===4?y+6:y+12+v.s*sign;
  const wx=x+sign*(v.q?6+v.q:v.a===4?30:v.a?22+v.a:22+Math.abs(v.s)),wy=v.q?y-18+v.q:v.a===4?y+20:y+26;
  const hand=Math.max(8,Math.min(63,wx));
  tube('ink',[[sx,sy],[ax,ay],[hand,wy]],4);tube(body,[[sx,sy],[ax,ay],[hand,wy]],2);
  for(const [jx,jy] of [[sx,sy],[ax,ay]]){E('ink',jx,jy,5,5);E('rim',jx,jy,3,3);}
  E('ink',hand,wy,6,5);E('base',hand,wy,4,3);L('rim',[hand-2,wy-1],[hand+2,wy-1]);
  // Control cords remain attached to hand and crown, not floating particles.
  L('deep',[hx+sign*9,Math.max(5,hy-22)],[hand,wy-3]);
  L('thread',[hx+sign*8,Math.max(5,hy-21)],[hand,wy-4]);
 }
 const cy=hy-19;
 // Crossbar and carved holder connect to the head.
 plate('wood',[[hx-16,cy],[hx-5,cy-3],[hx+5,cy-3],[hx+16,cy],[hx+13,cy+4],[hx-13,cy+4]]);
 B('ink',hx-3,cy+2,7,12);B('rim',hx-2,cy+3,5,10);
 // No bright facial marks. Side oval is narrower; back is carved wood.
 const rx=side?10:14;
 E('ink',hx,hy,rx+2,18);
 E(back?'base':v.h?'hurt':'rim',hx,hy,rx,16);
 if(back){L('deep',[hx-5,hy-11],[hx+5,hy+8]);L('deep',[hx+5,hy-11],[hx-5,hy+8]);B('wood',hx-3,hy-3,7,7);}
 else{E('blank',hx-1,hy-2,rx-3,13);L('light',[hx-rx+2,hy-7],[hx-rx+2,hy+5]);}
 B('deep',hx-5,hy+15,10,3);
}
const artists={moon_water_demon:water,broken_thread_knight:knight,faceless_puppet:puppet};
export function candidateBossFrame(kind,row,col){
 if(!CANDIDATE_BOSSES.includes(kind)||!Number.isInteger(row)||row<0||row>3||!Number.isInteger(col)||col<0||col>15)throw new RangeError('boss frame outside contract');
 const f=makeBuf(72,96);artists[kind](f,row,col);if(row===2)mirrorFrame(f,0,0,72,96);return f;
}
export function candidateBossSheet(kind){
 const f=makeBuf(1152,384);for(let row=0;row<4;row++)for(let col=0;col<16;col++)blit(f,candidateBossFrame(kind,row,col),col*72,row*96);return f;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 const dir=process.argv[2]??'public/assets/monsters';
 for(const kind of CANDIDATE_BOSSES)writePng(path.join(dir,kind+'.png'),candidateBossSheet(kind));
}
