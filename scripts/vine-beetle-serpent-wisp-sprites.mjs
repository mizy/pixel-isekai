// Original painted creatures, not gameplay. 72×96 native cells; right is drawn
// and left mirrored. Runtime owns hitboxes, projectile, warning and damage.
// 0–3 walk, 4–5 idle, 10–13 charge, 6–9 attack (9 resolves), 14–15 hit.
import { makeBuf, blit, mirrorFrame, C, px, rect, line, ellipse, writePng } from './pixel-buffer.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const WILD_ATLAS = Object.freeze({width:72,height:96,columns:16,rows:4,footY:84});
export const WILD_TYPES = Object.freeze(['thorn_vine','shell_beetle','reed_serpent','lantern_wisp']);
export const WILD_CHARGE = Object.freeze({thorn_vine:.70,shell_beetle:.60,reed_serpent:.50,lantern_wisp:.85});
export const WILD_EYES = Object.freeze({thorn_vine:Object.freeze([240,224,120]),shell_beetle:Object.freeze([255,218,119]),reed_serpent:Object.freeze([255,230,137]),lantern_wisp:Object.freeze([159,247,242])});
const palettes = Object.freeze({
 thorn_vine:Object.freeze({ink:'27343b',shadow:'385343',wood:'74553d',bark:'9d7950',green:'5c8f4b',lime:'a7c96a',bud:'c27677',dark:'3d5d43',eye:'f0e078',hurt:'b66e77'}),
 shell_beetle:Object.freeze({ink:'242e43',shadow:'374759',shell:'375e89',edge:'679bb1',light:'aad4d0',leg:'9d7864',joint:'f3ce96',belly:'d89b6b',eye:'ffda77',hurt:'ad7485'}),
 reed_serpent:Object.freeze({ink:'263e44',shadow:'3c685c',skin:'659a7c',light:'abd09a',scale:'457c76',belly:'d8ca8d',reed:'c6a34f',leaf:'789e6a',eye:'ffe689',hurt:'bd8585'}),
 lantern_wisp:Object.freeze({ink:'2e294c',shadow:'49416f',cloth:'76649b',light:'a49ccf',trim:'63999e',mask:'4c527a',eye:'9ff7f2',metal:'a2875e',gold:'ffe4a3',ember:'df9362',hurt:'b181b5'})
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

// Grounded root legs stay at y84. The lock is rendered by the game, whereas
// the branch tension and final downward strike stay on this creature's body.
function vine(f,row,i) {
 const {P,B,E,L,tube,eyes}=painter(f,palettes.thorn_vine),v=motions[i],back=row===1,side=row>=2,
 cx=36+(side?3:0),y=42+v.b,wood=v.h?'hurt':'wood';
 const spread=v.q?10+v.q:12;
 for(const sign of [-1,1]) {
  const fx=cx+sign*(16+v.s*sign),fy=84-(v.s*sign>0?3:0);
  P('ink',[[cx+sign*6,y+25],[cx+sign*10,y+27],[fx+sign*7,fy-5],[fx+sign*7,fy],[fx-sign*5,fy],[fx-sign*6,fy-5],[cx+sign*2,y+28]]);
  P(wood,[[cx+sign*6,y+27],[cx+sign*8,y+29],[fx+sign*5,fy-4],[fx+sign*5,fy-2],[fx-sign*4,fy-2],[fx-sign*4,fy-6]]);
  L('bark',[fx-sign*2,fy-4],[fx+sign*4,fy-4]);
 }
 // winding arms arc from woody shoulders to joined angular thorn clusters
 for(const sign of [-1,1]){
  const active=!side||sign===1;
  const tipX=Math.max(7,Math.min(64,cx+sign*(active&&v.a===4?24:v.q?spread+2:23))),
    tipY=active?(v.a===4?72:v.a===3?40:v.a===2?18:v.a===1?16:v.q?26-v.q*2:51+v.s*sign):57;
  const elbow=[cx+sign*16,Math.round((y+tipY)/2)+2],tip=[tipX,tipY];
  const pts=[[cx+sign*7,y+9],elbow,tip];
  tube('ink',pts,5);tube(v.h?'hurt':'dark',pts,3);tube('green',pts,2);
  P('ink',[[tipX-sign*4,tipY+3],[tipX-sign*3,tipY-4],[tipX,tipY-8],[tipX+sign*3,tipY-2],[tipX+sign*6,tipY+1],[tipX,tipY+5]]);
  P(v.q?'lime':'green',[[tipX-sign*2,tipY+2],[tipX-sign*1,tipY-4],[tipX,tipY-5],[tipX+sign*2,tipY-1],[tipX+sign*3,tipY+1],[tipX,tipY+3]]);
  P('bark',[[elbow[0]-2,elbow[1]],[elbow[0]+sign*3,elbow[1]-7],[elbow[0]+3,elbow[1]+1]]);
 }
 P('ink',[[cx-12,y-10],[cx-8,y-18],[cx+8,y-18],[cx+13,y-9],[cx+12,y+19],[cx+8,y+31],[cx-8,y+31],[cx-13,y+16]]);
 P(wood,[[cx-10,y-9],[cx-7,y-16],[cx+7,y-16],[cx+11,y-8],[cx+10,y+18],[cx+6,y+29],[cx-6,y+29],[cx-11,y+15]]);
 P('bark',[[cx-7,y-12],[cx-2,y-15],[cx-2,y+25],[cx-6,y+27],[cx-9,y+12]]);
 L('shadow',[cx+5,y+10],[cx+4,y+25]);L('shadow',[cx-2,y+17],[cx-3,y+25]);
 E('shadow',cx-5,y+20,3,5);E('bark',cx-5,y+20,2,3);L('shadow',[cx-8,y+9],[cx-7,y+14]);
 // triangular leaf crown with red buds and a clear face below the canopy
 for(const sign of [-1,1]){
  const a=cx+sign*7;P('ink',[[a-5,y-11],[a+sign*5,y-28+(v.q?2:0)],[a+sign*9,y-18],[a+sign*7,y-10],[a,y-7]]);
  P(v.q?'lime':'green',[[a-3,y-11],[a+sign*5,y-25+(v.q?2:0)],[a+sign*7,y-18],[a+sign*5,y-11],[a,y-9]]);
  L(v.q?'green':'lime',[a,y-11],[a+sign*5,y-21]);
 }
 E('ink',cx,y-15,6,7);E('bud',cx,y-15,4,5);B('lime',cx-1,y-20,2,3);
 if(back){P('shadow',[[cx-7,y+1],[cx+6,y+1],[cx+4,y+11],[cx-3,y+17],[cx-8,y+10]]);L('bark',[cx-6,y+4],[cx+5,y+13]);}
 else{eyes(side?[cx+5]:[cx-5,cx+5],y+3);B('ink',cx-3,y+12,7,2);if(v.q)B('lime',cx-2,y+15,5,2);}
}

// Armored beetle: no front defense baked into AI. Dorsal plates close during
// charge, rear remains recognizable and the final forward slam exposes belly.
function beetle(f,row,i) {
 const {P,B,E,L,eyes}=painter(f,palettes.shell_beetle),v=motions[i],back=row===1,side=row>=2,cx=side?34:36,
 y=54+v.b,closed=!!v.q,raised=v.a===2||v.a===3,shell=v.h?'hurt':'shell',under=v.a===4;
 function leg(sign,j){const anchor=side?cx-15+j*14:cx+sign*(11+j*3),
  fx=Math.max(7,Math.min(64,side?anchor+v.s+(j===0?-7:j===2?7:0):cx+sign*(18+j*4)+v.s)),
  fy=84-j*3,hy=y+6-j*4;
  P('ink',[[anchor-4,hy],[anchor+4,hy],[fx+4,fy-5],[fx+4,fy],[fx-4,fy],[fx-5,fy-5]]);
  P('leg',[[anchor-2,hy+1],[anchor+2,hy+1],[fx+2,fy-5],[fx+2,fy-2],[fx-2,fy-2],[fx-3,fy-5]]);
  B('joint',fx-2,fy-4,4,1);
 }
 if(side){for(let j=2;j>=0;j--)leg(-1,j);}else{for(let j=2;j>=0;j--){leg(-1,j);leg(1,j);}}
 const top=y-(closed?20:raised?32:23),bottom=y+18,rx=side?25:22;
 P('ink',[[cx-rx,y-1],[cx-rx+4,top+10],[cx-9,top],[cx+9,top],[cx+rx-4,top+10],[cx+rx,y],[cx+rx-5,bottom-3],[cx+8,bottom],[cx-9,bottom],[cx-rx+5,bottom-3]]);
 P(under?'belly':shell,[[cx-rx+2,y-1],[cx-rx+6,top+10],[cx-8,top+2],[cx+8,top+2],[cx+rx-6,top+10],[cx+rx-2,y],[cx+rx-7,bottom-5],[cx+8,bottom-2],[cx-8,bottom-2],[cx-rx+7,bottom-5]]);
 const edge=closed?y+3:under?y-4:y+8;
 P(shell,[[cx-rx+4,y-2],[cx-rx+7,top+9],[cx-8,top+2],[cx+8,top+2],[cx+rx-7,top+9],[cx+rx-4,y-2],[cx+9,edge],[cx-10,edge]]);
 L('edge',[cx-rx+8,top+10],[cx-8,top+4]);L('light',[cx-7,top+4],[cx+1,top+4]);L('shadow',[cx,top+4],[cx,edge]);
 if(under){for(let k=0;k<3;k++)L('joint',[cx-11,bottom-10+k*3],[cx+10,bottom-10+k*3]);}
 else{L('edge',[cx-15,y-3],[cx-6,y+6]);L('edge',[cx+14,y-3],[cx+5,y+6]);
  L('shadow',[cx-rx+6,top+14],[cx-5,y]);L('edge',[cx-rx+7,top+12],[cx-5,y-2]);
  L('shadow',[cx+rx-6,top+14],[cx+5,y]);L('edge',[cx+rx-7,top+12],[cx+5,y-2]);
  if(closed){L('light',[cx-7,y+2],[cx-2,y+3]);L('light',[cx+2,y+3],[cx+7,y+2]);}}
 if(back){P('shadow',[[cx-10,edge-3],[cx,edge+1],[cx+10,edge-3],[cx+7,bottom-4],[cx-7,bottom-4]]);L('light',[cx-5,edge+1],[cx+5,edge+1]);}
 else {
  const hx=side?cx+16:cx,hy=side?y-(raised?11:4):y+(closed?-2:raised?-5:8);
  P('ink',[[hx-11,hy-9],[hx-5,hy-14],[hx+5,hy-14],[hx+11,hy-8],[hx+12,hy+6],[hx+5,hy+10],[hx-5,hy+10],[hx-12,hy+6]]);
  P(shell,[[hx-9,hy-8],[hx-4,hy-12],[hx+4,hy-12],[hx+9,hy-7],[hx+10,hy+5],[hx+4,hy+8],[hx-4,hy+8],[hx-10,hy+5]]);
  const hx2=side?hx+3:hx;eyes(side?[hx2]:[hx2-5,hx2+5],hy+1);
  // Single hooked horn, not another crab’s two open pincers.
  if(side)P('light',[[hx+5,hy-5],[Math.min(68,hx+16),hy-12],[Math.min(67,hx+14),hy-5],[hx+8,hy+2]]);
  else P('light',[[hx-4,hy-7],[hx,hy-21],[hx+4,hy-9],[hx+2,hy-3],[hx-2,hy-3]]);
 }
 if(side)leg(1,0);
}

// Coil remains anchored at y84 even as head moves forward. The body is one
// joined S with three bends, no disconnected hit effect.
function serpent(f,row,i){
 const {P,B,E,L,tube,eyes}=painter(f,palettes.reed_serpent),v=motions[i],back=row===1,side=row>=2,
 skin=v.h?'hurt':'skin';
 const headX=side?Math.min(59,43+(v.q?-v.q*2:v.a?[-1,2,7,16][v.a-1]:v.s)):36+(v.q?0:v.s/2|0),
 headY=side?48+v.b+(v.a===4?5:0):back?(v.a===4?30:v.a===3?34:Math.max(30,35+v.b)):40+v.b+(v.a===4?12:0),
 tail=[13+(side?0:2),78], lower=[25,77], middle=[43-v.s,68], upper=[24+v.s,56], neck=[side?headX-10:headX,headY+9];
 const pts=[tail,lower,middle,upper,neck,[headX,headY]];
 tube('ink',pts,6);tube(skin,pts,4);tube('scale',[lower,middle,upper,neck],2);
 // flat tail-tip at the fixed virtual contact; highlight individual scales
 P('ink',[[12,73],[20,77],[21,82],[18,84],[9,84],[9,80]]);
 P(skin,[[13,75],[18,78],[19,81],[17,82],[11,82],[11,80]]);
 for(const [x,y] of [lower,middle,upper]){B('light',x-2,y-3,4,2);B('shadow',x+1,y+1,2,2);}
 for(const [a,b] of [[lower,middle],[middle,upper],[upper,neck]]){const x=Math.round((a[0]+b[0])/2),y=Math.round((a[1]+b[1])/2);B('light',x-2,y-2,3,1);B('shadow',x+1,y+1,2,2);}
 E('ink',headX,headY,10,12);E(skin,headX,headY,8,10);
 if(back){E('scale',headX,headY-4,5,5);L('light',[headX-4,headY+1],[headX+4,headY-3]);}
 else{const ex=side?headX+2:headX;eyes(side?[ex]:[ex-4,ex+4],headY-2);
  P('belly',[[headX-6,headY+3],[headX+6,headY+3],[headX+7,headY+7],[headX,headY+9],[headX-6,headY+6]]);
  if(v.a){B('ink',side?headX+2:headX-3,headY+5,5,2);if(v.a===4)B('belly',side?headX+6:headX+2,headY+4,2,2);}
 }
 // herbal reed fin: thin dark stem and golden cattail-like crown.
 const rX=side?headX-3:headX;
 L('ink',[rX,headY-8],[rX-2,headY-24]);L('reed',[rX,headY-9],[rX-1,headY-22]);
 E('reed',rX-2,headY-22,3,5);P('leaf',[[rX,headY-12],[rX+7,headY-19],[rX+5,headY-12],[rX,headY-9]]);
}

// The wisp hovers above ground projection y84. Light stays physically inside
// the held lantern (frame 9 release pose); projectile is a separate actor.
function wisp(f,row,i){
 const {P,B,E,L,tube,eyes}=painter(f,palettes.lantern_wisp),v=motions[i],back=row===1,side=row>=2,cx=side?38:34,
 y=43+v.b,cloth=v.h?'hurt':'cloth',s=v.s;
 const tip=68+v.b+(v.a===4?-2:0);
 P('ink',[[cx-12,y-9],[cx+12,y-9],[cx+16,y+7],[cx+13,tip-9],[cx+7,tip-3],[cx+5,tip+5],[cx-1,tip],[cx-7,tip+3],[cx-13+s,tip-2],[cx-17,y+12]]);
 P(cloth,[[cx-10,y-8],[cx+10,y-8],[cx+14,y+7],[cx+11,tip-9],[cx+5,tip-3],[cx+4,tip+2],[cx-1,tip-2],[cx-7,tip],[cx-11+s,tip-3],[cx-15,y+12]]);
 P('shadow',[[cx+4,y+6],[cx+12,y+7],[cx+9,tip-8],[cx+4,tip-3],[cx-1,tip-4],[cx-4,y+13]]);
 L('light',[cx-9,y+5],[cx-8+s,tip-5]);L('trim',[cx-8,y+14],[cx+7,y+13]);
 L('trim',[cx-7,tip-8],[cx-3,tip-5]);L('shadow',[cx+3,tip-8],[cx+5,y+17]);
 P('trim',[[cx-4,y+17],[cx-1,y+14],[cx+2,y+17],[cx-1,y+20]]); B('light',cx-1,y+16,1,2);
 // pointed hood, ragged hem, hollow mask / stitched rear
 P('ink',[[cx-16,y-6],[cx-13,y-23],[cx-3,y-31],[cx+5,y-27],[cx+12,y-15],[cx+16,y-3],[cx+8,y+5],[cx-9,y+5]]);
 P(cloth,[[cx-14,y-6],[cx-11,y-22],[cx-3,y-28],[cx+3,y-25],[cx+10,y-14],[cx+14,y-4],[cx+7,y+3],[cx-8,y+3]]);
 L('light',[cx-10,y-21],[cx-3,y-26]);
 if(back){L('shadow',[cx-2,y-23],[cx-2,y-2]);L('trim',[cx-8,y-1],[cx+8,y-1]);}
 else{E('mask',cx,y-7,10,10);E('ink',cx,y-7,8,8);eyes(side?[cx+4]:[cx-4,cx+4],y-8);B('trim',cx-2,y-1,4,1);}
 const sign=side?1:back?-1:1, lx=Math.max(10,Math.min(61,cx+sign*(v.a===4?23:v.q?17+v.q:20))),
 ly=y+(v.q?1-v.q*3:v.a===3?-10:v.a===4?4:10);
 tube('ink',[[cx+sign*8,y+7],[cx+sign*13,y+9],[lx,ly-9]],5);tube('shadow',[[cx+sign*8,y+7],[cx+sign*13,y+9],[lx,ly-9]],3);
 // opaque frame + warm glass; brightening confined to glass.
 P('ink',[[lx-7,ly-7],[lx-4,ly-12],[lx+4,ly-12],[lx+7,ly-7],[lx+8,ly+7],[lx+4,ly+11],[lx-4,ly+11],[lx-8,ly+7]]);
 B('metal',lx-4,ly-10,8,3);B('metal',lx-6,ly-6,12,14);
 B(v.q||(v.a&&v.a<4)?'gold':'ember',lx-4,ly-4,8,10);B(v.a===4?'ember':'gold',lx-1,ly-3,3,7);
 B('metal',lx-6,ly+7,12,2);L('light',[lx-4,ly-5],[lx-4,ly+4]);
}

const renderers=Object.freeze({thorn_vine:vine,shell_beetle:beetle,reed_serpent:serpent,lantern_wisp:wisp});
export function secondWildFrame(kind,row,col){
 if(!WILD_TYPES.includes(kind)||!Number.isInteger(row)||row<0||row>=4||!Number.isInteger(col)||col<0||col>=16)throw new RangeError('creature frame outside atlas');
 const f=makeBuf(72,96);renderers[kind](f,row,col);if(row===2)mirrorFrame(f,0,0,72,96);return f;
}
export function secondWildSheet(kind){const out=makeBuf(1152,384);for(let r=0;r<4;r++)for(let c=0;c<16;c++)blit(out,secondWildFrame(kind,r,c),c*72,r*96);return out;}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){const dir=process.argv[2]??'public/assets/monsters';for(const k of WILD_TYPES)writePng(path.join(dir,k+'.png'),secondWildSheet(k));}
