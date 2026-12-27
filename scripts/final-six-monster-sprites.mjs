// Six final ordinary creature atlases. Motion art only — no damage, hit area,
// projectiles, movement or runtime state. 0–3 walk, 4–5 idle, 10–13 charge,
// 6–9 strike, 14–15 hit; right drawn and left mirrored.
import { makeBuf, blit, mirrorFrame, C, px, rect, line, ellipse, writePng } from './pixel-buffer.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
export const FINAL_ATLAS=Object.freeze({width:72,height:96,columns:16,rows:4,footY:84});
export const FINAL_TYPES=Object.freeze(['ink_moth','brush_imp','thread_soldier','chroma_leech','broken_mask','hourglass']);
export const FINAL_CHARGE=Object.freeze({ink_moth:.60,brush_imp:.50,thread_soldier:.70,chroma_leech:.55,broken_mask:.75,hourglass:.90});
export const FINAL_EYES=Object.freeze({ink_moth:Object.freeze([242,210,137]),brush_imp:Object.freeze([248,219,151]),thread_soldier:Object.freeze([163,238,220]),chroma_leech:Object.freeze([250,223,123]),broken_mask:Object.freeze([121,224,217]),hourglass:Object.freeze([105,232,222])});
const palettes=Object.freeze({
 ink_moth:Object.freeze({ink:'29273e',deep:'494367',wing:'665883',rim:'a485a6',spot:'c8787e',light:'dbc8a2',body:'57657b',eye:'f2d289',hurt:'bc798c'}),
 brush_imp:Object.freeze({ink:'303447',deep:'374e5c',body:'537a83',light:'9bc3be',ear:'ca829b',wood:'b78a60',metal:'d5bd89',bristle:'383b60',paint:'d38b9e',eye:'f8db97',hurt:'bd758c'}),
 thread_soldier:Object.freeze({ink:'2d3547',deep:'3f5461',body:'557784',light:'92b7b9',metal:'aeb8ad',thread:'e4d2a3',shield:'788e97',rune:'67b4a9',eye:'a3eedc',hurt:'ba8294'}),
 chroma_leech:Object.freeze({ink:'303648',deep:'475568',body:'648f8a',light:'9dc5ad',ochre:'d0b273',rose:'d894a0',mouth:'745a75',belly:'d9d2a2',eye:'fadf7b',hurt:'bd8099'}),
 broken_mask:Object.freeze({ink:'342c49',deep:'55466c',ghost:'76618a',light:'b39cbf',mask:'d4c7b4',shadow:'998b9f',crack:'644a73',rune:'83a9ab',eye:'79e0d9',hurt:'c18b98'}),
 hourglass:Object.freeze({ink:'383245',deep:'62536b',metal:'b38e5e',light:'ead1a0',glass:'85aaa9',shade:'68818f',sand:'dfb578',sandLight:'f5d4a0',eye:'69e8de',hurt:'be8394'})
});
const motions=Object.freeze([
 {s:-4,b:0},{s:0,b:-2},{s:4,b:0},{s:0,b:1},
 {s:0,b:0},{s:1,b:-1},{s:-2,b:4,a:1},{s:-4,b:-3,a:2},{s:4,b:-5,a:3},{s:3,b:4,a:4},
 {s:0,b:1,q:1},{s:-1,b:3,q:2},{s:-2,b:5,q:3},{s:-3,b:6,q:4},{s:-2,b:2,h:true},{s:1,b:1,h:true}
].map(Object.freeze));

function painter(f,palette) {
 const cs=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,C(v)]));
 const B=(c,x,y,w,h)=>rect(f,x,y,w,h,cs[c]), E=(c,x,y,rx,ry)=>ellipse(f,x,y,rx,ry,cs[c]), L=(c,a,b)=>line(f,...a,...b,cs[c]);
 function P(c,pts) {
  for(let y=Math.min(...pts.map(a=>a[1]));y<=Math.max(...pts.map(a=>a[1]));y++){
   const xx=[];for(let j=0;j<pts.length;j++){const[a,b]=pts[j],[d,e]=pts[(j+1)%pts.length];if((b>y)!==(e>y))xx.push(a+(d-a)*(y-b)/(e-b));}
   xx.sort((a,b)=>a-b);for(let j=0;j+1<xx.length;j+=2)for(let x=Math.ceil(xx[j]);x<=Math.floor(xx[j+1]);x++)px(f,x,y,cs[c]);
  }
  for(let j=0;j<pts.length;j++)L(c,pts[j],pts[(j+1)%pts.length]);
 }
 // Integer-radius tube used for flexible connected branches and the snake
 // spine, not detached particles or combat-range shapes.
 function tube(c,pts,r){for(let j=0;j<pts.length-1;j++){const [x,y]=pts[j],[a,b]=pts[j+1],n=Math.max(Math.abs(a-x),Math.abs(b-y),1);for(let k=0;k<=n;k++)E(c,Math.round(x+(a-x)*k/n),Math.round(y+(b-y)*k/n),r,r);}}
 function eyes(xs,y){for(const x of xs){B('ink',x-3,y-3,7,7);B('eye',x-2,y-2,5,4);}}
 return {P,B,E,L,tube,eyes};
}

// Velvet moth: round layered wing lobes and ink eyespots rather than bat fingers.
function moth(f,row,i){
 const {P,B,E,L,tube,eyes}=painter(f,palettes.ink_moth),v=motions[i],back=row===1,side=row>=2,cx=36,y=44+v.b;
 for(const sign of [-1,1]){
  const spread=v.q?15-v.q:v.a===4?29:v.a?18+v.a:24+Math.abs(v.s),
   tip=cx+sign*(spread-(side&&sign===-1?5:0)),top=y-17-(v.q?3:v.s*sign),
   bot=y+20+(v.a===4?1:0);
  P('ink',[[cx+sign*5,y-8],[cx+sign*10,top-5],[tip-sign*4,top-2],[tip,top+5],[tip,top+19],[tip-sign*7,y+12],[tip-sign*2,y+18],[tip-sign*7,bot],[cx+sign*13,bot+4],[cx+sign*4,y+12]]);
  P(v.h?'hurt':'wing',[[cx+sign*6,y-8],[cx+sign*11,top-3],[tip-sign*5,top],[tip-sign*2,top+5],[tip-sign*2,top+18],[tip-sign*9,y+12],[tip-sign*4,y+18],[tip-sign*8,bot-2],[cx+sign*13,bot+2],[cx+sign*6,y+11]]);
  const sx=tip-sign*7,sy=top+10;E('deep',sx,sy,6,7);E(v.q?'light':'spot',sx,sy,4,5);E('light',sx-sign*1,sy-1,2,2);
  E('deep',cx+sign*15,y+14,4,5);E('rim',cx+sign*15,y+14,2,3);
  L('rim',[cx+sign*6,y-5],[tip-sign*5,top+2]);L('deep',[cx+sign*8,y+6],[cx+sign*16,bot-2]);
 }
 P('ink',[[cx-8,y-15],[cx+8,y-15],[cx+10,y+9],[cx+5,y+22],[cx-5,y+22],[cx-10,y+9]]);
 P(v.h?'hurt':'body',[[cx-6,y-13],[cx+6,y-13],[cx+8,y+8],[cx+3,y+20],[cx-3,y+20],[cx-8,y+8]]);
 for(let j=0;j<3;j++){B('deep',cx-5,y+5+j*4,10,2);B('rim',cx-4,y+5+j*4,3,1);}
 E('ink',cx,y-12,9,8);E('body',cx,y-12,7,6);
 for(const sign of [-1,1]){tube('ink',[[cx+sign*5,y-17],[cx+sign*9,y-25],[cx+sign*13,y-28]],2);E('rim',cx+sign*13,y-28,2,3);}
 if(back){B('deep',cx-4,y-15,8,5);L('rim',[cx-3,y-13],[cx+3,y-10]);}
 else eyes(side?[cx+3]:[cx-4,cx+4],y-12);
}

// Short ink child with a long, unmistakable wooden brush tail. Actual paint
// stroke and safe close range are runtime attack geometry.
function imp(f,row,i){
 const {P,B,E,L,tube,eyes}=painter(f,palettes.brush_imp),v=motions[i],back=row===1,side=row>=2,cx=side?38:36,y=52+v.b;
 for(const sign of [-1,1]){
  const x=cx+sign*10+v.s,foot=84-(v.s*sign>0?3:0);
  tube('ink',[[cx+sign*6,y+12],[x,foot-6]],5);tube('body',[[cx+sign*6,y+12],[x,foot-6]],3);
  B('ink',x-5,foot-3,10,4);B('light',x-4,foot-3,8,2);
 }
 let tx,ty;
 if(side){tx=v.a===4?61:v.a===3?53:v.q?17+v.q*2:15+v.s;ty=v.a===4?71:v.q?37-v.q:y+10;}
 else {tx=cx+(v.a===4?24:v.q?-15-v.q:back?16:-17);ty=back?(v.a===4?38:y-6):(v.a===4?75:v.q?35:y+10);}
 tx=Math.max(12,Math.min(61,tx));ty=Math.max(21,Math.min(74,ty));
 const root=[cx+(side?-12:0),y+8],mid=[(root[0]+tx)/2|0,Math.min(76,(root[1]+ty)/2+8)|0];
 tube('ink',[root,mid,[tx,ty]],5);tube('wood',[root,mid,[tx,ty]],3);
 E('ink',tx,ty,6,8);E('metal',tx,ty+1,4,5);
 P('ink',[[tx-7,ty-8],[tx+7,ty-8],[tx+5,ty-17],[tx,ty-22],[tx-5,ty-17]]);
 P(v.q||v.a===4?'paint':'bristle',[[tx-5,ty-8],[tx+5,ty-8],[tx+3,ty-17],[tx,ty-19],[tx-3,ty-17]]);
 B('light',tx-3,ty-9,6,2);
 P('ink',[[cx-15,y-12],[cx+15,y-12],[cx+18,y+6],[cx+12,y+22],[cx-12,y+22],[cx-18,y+6]]);
 P(v.h?'hurt':'body',[[cx-13,y-11],[cx+13,y-11],[cx+16,y+6],[cx+10,y+20],[cx-10,y+20],[cx-16,y+6]]);
 P('light',[[cx-12,y+5],[cx-5,y+2],[cx+7,y+4],[cx+10,y+12],[cx+4,y+18],[cx-5,y+17]]);
 P('ink',[[cx-13,y-11],[cx-13,y-27],[cx-4,y-20],[cx+4,y-20],[cx+13,y-27],[cx+13,y-10],[cx+10,y+2],[cx-10,y+2]]);
 P(v.h?'hurt':'body',[[cx-11,y-11],[cx-11,y-24],[cx-4,y-18],[cx+4,y-18],[cx+11,y-24],[cx+11,y-10],[cx+8,y],[cx-8,y]]);
 P('ear',[[cx-10,y-22],[cx-6,y-17],[cx-10,y-15]]);P('ear',[[cx+10,y-22],[cx+6,y-17],[cx+10,y-15]]);
 if(back){L('deep',[cx-6,y-12],[cx+6,y-5]);B('light',cx-3,y-17,6,2);}
 else{eyes(side?[cx+5]:[cx-5,cx+5],y-10);B('deep',cx-2,y-2,5,2);}
}

// A light thread-bound round shield on a short, stitched soldier. Unlike the
// wooden puppet, its broad shield and helmet are visible in all orientations.
function soldier(f,row,i){
 const {P,B,E,L,tube,eyes}=painter(f,palettes.thread_soldier),v=motions[i],back=row===1,side=row>=2,cx=36,y=42+v.b;
 for(const sign of [-1,1]){
  const x=cx+sign*10+v.s*sign,foot=84-(v.s*sign>0?3:0);
  tube('ink',[[cx+sign*7,y+26],[x,foot-6]],5);tube('body',[[cx+sign*7,y+26],[x,foot-6]],3);
  B('ink',x-5,foot-3,10,4);B('metal',x-4,foot-3,8,2);
 }
 P('ink',[[cx-13,y-2],[cx+13,y-2],[cx+11,y+23],[cx+7,y+31],[cx-7,y+31],[cx-11,y+23]]);
 P(v.h?'hurt':'body',[[cx-11,y],[cx+11,y],[cx+9,y+22],[cx+5,y+29],[cx-5,y+29],[cx-9,y+22]]);
 B('deep',cx-8,y+19,16,5);L('thread',[cx-8,y+3],[cx+6,y+16]);L('thread',[cx+8,y+3],[cx-6,y+16]);
 P('ink',[[cx-12,y-10],[cx-8,y-23],[cx+8,y-23],[cx+12,y-10],[cx+10,y+4],[cx-10,y+4]]);
 P('metal',[[cx-10,y-10],[cx-6,y-21],[cx+6,y-21],[cx+10,y-10],[cx+8,y+2],[cx-8,y+2]]);
 P('deep',[[cx-9,y-10],[cx+9,y-10],[cx+8,y],[cx-8,y]]);
 L('light',[cx-7,y-19],[cx+6,y-19]);B('thread',cx-1,y-22,3,10);
 if(back){B('body',cx-6,y-9,12,8);L('thread',[cx-5,y-3],[cx+5,y-8]);}
 else eyes(side?[cx+4]:[cx-5,cx+5],y-6);
 const sx=side?cx+(v.a===4?22:v.q?15+v.q:16):back?cx-12:cx,sy=y+(back?13:v.a===4?22:v.q?13:20);
 const rx=back?9:side?10:13;
 tube('ink',[[cx+(side?9:-5),y+9],[sx,sy]],5);tube('body',[[cx+(side?9:-5),y+9],[sx,sy]],3);
 P('ink',[[sx-rx,sy-9],[sx,sy-14],[sx+rx,sy-9],[sx+rx+1,sy+3],[sx+7,sy+11],[sx,sy+15],[sx-8,sy+11],[sx-rx-1,sy+3]]);
 P(v.a===4?'deep':'shield',[[sx-rx+2,sy-8],[sx,sy-12],[sx+rx-2,sy-8],[sx+rx-1,sy+2],[sx+6,sy+9],[sx,sy+13],[sx-6,sy+9],[sx-rx+1,sy+2]]);
 // The impact breaks the shield threads into three still-held panels.
 if(v.a===4){for(const s of [-1,1]){B('metal',sx+s*5-3,sy-7,6,13);L('rune',[sx+s*6,sy-6],[sx+s*6,sy+7]);}B('thread',sx-2,sy+1,4,9);}
 else {B(v.q?'rune':'metal',sx-2,sy-10,4,21);B('thread',sx-rx+3,sy-2,rx*2-6,3);L('thread',[sx-rx+4,sy-7],[sx+rx-4,sy+7]);}
}

// Ground leech: low segmented crawl, round annular sucker at its front. Tail
// rests at y84 while the segmented body contracts and extends; no hit effect.
function leech(f,row,i){
 const {P,B,E,L,tube,eyes}=painter(f,palettes.chroma_leech),v=motions[i],back=row===1,side=row>=2,cx=36;
 let pts;
 if(side){const lead=v.a===4?59:v.q?45-v.q*2:50+(v.a?v.a:Math.floor(v.s/2));pts=[[14,77],[24,Math.min(77,73-v.b)],[35,67+v.b],[Math.round((35+lead)/2),65+v.b],[lead,61+v.b]];}
 else if(back){const lead=v.a===4?31:v.q?44+v.q:39+v.b;pts=[[cx,77],[cx-9+v.s,68-v.b],[cx+7-v.s,58+v.b],[cx,lead+9],[cx+Math.trunc(v.s/2),lead]];}
 else {const lead=v.a===4?72:v.q?53-v.q:59+v.b;pts=[[20,77],[24+v.s,64],[40-v.s,49+v.b],[47+v.s,57+v.b],[cx+4+Math.trunc(v.s/2),lead]];}
 tube('ink',pts,7);tube(v.h?'hurt':'body',pts,5);
 for(let j=0;j<pts.length-1;j++){const [x,y]=pts[j];E('deep',x,y,7,6);E(j%2?'ochre':'rose',x,y-1,5,4);B('light',x-2,y-4,4,2);}
 const [hx,hy]=pts.at(-1);E('ink',hx,hy,10,10);E('belly',hx,hy,8,8);E('mouth',hx,hy,5,5);E('deep',hx,hy,3,3);
 // Back direction lacks the face; its upper ring is a band of pigment.
 if(back){E('body',hx,hy,7,7);L('light',[hx-4,hy-2],[hx+4,hy+2]);}
 else{eyes(side?[hx+1]:[hx-4,hx+4],hy-5);E('mouth',hx+(side?3:0),hy+3,3,2);}
 const [tx,ty]=pts[0];P('ink',[[tx-6,ty-4],[tx+5,ty-4],[tx+7,ty+4],[tx+3,84],[tx-6,84],[tx-8,ty+2]]);
 P(v.h?'hurt':'body',[[tx-4,ty-3],[tx+4,ty-3],[tx+5,ty+3],[tx+2,82],[tx-5,82],[tx-6,ty+1]]);
 B('light',tx-3,ty-2,5,1);
}

// Split porcelain mask orbiting a tapered ink comet. The three moving shards
// drawn on its face are retained pieces; released projectiles live in engine.
function mask(f,row,i){
 const {P,B,E,L,tube,eyes}=painter(f,palettes.broken_mask),v=motions[i],back=row===1,side=row>=2,cx=36,y=43+v.b;
 P('ink',[[cx-14,y-3],[cx+14,y-3],[cx+15,y+16],[cx+6,y+26],[cx-3,y+34],[cx-2,y+24],[cx-12+v.s,y+27],[cx-16,y+14]]);
 P(v.h?'hurt':'ghost',[[cx-12,y-2],[cx+12,y-2],[cx+13,y+15],[cx+4,y+25],[cx-1,y+30],[cx-1,y+20],[cx-10+v.s,y+24],[cx-14,y+14]]);
 P('deep',[[cx-9,y+4],[cx+8,y+2],[cx+10,y+14],[cx+1,y+22],[cx-7,y+18]]);
 L('light',[cx-9,y+8],[cx-10+v.s,y+20]);L('light',[cx+8,y+9],[cx+3,y+17]);
 const d=v.a===4?8:v.q?v.q:v.a?Math.min(5,v.a):0;
 for(const sign of [-1,1]) {
   const x=cx+sign*(7+d),yy=y-7+(sign===1?2:-2);
   tube('ink',[[cx+sign*8,y+10],[x,yy]],3);tube('deep',[[cx+sign*8,y+10],[x,yy]],1);
   P('ink',[[x-sign*7,yy-18],[x+sign*7,yy-14],[x+sign*10,yy],[x+sign*7,yy+12],[x-sign*3,yy+8],[x-sign*1,yy-1]]);
   P(v.h?'hurt':'mask',[[x-sign*5,yy-16],[x+sign*5,yy-12],[x+sign*8,yy],[x+sign*5,yy+10],[x-sign*1,yy+6],[x-sign*0,yy-1]]);
   P('shadow',[[x+sign*2,yy-12],[x+sign*7,yy],[x+sign*5,yy+10],[x+sign*2,yy+6]]);
   L('crack',[x-sign*2,yy-8],[x+sign*4,yy-4]);L('crack',[x+sign*4,yy-4],[x+sign*1,yy+2]);
   if(!back&&(!side||sign===1))eyes([x+sign*1],yy-1);
 }
 // Third shard visible below split face at impact, still attached to ghost.
 const cy=y+12+(v.a===4?4:0);
 P('ink',[[cx-8,cy-5],[cx+7,cy-5],[cx+6,cy+4],[cx,cy+13],[cx-6,cy+5]]);
 P('mask',[[cx-6,cy-4],[cx+5,cy-4],[cx+4,cy+3],[cx,cy+10],[cx-4,cy+4]]);
 if(back){B('rune',cx-3,cy,6,3);L('crack',[cx-4,cy+4],[cx+4,cy+3]);}
 else B('crack',cx-2,cy+2,4,2);
}

// Inverted hourglass: unequal top/bottom caps and sand relocate across a
// pinched throat. Its hollow ring attack is not drawn onto the atlas.
function hourglass(f,row,i){
 const {P,B,E,L,eyes}=painter(f,palettes.hourglass),v=motions[i],back=row===1,side=row>=2,cx=36,y=46+v.b;
 const flipped=!!(v.q&&v.q>=3||v.a);
 const tilt=v.q===2?8:v.a===2?-7:v.s;
 const topY=y-24,bottomY=Math.min(72,v.a===4?y+19:y+26);
 const topX=cx+tilt,bottomX=cx-tilt;
 const topW=side?15:18,botW=side?13:16;
 // Hovering base and short traces, nothing separate from the vessel.
 P('ink',[[bottomX-7,bottomY],[bottomX+7,bottomY],[bottomX+4,bottomY+7],[bottomX,bottomY+10],[bottomX-4,bottomY+7]]);
 P('shade',[[bottomX-5,bottomY],[bottomX+5,bottomY],[bottomX+2,bottomY+6],[bottomX,bottomY+8],[bottomX-2,bottomY+6]]);
 P('ink',[[topX-topW,topY],[topX+topW,topY],[topX+topW-2,topY+9],[cx+5,y],[bottomX+botW,bottomY-9],[bottomX+botW,bottomY],[bottomX-botW,bottomY],[bottomX-botW,bottomY-9],[cx-5,y],[topX-topW+2,topY+9]]);
 P(v.h?'hurt':'glass',[[topX-topW+3,topY+3],[topX+topW-3,topY+3],[topX+topW-4,topY+8],[cx+3,y],[bottomX+botW-3,bottomY-8],[bottomX+botW-3,bottomY-3],[bottomX-botW+3,bottomY-3],[bottomX-botW+3,bottomY-8],[cx-3,y],[topX-topW+4,topY+8]]);
 L('light',[topX-topW+6,topY+5],[cx-2,y-3]);L('shade',[cx+2,y+2],[bottomX+botW-5,bottomY-5]);
 const sandY=flipped?topY+8:bottomY-5;
 if(flipped){P('sand',[[topX-topW+5,topY+4],[topX+topW-5,topY+4],[topX+topW-7,sandY],[cx+2,y-2],[cx-2,y-2],[topX-topW+7,sandY]]);L('sandLight',[topX-topW+6,topY+5],[topX+topW-6,topY+5]);}
 else {P('sand',[[bottomX-botW+5,bottomY-4],[bottomX+botW-5,bottomY-4],[bottomX+botW-6,sandY-3],[cx,y+5],[bottomX-botW+6,sandY-3]]);L('sandLight',[bottomX-botW+5,bottomY-5],[bottomX+botW-5,bottomY-5]);}
 B('sandLight',cx-1,y-3,2,8);
 // Asymmetric cap detail travels from the top to the bottom when inverted.
 function cap(x,yy,w,marked){B('ink',x-w-1,yy-3,2*w+3,7);B('metal',x-w,yy-2,2*w+1,5);B('light',x-w+1,yy-2,2*w-1,1);if(marked)B('deep',x-4,yy-2,8,4);}
 cap(topX,topY,topW,!flipped);cap(bottomX,bottomY,botW,flipped);
 if(back){B('deep',topX-4,topY-1,8,3);L('light',[bottomX-5,bottomY-1],[bottomX+5,bottomY-1]);}
 else eyes(side?[topX+4]:[topX-5,topX+5],topY+6);
}

const renderers=Object.freeze({ink_moth:moth,brush_imp:imp,thread_soldier:soldier,chroma_leech:leech,broken_mask:mask,hourglass});
export function finalWildFrame(kind,row,col){
 if(!FINAL_TYPES.includes(kind)||!Number.isInteger(row)||row<0||row>=4||!Number.isInteger(col)||col<0||col>=16)throw new RangeError('creature frame outside atlas');
 const f=makeBuf(72,96);renderers[kind](f,row,col);if(row===2)mirrorFrame(f,0,0,72,96);return f;
}
export function finalWildSheet(kind){const out=makeBuf(1152,384);for(let r=0;r<4;r++)for(let c=0;c<16;c++)blit(out,finalWildFrame(kind,r,c),c*72,r*96);return out;}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){const dir=process.argv[2]??'public/assets/monsters';for(const k of FINAL_TYPES)writePng(path.join(dir,k+'.png'),finalWildSheet(k));}
