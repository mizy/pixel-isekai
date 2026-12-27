// Original sprites only; runtime owns every collision, projectile, lock and damage.
// 0–3 locomotion, 4–5 idle, 10–13 charge, 6–9 strike (9 resolves), 14–15 hit.
// Right is drawn, left mirrored; y84 is ground or hovering projection.
import { makeBuf, blit, mirrorFrame, C, px, rect, line, ellipse, writePng } from './pixel-buffer.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
export const RUIN_ATLAS=Object.freeze({width:72,height:96,columns:16,rows:4,footY:84});
export const RUIN_TYPES=Object.freeze(['ruin_acolyte','cave_scorpion','paper_crane','joint_puppet']);
export const RUIN_CHARGE=Object.freeze({ruin_acolyte:.65,cave_scorpion:.55,paper_crane:.45,joint_puppet:.80});
export const RUIN_EYES=Object.freeze({ruin_acolyte:Object.freeze([155,240,219]),cave_scorpion:Object.freeze([249,194,104]),paper_crane:Object.freeze([52,99,116]),joint_puppet:Object.freeze([244,213,142])});
const palettes=Object.freeze({
 ruin_acolyte:Object.freeze({ink:'273040',deep:'454b62',stone:'697787',facet:'9aa8ae',edge:'d4d6ca',rune:'598f98',eye:'9bf0db',core:'e3dbab',hurt:'b18094'}),
 cave_scorpion:Object.freeze({ink:'2b263c',deep:'4b3a59',shell:'705071',rim:'b07b75',armor:'856483',claw:'bd946b',stinger:'ddcba3',eye:'f9c268',hurt:'bd7b91'}),
 paper_crane:Object.freeze({ink:'445563',shadow:'91a4a8',paper:'e1ded0',white:'fff4df',blue:'73a6aa',crease:'a9bec0',eye:'346374',beak:'d2a06b',hurt:'c79a99'}),
 joint_puppet:Object.freeze({ink:'3c3041',dark:'6b4e48',wood:'ad8062',light:'d0aa7c',metal:'766f83',cloth:'837a92',eye:'f4d58e',crack:'524b58',hurt:'bf7d83'})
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

// Compact hovering stone oracle: angular mask and two orbiting clusters.
// Crystal tendons keep clusters attached to silhouette; launched stones and
// their safe gap are supplied by the runtime, not baked into the atlas.
function acolyte(f,row,i) {
 const {P,B,E,L,tube,eyes}=painter(f,palettes.ruin_acolyte),v=motions[i],back=row===1,side=row>=2,
 cx=36+(side?2:0),y=43+v.b,stone=v.h?'hurt':'stone';
 function rock(x,y,r,bright){
   P('ink',[[x-r,y-2],[x-r+3,y-r],[x+2,y-r-1],[x+r,y-3],[x+r-1,y+4],[x+3,y+r],[x-r+2,y+r-2]]);
   P(stone,[[x-r+2,y-2],[x-r+4,y-r+2],[x+2,y-r+1],[x+r-2,y-2],[x+r-3,y+3],[x+2,y+r-2],[x-r+4,y+r-3]]);
   P(bright?'rune':'facet',[[x-r+4,y-2],[x-r+4,y-r+3],[x+2,y-r+1],[x+r-3,y-2],[x+1,y+2]]);
   L('deep',[x-2,y+1],[x+1,y+r-4]);B(bright?'core':'edge',x-3,y-4,4,2);
 }
 for(const sign of [-1,1]){
   const active=!side||sign===1;
   const spread=active?(v.q?18+v.q*2:v.a===4?26:v.a?20+v.a:18):15;
   const rx=Math.max(13,Math.min(59,cx+sign*spread)),ry=y+(active?(v.q?-4-v.q*2:v.a===4?13:v.a===3?0:4+v.s*sign):9);
   // Actual held clusters are joined, but visibly split away from the core.
   tube('ink',[[cx+sign*8,y+7],[rx-sign*6,ry],[rx,ry]],3);
   tube(v.q||v.a?'rune':'deep',[[cx+sign*8,y+7],[rx-sign*6,ry],[rx,ry]],1);
   rock(rx,ry,8,!!(v.q||v.a===4));
   rock(rx-sign*1,ry+8,5,false);
 }
 P('ink',[[cx-10,y+13],[cx-6,y+23],[cx,y+31],[cx+7,y+24],[cx+10,y+13],[cx+4,y+11],[cx-4,y+11]]);
 P('deep',[[cx-8,y+14],[cx-4,y+22],[cx,y+28],[cx+5,y+22],[cx+8,y+14],[cx,y+14]]);
 P('rune',[[cx-4,y+13],[cx,y+17],[cx+4,y+13],[cx+3,y+23],[cx,y+26],[cx-3,y+23]]);
 P('ink',[[cx-15,y-14],[cx-11,y-23],[cx,y-29],[cx+13,y-21],[cx+16,y-9],[cx+12,y+10],[cx+5,y+17],[cx-5,y+17],[cx-13,y+9]]);
 P(stone,[[cx-13,y-13],[cx-9,y-21],[cx,y-27],[cx+11,y-19],[cx+14,y-9],[cx+10,y+9],[cx+4,y+15],[cx-4,y+15],[cx-11,y+8]]);
 P('facet',[[cx-11,y-13],[cx-8,y-20],[cx,y-25],[cx+11,y-18],[cx+7,y-12],[cx-2,y-9]]);
 L('edge',[cx-8,y-19],[cx+1,y-24]);L('deep',[cx+5,y+3],[cx+5,y+11]);L('deep',[cx-8,y+3],[cx-6,y+9]);
 L('deep',[cx-7,y-16],[cx-3,y-12]);L('deep',[cx-3,y-12],[cx-5,y-8]);L('edge',[cx-2,y-13],[cx+1,y-15]);
 L('deep',[cx+9,y-15],[cx+6,y-9]);B('facet',cx+7,y+3,3,2);B('rune',cx-8,y+10,3,2);
 if(back){P('rune',[[cx-6,y-6],[cx,y-10],[cx+6,y-6],[cx+4,y+5],[cx,y+10],[cx-4,y+5]]);L('edge',[cx-4,y-3],[cx+4,y+4]);}
 else{eyes(side?[cx+5]:[cx-5,cx+5],y-4);B('deep',cx-3,y+6,7,2);if(v.q||v.a)B('core',cx-2,y+10,5,3);}
}

// Low eight-legged shape and articulated hooked tail. The terminal stinger
// dips at the last attack frame; its distant locked point is a separate VFX.
function scorpion(f,row,i){
 const {P,B,E,L,tube,eyes}=painter(f,palettes.cave_scorpion),v=motions[i],back=row===1,side=row>=2,
 cx=side?34:36,y=51+v.b,col=v.h?'hurt':'shell';
 let tail;
 if(side){
   const tip=v.a===4?[61,67]:v.a===3?[58,36]:v.q?[46+v.q*2,21-v.q*2]:[45+v.s,27+v.b];
   tail=[[cx-17,y+12],[13,44+v.b],[17,26+v.b],[32,18+v.b],tip];
 }else{
   const tip=back?(v.a===4?[cx-1,15]:v.q?[cx-6,15+v.q]:[cx-8,29+v.b]):
     v.a===4?[cx,72]:v.a===3?[cx+6,45]:v.q?[cx+5,19-v.q]:[cx+9,27+v.b];
   tail=[[cx,y+10],[cx-15,y-7],[cx-12,y-26],[cx-1,22+v.b],tip];
 }
 tube('ink',tail,6);tube(col,tail,4);
 for(let j=1;j<tail.length-1;j++){const [x,z]=tail[j];E('deep',x,z,4,3);B('rim',x-2,z-4,4,2);}
 const [tx,ty]=tail.at(-1);
 if(v.a===4&&!back)P('stinger',[[tx-4,ty-4],[tx+4,ty-4],[tx+2,Math.min(82,ty+8)],[tx-1,Math.min(82,ty+10)],[tx-2,ty+2]]);
 else P('stinger',[[tx-4,ty-5],[tx+4,ty-4],[tx+5,ty+3],[tx+1,ty+7],[tx-2,ty+1]]);
 // Anchored, alternating ground gait. Long tail dominates over narrow pincers.
 for(const sign of [-1,1])for(let j=0;j<4;j++){
   const hx=side?cx-14+j*9:cx+sign*(11+j*2),hy=y+12-j*3,
     fx=Math.max(7,Math.min(64,side?hx+(j-1)*4+v.s*sign:cx+sign*(18+j*3)+v.s)),fy=84-j*4-(v.s*sign>0&&j!==0?2:0);
   tube('ink',[[hx,hy],[Math.round((hx+fx)/2),hy+4],[fx,fy-4]],4);
   tube('armor',[[hx,hy],[Math.round((hx+fx)/2),hy+4],[fx,fy-4]],2);
   B('ink',fx-4,fy-3,8,4);B('rim',fx-3,fy-3,6,2);
 }
 P('ink',[[cx-24,y+5],[cx-19,y-5],[cx-10,y-11],[cx+8,y-12],[cx+20,y-5],[cx+24,y+7],[cx+18,y+20],[cx+9,y+25],[cx-10,y+25],[cx-20,y+18]]);
 P(col,[[cx-22,y+5],[cx-17,y-4],[cx-9,y-9],[cx+7,y-10],[cx+18,y-4],[cx+22,y+7],[cx+16,y+18],[cx+8,y+23],[cx-9,y+23],[cx-18,y+16]]);
 for(let k=0;k<4;k++) {
   const xx=side?cx-15+k*9:cx-14+k*9;
   L('deep',[xx,y-5],[xx+(side?1:2),y+16]);L('rim',[xx+2,y-5],[xx+4,y+9]);
 }
 // Draw the visible near-side legs over the shell edge, preserving planted feet.
 if(side)for(let j=0;j<4;j++){
   const ax=cx-17+j*10,fx=Math.max(7,Math.min(62,ax+(j-1)*3+v.s)),fy=84-j*3,ay=y+15-j;
   tube('ink',[[ax,ay],[Math.round((ax+fx)/2),fy-10],[fx,fy-4]],3);
   tube('armor',[[ax,ay],[Math.round((ax+fx)/2),fy-10],[fx,fy-4]],1);
   B('rim',fx-2,fy-3,5,2);B('ink',fx-3,fy-1,7,2);
 }
 const hx=side?cx+12:cx,hy=y+8;
 if(back){P('armor',[[cx-7,y-5],[cx+7,y-5],[cx+4,y+9],[cx,y+13],[cx-4,y+9]]);}
 else {E('ink',hx,hy,10,9);E(col,hx,hy,8,7);B('deep',hx-2,hy+5,5,2);}
 for(const sign of [-1,1]){
   const x=side?Math.min(60,cx+sign*4+19):cx+sign*19,
     yy=y+18-(v.q?4:v.a===4?0:v.a?3:0);
   if(side&&sign===-1&&x>58)continue;
   tube('ink',[[hx+sign*5,hy+4],[x,yy]],4);tube('claw',[[hx+sign*5,hy+4],[x,yy]],2);
   P('ink',[[x-6,yy-6],[x+2,yy-8],[x+6,yy-5],[x+3,yy-1],[x+6,yy+3],[x+2,yy+8],[x-6,yy+3]]);
   P('claw',[[x-4,yy-5],[x+2,yy-6],[x+4,yy-5],[x+1,yy-1],[x+4,yy+3],[x+2,yy+6],[x-4,yy+2]]);
 }
 if(!back)eyes(side?[hx+2]:[hx-5,hx+5],hy-3);
}

// Origami rather than feathers: angular folded wing, pointed beak and tail,
// opaque crease lines. A single swept wing opens at resolution. The runtime
// moves the actor; only the folded local body is painted here.
function crane(f,row,i){
 const {P,B,E,L,eyes}=painter(f,palettes.paper_crane),v=motions[i],back=row===1,side=row>=2,
 cx=36,y=43+v.b,body=v.h?'hurt':'paper';
 for(const sign of [-1,1]){
   const active=!side?sign===1:sign===1;
   const span=v.q?12-v.q:active&&v.a===4?29:v.a?19+v.a:24;
   const x=cx+sign*span,wy=active&&v.a===4?y+4:v.q?y-10+v.q:y-15-v.s*sign;
   P('ink',[[cx+sign*3,y-6],[cx+sign*10,y-13],[x,wy],[x-sign*4,y+12],[cx+sign*9,y+10],[cx+sign*4,y+4]]);
   P(body,[[cx+sign*4,y-6],[cx+sign*10,y-11],[x-sign*2,wy+2],[x-sign*6,y+10],[cx+sign*9,y+8],[cx+sign*5,y+3]]);
   P('shadow',[[cx+sign*6,y-4],[x-sign*3,wy+3],[x-sign*6,y+9],[cx+sign*9,y+8]]);
   L(v.q?'blue':'white',[cx+sign*7,y-5],[x-sign*3,wy+4]);
   L('blue',[cx+sign*7,y-3],[cx+sign*11,y+7]);
 }
 P('ink',[[cx-10,y-11],[cx+9,y-11],[cx+12,y+5],[cx+6,y+18],[cx-4,y+18],[cx-13,y+5]]);
 P(body,[[cx-8,y-10],[cx+8,y-10],[cx+10,y+5],[cx+5,y+16],[cx-3,y+16],[cx-11,y+5]]);
 P('shadow',[[cx-8,y-6],[cx+6,y],[cx+7,y+12],[cx,y+16],[cx-7,y+10]]);
 L('white',[cx-7,y-8],[cx+5,y-8]);L('blue',[cx-5,y+4],[cx+6,y+7]);
 // Paper tail is a pointed folded polygon, never loose particles.
 const bx=side?cx-12:cx,by=y+15;
 P('ink',[[cx-5,y+8],[cx+4,y+8],[bx-5,by+15],[bx,by+10],[bx+7,by+18],[bx+6,by+3]]);
 P('crease',[[cx-3,y+10],[cx+2,y+10],[bx-3,by+12],[bx,by+8],[bx+5,by+14],[bx+4,by+3]]);
 if(back){
   P('ink',[[cx-8,y-7],[cx-4,y-28],[cx+5,y-28],[cx+9,y-9]]);
   P(body,[[cx-6,y-8],[cx-3,y-25],[cx+4,y-25],[cx+7,y-10]]);L('blue',[cx,y-24],[cx+1,y-11]);
 }else{
   const hx=side?cx+12:cx,hy=y-20+(v.q?3:v.a===4?4:0);
   P('ink',[[cx-5,y-4],[cx+5,y-3],[hx+8,hy+5],[hx+5,hy-8],[hx-4,hy-8],[hx-8,hy+3]]);
   P(body,[[cx-3,y-5],[cx+3,y-4],[hx+6,hy+4],[hx+4,hy-6],[hx-3,hy-6],[hx-6,hy+3]]);
   eyes(side?[hx+2]:[hx-3,hx+3],hy);
   if(side)P('beak',[[hx+6,hy-1],[hx+14,hy+2],[hx+6,hy+5]]);
   else P('beak',[[hx-3,hy+4],[hx+3,hy+4],[hx,hy+11]]);
 }
}

// Wooden marionette, not a cloth ghost or humanoid boss. Torso stays oriented;
// on the strike frame the long jointed arm extends into the REAR hemisphere.
function puppet(f,row,i){
 const {P,B,E,L,tube,eyes}=painter(f,palettes.joint_puppet),v=motions[i],back=row===1,side=row>=2,cx=36,
 y=39+v.b,wood=v.h?'hurt':'wood';
 function joint(x,y,r){E('ink',x,y,r+1,r+1);E('metal',x,y,r,r);E('light',x-1,y-1,Math.max(1,r-2),Math.max(1,r-2));}
 function limb(pts,r){tube('ink',pts,r+1);tube(wood,pts,r-1);for(let j=1;j<pts.length-1;j++)joint(...pts[j],r);}
 for(const sign of [-1,1]){
   const hip=[cx+sign*6,y+28], knee=[cx+sign*12+(v.s*sign>0?3:0),72],foot=[cx+sign*11+v.s*sign,82-(v.s*sign>0?3:0)];
   limb([hip,knee,[foot[0],foot[1]-3]],4);B('ink',foot[0]-5,foot[1]-3,11,6);B('light',foot[0]-4,foot[1]-3,8,2);if(foot[1]+2===84)B('dark',foot[0]-5,84,11,1);
 }
 // For the front-facing sprite, its rear arm ends above the shoulders;
 // facing away, the same sweep ends below the shoulder. For right, left.
 const shoulderY=y+9;
 for(const sign of [-1,1]){
   const active=side?sign===-1:sign===1;
   let tip=[cx+sign*18+v.s, Math.min(76,y+34)], elbow=[cx+sign*15,y+24];
   if(active&&v.q){tip=[cx+sign*(11+v.q),y+30-v.q*3];elbow=[cx+sign*13,y+20-v.q];}
   if(active&&v.a){
     if(side){
       tip=[v.a===4?8:v.a===3?18:v.a===2?25:29,shoulderY+(v.a===4?-7:18-v.a*6)];
       elbow=[cx-10,shoulderY+13-v.a*4];
     }else if(back){
       tip=[cx+sign*(12+v.a*3),Math.min(74,shoulderY+v.a*7)];elbow=[cx+sign*13,shoulderY+3+v.a*3];
     }else{
       tip=[cx+sign*(12+v.a*3),Math.max(13,shoulderY+13-v.a*9)];elbow=[cx+sign*13,shoulderY+4-v.a*3];
     }
   }
   const shoulder=[cx+sign*8,shoulderY];
   limb([shoulder,elbow,tip],4);joint(...shoulder,3);
   E('ink',tip[0],tip[1],5,5);E(wood,tip[0],tip[1],3,3);
 }
 P('ink',[[cx-13,y+3],[cx+13,y+3],[cx+10,y+18],[cx+9,y+26],[cx+4,y+33],[cx-4,y+33],[cx-9,y+26],[cx-10,y+18]]);
 P(wood,[[cx-11,y+4],[cx+11,y+4],[cx+8,y+18],[cx+7,y+25],[cx+3,y+31],[cx-3,y+31],[cx-7,y+25],[cx-8,y+18]]);
 P('dark',[[cx-8,y+14],[cx+8,y+14],[cx+6,y+24],[cx+2,y+28],[cx-3,y+28],[cx-6,y+24]]);
 L('light',[cx-9,y+6],[cx+8,y+6]);L('crack',[cx-6,y+10],[cx-5,y+24]);L('metal',[cx+2,y+10],[cx+4,y+25]);
 L('dark',[cx-8,y+9],[cx-2,y+14]);L('light',[cx-7,y+10],[cx-4,y+12]);
 B('metal',cx-8,y+12,2,2);B('metal',cx+7,y+12,2,2);
 joint(cx,y+20,4);joint(cx,y-1,4);
 // Head angles down during windup, never rotates the depicted facing.
 const hx=side?cx+4:cx,hy=y-13+(v.q?5:0);
 P('ink',[[hx-10,hy-10],[hx+10,hy-10],[hx+12,hy+1],[hx+6,hy+11],[hx-5,hy+11],[hx-12,hy+1]]);
 P(wood,[[hx-8,hy-8],[hx+8,hy-8],[hx+10,hy+1],[hx+5,hy+9],[hx-4,hy+9],[hx-10,hy+1]]);
 L('light',[hx-7,hy-6],[hx+6,hy-6]);L('dark',[hx-7,hy-4],[hx-5,hy-1]);L('dark',[hx-5,hy-1],[hx-6,hy+3]);
 if(back){B('crack',hx-1,hy-5,2,11);B('metal',hx-4,hy+1,8,2);}
 else{eyes(side?[hx+4]:[hx-4,hx+4],hy);L('crack',[hx-3,hy+6],[hx+4,hy+6]);}
 B('cloth',cx-5,y+2,10,3);
}

const renderers=Object.freeze({ruin_acolyte:acolyte,cave_scorpion:scorpion,paper_crane:crane,joint_puppet:puppet});
export function thirdWildFrame(kind,row,col){
 if(!RUIN_TYPES.includes(kind)||!Number.isInteger(row)||row<0||row>=4||!Number.isInteger(col)||col<0||col>=16)throw new RangeError('creature frame outside atlas');
 const f=makeBuf(72,96);renderers[kind](f,row,col);if(row===2)mirrorFrame(f,0,0,72,96);return f;
}
export function thirdWildSheet(kind){const out=makeBuf(1152,384);for(let r=0;r<4;r++)for(let c=0;c<16;c++)blit(out,thirdWildFrame(kind,r,c),c*72,r*96);return out;}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){const dir=process.argv[2]??'public/assets/monsters';for(const k of RUIN_TYPES)writePng(path.join(dir,k+'.png'),thirdWildSheet(k));}
