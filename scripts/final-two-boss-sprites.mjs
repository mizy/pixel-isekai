// Original visual candidates for the finale of Chapter II. Motion phases are
// atlas vocabulary only; these images specify no attack time, reach or AI.
import { makeBuf,blit,mirrorFrame,C,px,rect,line,ellipse,writePng } from './pixel-buffer.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const FINALE_ATLAS=Object.freeze({width:72,height:96,columns:16,rows:4,footY:84});
export const FINALE_BOSSES=Object.freeze(['chroma_devourer','unfinished_self']);
const motion=Object.freeze([
 {s:-3,b:0},{s:0,b:-2},{s:3,b:0},{s:0,b:1},
 {s:0,b:0},{s:1,b:-1},{s:-3,b:4,a:1},{s:-1,b:-2,a:2},{s:2,b:-4,a:3},{s:3,b:3,a:4},
 {s:0,b:1,q:1},{s:-1,b:2,q:2},{s:-2,b:3,q:3},{s:-3,b:4,q:4},
 {s:-3,b:3,h:true},{s:2,b:1,h:true}
].map(Object.freeze));
const palettes=Object.freeze({
 chroma_devourer:{ink:'21243b',deep:'38405a',base:'55556d',rim:'807b91',shade:'68677b',bone:'d3c5ac',
   mouth:'40253f',gullet:'80536c',tongue:'b36e77',red:'ca797e',gold:'d8b76c',green:'73b8a3',
   muted:'66687a',glow:'e6d7a1',eye:'f2d89a',hurt:'ab7188'},
 unfinished_self:{ink:'26243a',hair:'30334f',hairLight:'535e8b',headband:'59d6f2',skin:'eac8a5',skinDark:'c59378',eye:'252b51',
   blue:'3350b8',deep:'22347c',trim:'7fe7ff',cape:'2b3f95',capeDark:'1d2c6d',belt:'644733',gold:'f0c75a',
   pants:'30364f',boot:'242334',paper:'e4d9bd',paperLight:'f1e7cf',sketch:'948b96',brush:'aa825f',
   ferrule:'cec2a3',bristle:'444164',paint:'9bd9cf',hurt:'a9758a'}
});
function painter(f,palette){
 const colors=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,C(v)]));
 const B=(k,x,y,w,h)=>rect(f,x,y,w,h,colors[k]),
 E=(k,x,y,rx,ry)=>ellipse(f,x,y,rx,ry,colors[k]),
 L=(k,a,b)=>line(f,...a,...b,colors[k]);
 function P(k,p){
  for(let y=Math.min(...p.map(a=>a[1]));y<=Math.max(...p.map(a=>a[1]));y++){
   const xs=[];
   for(let j=0;j<p.length;j++){
    const[a,b]=p[j],[d,e]=p[(j+1)%p.length];if((b>y)!==(e>y))xs.push(a+(d-a)*(y-b)/(e-b));
   }
   xs.sort((a,b)=>a-b);
   for(let j=0;j+1<xs.length;j+=2)for(let x=Math.ceil(xs[j]);x<=Math.floor(xs[j+1]);x++)px(f,x,y,colors[k]);
  }
  for(let j=0;j<p.length;j++)L(k,p[j],p[(j+1)%p.length]);
 }
 function tube(k,p,r){
  for(let j=0;j<p.length-1;j++){const[x,y]=p[j],[a,b]=p[j+1],n=Math.max(Math.abs(a-x),Math.abs(b-y),1);
   for(let t=0;t<=n;t++)E(k,Math.round(x+(a-x)*t/n),Math.round(y+(b-y)*t/n),r,r);
  }
 }
 function plate(k,p,scale=.82){
  P('ink',p);
  const a=p.reduce((n,v)=>n+v[0],0)/p.length,b=p.reduce((n,v)=>n+v[1],0)/p.length;
  P(k,p.map(([x,y])=>[Math.round(a+(x-a)*scale),Math.round(b+(y-b)*scale)]));
 }
 return{B,E,L,P,tube,plate};
}

// Low, heavy four-legged thing made of dried paint. The three mineral pigment
// veins, broad shell and blunt double jaw distinguish it from the wolf/beetle.
function chroma(f,row,i){
 const {P,B,E,L,tube,plate}=painter(f,palettes.chroma_devourer),v=motion[i],back=row===1,side=row>=2;
 const x=36,y=48+v.b,fill=v.h?'hurt':'base',
    jaw=v.q?2+Math.max(0,3-v.q):v.a===4?14:v.a?7+v.a:7;
 const width=v.q?18-v.q:v.a===4?27:23+Math.floor(Math.abs(v.s)/2);
 // Connected tapered tail curves behind the carapace, visibly on profile and back.
 if(side||back){
  const tailX=side?(v.q?16+v.q:10):36+v.s*3,tailY=back?20+v.b:62+v.s;
  const p=[[x-9,y-2],[side?18:33,y-8],[tailX,tailY]];
  tube('ink',p,6);tube('deep',p,4);E('rim',tailX,tailY,3,3);
 }else{
  tube('ink',[[x,y-5],[x-2,25+v.b],[x+v.s,18+v.b]],4);
  E('rim',x+v.s,18+v.b,3,4);
 }
 // Four paws in two staggered pairs. Far legs descend just behind grounded feet.
 for(const sign of [-1,1]){
  const fx=side?(sign<0?(v.q?18:12):v.q?44:47)+v.s*sign:x+sign*13+v.s*sign,fy=78-(v.s*sign>0?3:0);
  tube('ink',[[x+sign*11,y+11],[fx,fy-6]],6);tube('deep',[[x+sign*11,y+11],[fx,fy-6]],4);
  B('ink',fx-7,fy-5,14,6);B('rim',fx-5,fy-4,9,3);
 }
 // Broad jagged shell, flattened on windup and expanded in the last motion.
 const top=y-20,bodyX=side?x-5:x;
 plate(fill,[[bodyX-width,top+16],[bodyX-width+5,top+4],[bodyX-11,top-3],[bodyX,top-8],[bodyX+11,top-4],[Math.min(66,bodyX+width),top+10],[Math.min(66,bodyX+width+1),y+13],[bodyX+width-7,y+25],[bodyX-12,y+25],[bodyX-width+3,y+17]]);
 P('shade',[[bodyX-width+5,top+15],[bodyX-11,top+2],[bodyX,top-4],[bodyX+11,top+2],[bodyX+width-5,top+16],[bodyX+7,y+9],[bodyX-8,y+9]]);
 // Three embedded mineral plates, each larger than 3×3 logical-source pixels.
 for(let j=0;j<3;j++){
  const bx=bodyX+(j-1)*(v.q?7:12),by=top+5+(j===1?-4:4);
  const col=v.q&&v.q>=3?'muted':['red','gold','green'][j];
  const r=v.a===4?8:v.q?5:7;
  plate('deep',[[bx-r,by+1],[bx,by-r-3],[bx+r,by+1],[bx+3,by+9],[bx-4,by+9]]);
  P(col,[[bx-r+2,by+1],[bx,by-r],[bx+r-2,by+1],[bx+2,by+6],[bx-3,by+6]]);
  if(!v.q||v.q<3)B(j===1?'glow':'rim',bx-1,by-3,3,3);
  L('ink',[bx-3,by+3],[bx+3,by+5]);
 }
 // Two near paws, their toe ends retain exact ground anchor.
 for(const sign of [-1,1]){
  const foot=side?(sign<0?(v.q?26:23):v.q?49:54)+v.s*sign:x+sign*18+v.s*sign,fy=84-(v.s*sign>0?3:0);
  const sx=side?x+sign*12:x+sign*15;
  tube('ink',[[sx,y+17],[foot,fy-7]],7);tube(fill,[[sx,y+17],[foot,fy-7]],5);
  B('ink',foot-8,fy-6,16,7);B('rim',foot-6,fy-5,12,4);
  for(const dx of [-4,1,5])B('bone',foot+dx,fy-2,2,2);
 }
 // Low jaw and squared tusks. The backside instead shows descending plates.
 if(back){
  const hx=x,hy=y+13;
  plate('deep',[[hx-13,hy-7],[hx+13,hy-7],[hx+11,hy+13],[hx,hy+18],[hx-11,hy+13]]);
  for(let j=0;j<3;j++)B('rim',hx-8+j*6,hy+2+j%2*4,5,4);
  L('ink',[hx,hy-3],[hx,hy+15]);return;
 }
 const hx=side?(v.q?41:43):x,hy=y+7+(v.a===4?2:0);
 const left=side?hx-15:hx-(v.q?18:22),right=Math.min(65,hx+(v.q?18:22)),bottom=hy+jaw+10;
 plate(fill,[[left,hy-10],[left+7,hy-18],[right-8,hy-17],[right,hy-8],[right,hy+jaw+3],[right-6,bottom],[left+7,bottom],[left,hy+jaw+1]]);
 // Cheeks and top brow, separate jaw and bright throat; no projected attack geometry.
 P('deep',[[left+2,hy-6],[left+8,hy-12],[right-9,hy-12],[right-2,hy-5],[right-3,hy+2],[left+3,hy+2]]);
 const eyes=side?[hx+7]:[hx-10,hx+10];
 for(const ex of eyes){B('ink',ex-5,hy-8,10,8);B('eye',ex-3,hy-5,6,3);}
 const ml=left+5,mr=right-5,my=hy+2;
 if(v.q){
  // The jaw is genuinely shut, not merely darker: thin seam and two blunt
  // tips remain, while the dull collar replaces exposed mouth cavity.
  B('ink',ml,my+2,mr-ml+1,3);
  B('bone',ml+3,my+3,3,3);B('bone',mr-5,my+3,3,3);
  B('rim',ml+1,my+6,mr-ml-1,2);return;
 }
 B('ink',ml,my,mr-ml+1,jaw+6);B('mouth',ml+2,my+2,mr-ml-3,jaw+2);
 if(jaw>=9){E('gullet',Math.floor((ml+mr)/2),my+Math.floor(jaw/2)+1,Math.min(10,Math.floor((mr-ml)/3)),Math.floor(jaw/3));B('tongue',ml+6,my+jaw-1,mr-ml-11,3);}
 for(const tx of [ml+2,ml+8,mr-9,mr-3])P('bone',[[tx,my+1],[tx+3,my+1],[tx+1,my+5]]);
 B('rim',ml+1,my+jaw+4,mr-ml-1,2);
 // Flat side jaw is a blunt projection, not a canine muzzle.
 if(side)B('bone',mr-1,my+jaw-2,3,4);
}

// The final visual echoes the known player palette and cyan band, not an
// actual skin or equipment selection. A half-drawn parchment cloak and brush
// communicate a surviving sketch rather than a new weapon system.
function self(f,row,i){
 const {P,B,E,L,tube,plate}=painter(f,palettes.unfinished_self),v=motion[i],back=row===1,side=row>=2,x=36,y=43+v.b,
 fill=v.h?'hurt':'blue';
 // Grounded feet and blue trousers, the right hand still unfinished.
 for(const sign of [-1,1]){
  const fx=x+sign*(side?8:11)+v.s*sign,fy=84-(v.s*sign>0?3:0);
  tube('ink',[[x+sign*6,y+22],[fx,fy-7]],6);tube(sign>0?'sketch':'pants',[[x+sign*6,y+22],[fx,fy-7]],4);
  B('ink',fx-7,fy-5,14,6);B(sign>0?'paper':'boot',fx-5,fy-4,10,3);
  if(sign>0)L('sketch',[fx-4,fy-12],[fx+3,fy-8]);
 }
 // Windup compresses the cape, final motion travels sideways in silhouette.
 const spread=v.q?15-v.q:v.a===4?25:19+Math.abs(v.s),capeX=side?x-6:x;
 plate('capeDark',[[capeX-14,y-11],[capeX+14,y-11],[capeX+spread,67],[capeX+spread-4,79],[capeX+8,75],[capeX,81],[capeX-10,76],[capeX-spread+4,81],[capeX-spread,68]]);
 P('cape',[[capeX-12,y-8],[capeX+3,y-6],[capeX+4,67],[capeX-4,75],[capeX-13,71],[capeX-spread+4,76],[capeX-spread+3,67]]);
 // Deliberately unfilled paper follows the cape seam, with thin construction lines.
 P('paper',[[capeX+2,y-8],[capeX+12,y-9],[capeX+spread-3,67],[capeX+spread-5,76],[capeX+8,73],[capeX,78],[capeX+4,66]]);
 L('sketch',[capeX+7,y-4],[capeX+12,65]);L('sketch',[capeX+12,65],[capeX+5,74]);
 L('sketch',[capeX+4,63],[capeX+16,68]);B('paperLight',capeX+7,69,4,3);
 // Body: recognisably the hero's blue adventurer outfit, half left as a sketch.
 plate(fill,[[x-14,y-9],[x-9,y-14],[x+9,y-14],[x+14,y-7],[x+12,y+12],[x+9,y+24],[x-9,y+24],[x-12,y+12]]);
 if(back){
  P('paper',[[x+1,y-12],[x+10,y-10],[x+12,y+10],[x+6,y+21],[x+1,y+20]]);
  L('sketch',[x+4,y-6],[x+9,y+2]);L('sketch',[x+6,y+2],[x+3,y+13]);B('trim',x-9,y-9,10,3);
 }else{
  P('paper',[[x+3,y-11],[x+10,y-9],[x+12,y+8],[x+7,y+21],[x+1,y+21]]);
  L('sketch',[x+7,y-6],[x+3,y+12]);L('sketch',[x+2,y+7],[x+10,y+13]);
  B('trim',x-9,y-9,11,4);B('belt',x-11,y+13,22,6);B('gold',x-4,y+14,8,4);B('sketch',x+7,y+14,4,4);
 }
 // Brush arm: clearly raised outside the face at charge, and extended in action.
 const sign=back?-1:1,sh=[x+sign*13,y-2];
 const hx=x+sign*(v.q?19:v.a===4?13:16),hy=v.q?y-2-v.q:v.a===4?y+10:v.a===3?y+4:y+14;
 const hand=[hx,hy];
 tube('ink',[sh,[x+sign*16,hy-5],hand],5);tube('paper',[sh,[x+sign*16,hy-5],hand],3);
 E('ink',hx,hy,5,5);E('skin',hx,hy,3,3);
 const endX=Math.max(9,Math.min(62,hx+(v.q?sign*2:v.a===4?sign*15:v.a===3?sign*7:sign*4))),
 endY=Math.max(8,Math.min(75,hy+(v.q?-28:v.a===4?15:v.a===3?3:-21)));
 const vx=endX-hx,vy=endY-hy,len=Math.hypot(vx,vy)||1,nx=-vy/len,ny=vx/len;
 const pt=(t,w)=>[Math.round(hx+t*vx+w*nx),Math.round(hy+t*vy+w*ny)];
 tube('ink',[pt(-.13,0),pt(.67,0)],3);tube('brush',[pt(-.10,0),pt(.67,0)],2);
 plate('ferrule',[pt(.58,-4),pt(.80,-4),pt(.81,4),pt(.58,4)]);
 plate(v.q||v.a===4?'paint':'bristle',[pt(.77,-6),pt(.93,-5),pt(1.12,0),pt(.93,5),pt(.77,6)]);
 // Free hand and glove, the ink-drawn one remains solid.
 const sx=x-sign*13,fy=y+12+v.s;
 tube('ink',[[sx,y-3],[sx-sign*3,fy],[sx,fy+3]],5);tube(fill,[[sx,y-3],[sx-sign*3,fy],[sx,fy+3]],3);E('ink',sx,fy+4,5,5);E('skin',sx,fy+4,3,3);
 // Hero's short dark hair and cyan band, as in existing sprite. Half of
 // front portrait is incomplete parchment, but a real eye remains readable.
 const cx=x+(side?4:0),cy=y-16;
 plate('skin',[[cx-12,cy-7],[cx-8,cy-14],[cx+7,cy-14],[cx+12,cy-8],[cx+12,cy+7],[cx+6,cy+13],[cx-6,cy+13],[cx-12,cy+7]]);
 if(back){
  B('hair',cx-11,cy-8,22,16);P('hairLight',[[cx-10,cy-9],[cx+3,cy-13],[cx+7,cy-7],[cx-3,cy-3]]);
  P('paper',[[cx+4,cy-5],[cx+10,cy-5],[cx+8,cy+7],[cx+3,cy+10]]);L('sketch',[cx+5,cy-3],[cx+4,cy+8]);
 }else{
  const faceX=side?cx+4:cx-5;
  B('skinDark',cx-9,cy+3,18,6);B('skin',cx-8,cy-3,16,10);
  P('paper',[[cx+3,cy-6],[cx+9,cy-6],[cx+10,cy+5],[cx+6,cy+10],[cx+2,cy+8]]);
  if(side){B('skin',faceX-4,cy-1,8,7);B('eye',faceX-2,cy,5,4);}
  else{B('eye',faceX-2,cy,5,4);L('sketch',[cx+3,cy+1],[cx+7,cy+1]);}
  B('skinDark',cx-3,cy+8,5,2);
 }
 P('ink',[[cx-13,cy-6],[cx-14,cy-12],[cx-8,cy-17],[cx+1,cy-19],[cx+8,cy-17],[cx+13,cy-13],[cx+12,cy-5],[cx+7,cy-5],[cx+4,cy-10],[cx-2,cy-6],[cx-6,cy-9]]);
 P('hair',[[cx-11,cy-7],[cx-12,cy-12],[cx-7,cy-16],[cx+1,cy-17],[cx+8,cy-15],[cx+11,cy-11],[cx+10,cy-7],[cx+7,cy-7],[cx+4,cy-12],[cx-2,cy-8],[cx-7,cy-11]]);
 P('hairLight',[[cx-9,cy-12],[cx-2,cy-15],[cx+3,cy-15],[cx,cy-12],[cx-5,cy-10]]);
 B('ink',cx-12,cy-6,24,5);B('headband',cx-10,cy-5,20,3);B('paperLight',cx+7,cy-5,3,3);
}
const artists={chroma_devourer:chroma,unfinished_self:self};
export function finaleBossFrame(kind,row,col){
 if(!FINALE_BOSSES.includes(kind)||!Number.isInteger(row)||row<0||row>3||!Number.isInteger(col)||col<0||col>15)throw new RangeError('boss frame outside contract');
 const f=makeBuf(72,96);artists[kind](f,row,col);if(row===2)mirrorFrame(f,0,0,72,96);return f;
}
export function finaleBossSheet(kind){
 const f=makeBuf(1152,384);for(let r=0;r<4;r++)for(let c=0;c<16;c++)blit(f,finaleBossFrame(kind,r,c),c*72,r*96);return f;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 const dir=process.argv[2]??'public/assets/monsters';for(const kind of FINALE_BOSSES)writePng(path.join(dir,kind+'.png'),finaleBossSheet(kind));
}
