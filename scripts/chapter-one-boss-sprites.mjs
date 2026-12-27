// Original Chapter I boss illustrations. One atlas contract, two visual designs.
// Normalized phases only: gameplay ownership, actual hit times, hitboxes and
// resource loading remain with the existing encounter owner.
import { makeBuf, blit, mirrorFrame, C, px, rect, line, ellipse, writePng } from './pixel-buffer.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const BOSS_ATLAS = Object.freeze({width:72,height:96,columns:16,rows:4,footY:84});
export const CHAPTER_ONE_BOSSES = Object.freeze(['slime_king','stone_guardian']);
const palettes=Object.freeze({
  slime_king:Object.freeze({ink:'15263a',dark:'18505c',shadow:'267c75',green:'31a884',mint:'70db9d',light:'a9f4a8',shine:'e4ffce',goldDark:'915b31',gold:'e1ae53',goldLight:'fff0a4',gem:'ad6bcd',gemLight:'efc3f8',eye:'fff3ba',mouth:'26484d',hurt:'bd6776',hurtLight:'f2a3a0'}),
  stone_guardian:Object.freeze({ink:'232534',dark:'494854',stone:'77766f',light:'a8a692',edge:'d6d0af',sand:'b69a67',sandLight:'e6c992',moss:'536d52',mossLight:'89aa6a',rune:'67d6ca',runeLight:'c1f7e6',core:'efac52',coreLight:'fff0b1',crack:'3c444c',hurt:'a37578',hurtLight:'dfaaa2'})
});
function draw(buf,palette) {
  const colors=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,C(v)]));
  const B=(c,x,y,w,h)=>rect(buf,x,y,w,h,colors[c]);
  const E=(c,x,y,rx,ry)=>ellipse(buf,x,y,rx,ry,colors[c]);
  const L=(c,a,b)=>line(buf,...a,...b,colors[c]);
  function P(c,pts){
    const lo=Math.min(...pts.map(a=>a[1])),hi=Math.max(...pts.map(a=>a[1]));
    for(let y=lo;y<=hi;y++){
      const xs=[];for(let k=0;k<pts.length;k++){
        const [x0,y0]=pts[k],[x1,y1]=pts[(k+1)%pts.length];
        if((y0>y)!==(y1>y))xs.push(x0+(x1-x0)*(y-y0)/(y1-y0));
      }
      xs.sort((a,b)=>a-b);for(let k=0;k+1<xs.length;k+=2)for(let x=Math.ceil(xs[k]);x<=Math.floor(xs[k+1]);x++)px(buf,x,y,colors[c]);
    }
    for(let k=0;k<pts.length;k++)L(c,pts[k],pts[(k+1)%pts.length]);
  }
  return {P,B,E,L};
}
// Slime volumes are animated via a squash-and-stretch contour, instead of
// moving a normal slime image. Col 9 is a distinctly flattened contact pose.
const slimePoses=Object.freeze([
  {w:28,h:43,l:0,s:-2},{w:26,h:48,l:0,s:-1},{w:31,h:40,l:0,s:1},{w:27,h:46,l:0,s:2},
  {w:29,h:46,l:0,s:0},{w:28,h:48,l:0,s:0},
  {w:32,h:33,l:0,s:-1,attack:true},{w:24,h:51,l:8,s:1,attack:true},
  {w:26,h:49,l:10,s:2,attack:true},{w:32,h:31,l:0,s:1,attack:true,land:true},
  {w:29,h:42,l:0,s:0,charge:1},{w:30,h:39,l:0,s:0,charge:2},
  {w:32,h:34,l:0,s:-1,charge:3},{w:31,h:36,l:0,s:-2,charge:4},
  {w:32,h:33,l:0,s:-2,hurt:true},{w:30,h:40,l:0,s:1,hurt:true},
].map(Object.freeze));
function slimeKing(buf,row,col){
  const {P,B,E,L}=draw(buf,palettes.slime_king),p=slimePoses[col],back=row===1,side=row>=2;
  const base=84-p.l,cx=36,top=base-p.h,lean=side?p.s:0;
  const u=(x,y)=>[cx+Math.round(x*p.w/30+lean*(1-y)),base-Math.round((1-y)*p.h)];
  // Pixel contour: swollen shoulder bulges above the wide flat grounded base.
  const outline=[[-15,.02],[-22,.1],[-27,.23],[-30,.43],[-31,.64],[-28,.81],[-23,.94],[-15,1],[15,1],[23,.94],[28,.81],[31,.64],[30,.43],[27,.23],[22,.1],[15,.02]];
  P('ink',outline.map(([x,y])=>u(x,y)));
  const layer=(color,pts)=>P(color,pts.map(([x,y])=>u(x,y)));
  layer(p.hurt?'hurt':'dark',[[-22,.13],[-27,.29],[-29,.47],[-29,.65],[-26,.8],[-21,.92],[-14,.96],[14,.96],[21,.92],[26,.8],[29,.65],[28,.45],[25,.25],[20,.12],[14,.06],[-14,.06]]);
  layer(p.hurt?'hurt':'shadow',[[-20,.17],[-25,.31],[-27,.5],[-27,.66],[-23,.81],[-17,.9],[15,.91],[23,.81],[27,.64],[26,.45],[23,.31],[17,.19],[11,.11],[-12,.11]]);
  layer(p.hurt?'hurtLight':'green',[[-18,.16],[-23,.31],[-24,.5],[-25,.67],[-19,.8],[-13,.87],[16,.85],[23,.72],[24,.56],[21,.35],[15,.22],[9,.12],[-11,.12]]);
  layer(p.hurt?'hurtLight':'mint',[[-17,.16],[-21,.27],[-21,.45],[-15,.55],[-9,.42],[8,.26],[17,.32],[19,.46],[16,.51],[11,.42],[0,.31],[-12,.42],[-17,.33]]);
  layer('light',[[-16,.16],[-15,.23],[-9,.22],[-5,.15],[3,.12],[-8,.11]]);
  layer('shine',[[-17,.24],[-15,.3],[-10,.25],[-12,.2]]);
  // Embedded gold-fragment core: a glassy purple seed suspended in the lower body.
  const coreY=base-Math.round(p.h*.28),coreX=cx+(back?0:side?6:0);
  P('dark',[[coreX-9,coreY],[coreX-6,coreY-7],[coreX+1,coreY-9],[coreX+8,coreY-2],[coreX+6,coreY+6],[coreX-1,coreY+9]]);
  P('gem',[[coreX-6,coreY],[coreX-4,coreY-5],[coreX+1,coreY-7],[coreX+6,coreY-1],[coreX+4,coreY+5],[coreX-1,coreY+7]]);
  P('gemLight',[[coreX-4,coreY-2],[coreX+1,coreY-5],[coreX+4,coreY-1],[coreX,coreY+1]]);
  if(!back){
    const ey=base-Math.round(p.h*.55),ex=cx+(side?14:0);
    for(const offset of side?[0]:[-10,10]){
      const x=ex+offset;
      B('ink',x-4,ey-4,9,9);B('eye',x-3,ey-1,6,4);B('ink',x+2,ey+1,2,2);
      if(p.charge||p.attack)L('ink',[x-5,ey-4],[x+4,ey-1]);
      else B('shine',x-3,ey-3,2,2);
    }
    const mx=side?ex+2:cx;B('ink',mx-5,ey+8,11,p.attack||p.charge?5:3);if(p.attack)B('shine',mx-3,ey+8,3,2);
  }else{
    const y=base-Math.round(p.h*.56);P('dark',[[cx-7,y],[cx,y-6],[cx+7,y],[cx,y+6]]);P('mint',[[cx-4,y],[cx,y-3],[cx+4,y],[cx,y+3]]);
  }
  // Crown is part of the silhouette and stays attached even in the flattened pose.
  const cy=top+5,ti=side?Math.round(p.s):0;
  const A=(c,pts)=>P(c,pts.map(([x,y])=>[cx+x+ti,cy+y]));
  A('ink',[[-18,1],[-20,-6],[-21,-13],[-12,-8],[-7,-12],[-1,-20],[6,-12],[11,-8],[20,-13],[18,-5],[18,1],[14,7],[-14,7]]);
  A('goldDark',[[-16,0],[-18,-9],[-12,-5],[-7,-8],[-1,-16],[6,-8],[11,-5],[17,-9],[16,0],[13,5],[-13,5]]);
  A('gold',[[-15,-1],[-16,-8],[-11,-4],[-6,-8],[-1,-15],[5,-8],[11,-4],[16,-8],[15,0],[11,3],[-11,3]]);
  A('goldLight',[[-15,-5],[-10,-2],[-5,-7],[-1,-14],[1,-10],[-4,-4],[-9,0],[-14,-1]]);
  A('gem',[[-4,-4],[-1,-8],[4,-4],[3,0],[-2,1]]);A('gemLight',[[-2,-4],[-1,-6],[2,-3],[-1,-1]]);
  if(p.charge){B(p.charge>2?'shine':'goldLight',cx-4,cy+2,9,3);L('shine',[cx-10,cy+1],[cx-5,cy+2]);L('shine',[cx+4,cy+2],[cx+10,cy+1]);}
}

// Stone guardian stays grounded through heavy attack. Its arm action is distinct
// from a jumping slime. Up, down and side poses share one torso anchor.
const stonePoses=Object.freeze([
  {s:-3,b:0},{s:0,b:-2},{s:3,b:0},{s:0,b:-1},
  {s:0,b:0},{s:0,b:-1},
  {s:-2,b:4,arm:'coil'},{s:0,b:-2,arm:'raise'},{s:2,b:7,arm:'strike'},{s:0,b:5,arm:'recover'},
  {s:0,b:2,charge:1,arm:'coil'},{s:0,b:1,charge:2,arm:'raise'},
  {s:0,b:0,charge:3,arm:'raise'},{s:0,b:4,charge:4,arm:'coil'},
  {s:-1,b:3,hurt:true,arm:'recover'},{s:1,b:1,hurt:true},
].map(Object.freeze));
function stoneGuardian(buf,row,col){
  const {P,B,L}=draw(buf,palettes.stone_guardian),p=stonePoses[col],back=row===1,side=row>=2;
  const d=p.b,s=p.s,rock=p.hurt?'hurt':'stone',lit=p.hurt?'hurtLight':'light';
  const poly=(c,pts)=>P(c,pts.map(([x,y])=>[x,y+d]));
  function plate(points,fill=rock){
    P('ink',points);const cx=Math.round(points.reduce((n,q)=>n+q[0],0)/points.length),cy=Math.round(points.reduce((n,q)=>n+q[1],0)/points.length);
    const inner=points.map(([x,y])=>[Math.round(x+(cx-x)*.17),Math.round(y+(cy-y)*.17)]);P(fill,inner);
    L(lit,inner[0],inner[1]);L('dark',inner.at(-1),inner.at(-2));return inner;
  }
  function foot(x,fy,hx,hy,near){
    plate([[hx-7,hy],[hx+7,hy],[x+5,fy-13],[x+7,fy-6],[x+9,fy-4],[x+9,fy],[x-8,fy],[x-9,fy-5],[x-6,fy-12]],near?rock:'dark');
    B(near?'edge':'light',x-6,fy-3,9,2);L('crack',[x-3,fy-11],[x+1,fy-7]);
  }
  const left=side?27+s:24+s,right=side?49-s:47-s;
  foot(side?left-3:left,84-(s>0?3:0),side?31:26,63+d,false);
  foot(right,84-(s<0?3:0),side?45:45,63+d,true);
  // Chest slabs and narrow waist, asymmetric weathered shoulders.
  poly('ink',[[19,42],[25,33],[45,33],[55,42],[53,56],[47,65],[41,70],[30,70],[23,64],[17,56]]);
  poly(rock,[[21,43],[27,35],[43,35],[53,43],[51,55],[46,63],[40,68],[31,68],[25,62],[19,55]]);
  poly(lit,[[22,44],[28,36],[36,37],[37,43],[30,48],[21,49]]);
  poly('dark',[[20,54],[28,57],[36,55],[49,54],[46,62],[40,67],[31,67],[25,62]]);
  poly('sand',[[25,59],[29,56],[42,56],[47,59],[44,65],[30,65]]);
  // Broken masonry seams and uneven stone chips remain visible at native scale.
  L('crack',[22,43+d],[31,46+d]);L('crack',[31,46+d],[28,51+d]);L('crack',[49,42+d],[44,45+d]);
  B('moss',19,49+d,5,4);B('mossLight',20,49+d,3,2);B('sandLight',28,59+d,4,2);B('dark',40,64+d,5,2);
  // Core/rune readable independent of shading. Back has etched rune, not a face.
  const coreX=side?43:36,cy=48+d;
  if(back){
    B('dark',coreX-10,cy-8,20,15);B('rune',coreX-1,cy-7,3,13);B('rune',coreX-7,cy-2,15,3);
    B('rune',coreX-6,cy-5,3,5);B('rune',coreX+4,cy+1,3,5);
  } else {
    P('dark',[[coreX-10,cy],[coreX-5,cy-9],[coreX+5,cy-9],[coreX+10,cy],[coreX+4,cy+9],[coreX-4,cy+9]]);
    P('sand',[[coreX-8,cy],[coreX,cy-8],[coreX+8,cy],[coreX,cy+8]]);
    P(p.charge?'core':'rune',[[coreX-5,cy],[coreX,cy-5],[coreX+5,cy],[coreX,cy+5]]);
    B(p.charge?'coreLight':'runeLight',coreX-2,cy-2,5,5);
  }
  const armPos={coil:[0,6],raise:[0,-17],strike:[13,14],recover:[4,8]};
  function arm(which,far){
    const sh=which===-1?18:54,sideShift=side?(which===-1?4:-3):0,shoulderX=sh+sideShift,shoulderY=42+d;
    const moving=(side?which===1:which===1&&!back||which===-1&&back), move=moving&&p.arm?armPos[p.arm]:[0,0];
    let fx=shoulderX+which*3+(side?move[0]:which*Math.min(move[0],5)),fy=64+d+move[1];
    fx=Math.max(11,Math.min(59,fx));fy=Math.max(18,Math.min(72,fy));
    if(p.arm==='raise'&&moving)fy=24+d-(p.charge===3?5:0);
    if(p.arm==='strike'&&moving)fy=Math.min(73,fy);
    const elbowX=Math.round((shoulderX+fx)/2)+which*2,elbowY=Math.round((shoulderY+fy)/2);
    plate([[shoulderX-7,shoulderY-5],[shoulderX+6,shoulderY-5],[elbowX+5,elbowY],[fx+5,fy],[fx-5,fy],[elbowX-6,elbowY]],far?'dark':rock);
    plate([[fx-8,fy-6],[fx+6,fy-7],[fx+9,fy-1],[fx+7,fy+6],[fx-6,fy+7],[fx-9,fy+1]],far?'dark':rock);
    if(!far){B('edge',fx-5,fy-5,8,2);B('sand',fx-5,fy+2,8,2);L('crack',[fx+3,fy-3],[fx,fy+1]);B('dark',fx+3,fy+1,3,3);B('moss',fx-5,fy-3,3,3);}
  }
  // Far hand behind the shoulder impression; near hand painted after the head.
  arm(-1,true);
  // Carved head, rectangular horns and layered brow. A rune on the back, bright eyes ahead.
  const hx=side?40:36,hy=24+d;
  P('ink',[[hx-13,hy-11],[hx-7,hy-15],[hx+6,hy-15],[hx+12,hy-10],[hx+13,hy+7],[hx+7,hy+14],[hx-7,hy+14],[hx-13,hy+7]]);
  P(rock,[[hx-11,hy-10],[hx-6,hy-13],[hx+5,hy-13],[hx+10,hy-9],[hx+11,hy+6],[hx+6,hy+12],[hx-6,hy+12],[hx-11,hy+6]]);
  P(lit,[[hx-10,hy-8],[hx-6,hy-12],[hx+4,hy-12],[hx+8,hy-8],[hx+4,hy-5],[hx-5,hy-5]]);
  B('sand',hx-9,hy+6,18,4); B('moss',hx-11,hy-11,5,7); B('mossLight',hx-10,hy-10,4,2);
  B('sandLight',hx-4,hy-11,8,3);L('crack',[hx+8,hy-9],[hx+4,hy-5]);L('crack',[hx-9,hy+4],[hx-5,hy+7]);
  if(!back){const e=side?[4]:[-5,5];for(const x of e){B('ink',hx+x-4,hy-2,8,6);B('coreLight',hx+x-3,hy-1,6,3)}B('crack',hx-4,hy+10,8,2)}
  else{B('crack',hx-6,hy-4,12,7);B('rune',hx-1,hy-5,3,10);B('rune',hx-5,hy-2,11,3)}
  // Heavier near shoulder is a stone protrusion with moss and clear plate edge.
  const sx=side?42:47;poly('ink',[[sx-6,35],[sx+9,34],[sx+14,41],[sx+10,49],[sx-6,47]]);poly(rock,[[sx-4,36],[sx+8,36],[sx+12,41],[sx+9,47],[sx-4,45]]);poly('moss',[[sx-4,36],[sx+5,35],[sx+7,38],[sx+3,42],[sx-3,41]]);B('mossLight',sx-3,37+d,5,2);
  arm(1,false);
  if(p.charge){B(back?'runeLight':'coreLight',coreX-3,cy-3,7,7);L('runeLight',[22,48+d],[27,44+d]);L('runeLight',[47,49+d],[50,46+d]);}
}

export function chapterOneBossFrame(kind,row,col){
  if(!CHAPTER_ONE_BOSSES.includes(kind)||!Number.isInteger(row)||row<0||row>=4||!Number.isInteger(col)||col<0||col>=16)throw new RangeError('boss frame outside contract');
  const f=makeBuf(BOSS_ATLAS.width,BOSS_ATLAS.height);
  (kind==='slime_king'?slimeKing:stoneGuardian)(f,row,col);
  if(row===2)mirrorFrame(f,0,0,f.w,f.h);
  return f;
}
export function chapterOneBossSheet(kind){
  const {width,height,columns,rows}=BOSS_ATLAS,out=makeBuf(width*columns,height*rows);
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++)blit(out,chapterOneBossFrame(kind,row,col),col*width,row*height);
  return out;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const dir=process.argv[2]??'public/assets/monsters';
  for(const kind of CHAPTER_ONE_BOSSES)writePng(path.join(dir,kind+'.png'),chapterOneBossSheet(kind));
}
