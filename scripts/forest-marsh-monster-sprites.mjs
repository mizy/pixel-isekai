// Four original creature silhouettes, same mechanical atlas contract. These
// frames describe motion only; no hitbox, damage, timing, AI or spawn changes.
import { makeBuf, blit, mirrorFrame, C, px, rect, line, ellipse, writePng } from './pixel-buffer.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
export const FOREST_MARSH_ATLAS=Object.freeze({width:72,height:96,columns:16,rows:4,footY:84});
export const FOREST_MARSH_TYPES=Object.freeze(['cave_bat','bristle_boar','spore_mushroom','marsh_crab']);
const p=Object.freeze({
 cave_bat:Object.freeze({ink:'201733',deep:'3d2b53',body:'66547f',light:'a18cab',wing:'795b8d',wingLight:'aa83bb',eye:'fff29b',fang:'f9ead7',ear:'c87b9a',hurt:'be6877'}),
 bristle_boar:Object.freeze({ink:'30233a',shadow:'604337',coat:'915c42',light:'c68d59',fur:'d8b47b',dark:'553a38',tusk:'fff0ce',eye:'f9d568',nose:'765359',hurt:'ad5b68'}),
 spore_mushroom:Object.freeze({ink:'34263b',capDark:'8b414a',cap:'c46846',capLight:'f2a967',spot:'fff0b5',stemDark:'9b8664',stem:'d9c8a0',stemLight:'f7e8c6',gill:'745b57',eye:'65dbe1',hurt:'b66577'}),
 marsh_crab:Object.freeze({ink:'273143',dark:'554453',shell:'a45b4b',rim:'d98251',light:'f6af6b',blue:'587982',bright:'98c3b9',eye:'f2f2a6',claw:'be6950',hurt:'ba7893'})
});
function painter(f,palette){const cs=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,C(v)]));const B=(c,x,y,w,h)=>rect(f,x,y,w,h,cs[c]),E=(c,x,y,rx,ry)=>ellipse(f,x,y,rx,ry,cs[c]),L=(c,a,b)=>line(f,...a,...b,cs[c]);function P(c,pts){for(let y=Math.min(...pts.map(a=>a[1]));y<=Math.max(...pts.map(a=>a[1]));y++){const xx=[];for(let j=0;j<pts.length;j++){const[a,b]=pts[j],[d,e]=pts[(j+1)%pts.length];if((b>y)!==(e>y))xx.push(a+(d-a)*(y-b)/(e-b));}xx.sort((a,b)=>a-b);for(let j=0;j+1<xx.length;j+=2)for(let x=Math.ceil(xx[j]);x<=Math.floor(xx[j+1]);x++)px(f,x,y,cs[c]);}for(let j=0;j<pts.length;j++)L(c,pts[j],pts[(j+1)%pts.length]);}return {P,B,E,L};}
const poses=Object.freeze([
 {s:-4,b:0,w:0},{s:0,b:-2,w:4},{s:4,b:0,w:7},{s:0,b:1,w:-4},
 {s:0,b:0,w:2,idle:true},{s:0,b:-1,w:5,idle:true},
 {s:-3,b:4,w:-4,attack:1},{s:-5,b:-2,w:3,attack:2},{s:5,b:-4,w:8,attack:3},{s:3,b:3,w:-2,attack:4},
 {s:0,b:2,w:2,charge:1},{s:-1,b:4,w:5,charge:2},{s:-2,b:7,w:8,charge:3},{s:-3,b:6,w:6,charge:4},
 {s:-2,b:2,w:-5,hurt:true},{s:1,b:1,w:0,hurt:true},
].map(Object.freeze));
// BAT: air silhouette, its lowest pixel is intentionally above projection y84.
function bat(f,row,i){const {P,B,E,L}=painter(f,p.cave_bat),v=poses[i],back=row===1,side=row>=2,dy=v.b+(v.attack===3?-3:0),flap=v.w,base=58+dy,body=v.hurt?'hurt':'body';
 const c=side?39:36;
 function wing(sign){const w=side&&sign===1?18:27,tx=c+sign*w,top=base-18-flap,tip=base-19+flap;
 P('ink',[[c+sign*5,base-18],[c+sign*13,top],[tx-sign*3,tip],[tx,tip+5],[tx-sign*1,tip+15],[tx-sign*6,tip+11],[tx-sign*9,tip+19],[c+sign*11,base+2],[c+sign*6,base+2]]);
 P(v.hurt?'hurt':'wing',[[c+sign*6,base-17],[c+sign*13,top+2],[tx-sign*3,tip+2],[tx-sign*2,tip+6],[tx-sign*3,tip+12],[tx-sign*7,tip+9],[tx-sign*9,tip+15],[c+sign*12,base],[c+sign*7,base]]);
 L('wingLight',[c+sign*8,base-14],[tx-sign*3,tip+2]);L('deep',[c+sign*12,base-3],[tx-sign*7,tip+11]);}
 wing(-1);wing(1);
 P('ink',[[c-9,base-17],[c-10,base-31],[c-3,base-24],[c+3,base-24],[c+10,base-31],[c+9,base-17],[c+10,base-6],[c+5,base+3],[c-5,base+3],[c-10,base-6]]);
 P(body,[[c-7,base-17],[c-8,base-27],[c-3,base-22],[c+3,base-22],[c+8,base-27],[c+7,base-17],[c+8,base-7],[c+4,base+1],[c-4,base+1],[c-8,base-7]]);
 E('deep',c,base-11,7,7);if(back){B('light',c-4,base-19,8,5);L('light',[c-5,base-7],[c+5,base-7]);}else{
 const ex=side?c+3:c;for(const x of side?[ex]:[ex-4,ex+4]){B('ink',x-3,base-17,6,5);B('eye',x-2,base-16,4,3);}B('ink',c-3,base-8,7,3);B('fang',c-3,base-8,2,2);B('fang',c+2,base-8,2,2);B('ear',c-7,base-25,3,3);B('ear',c+5,base-25,3,3);}
 P('ink',[[c-5,base],[c+5,base],[c+4,base+8],[c,base+6],[c-4,base+8]]);P('deep',[[c-3,base+1],[c+3,base+1],[c+2,base+5],[c,base+4],[c-2,base+5]]);
}
// BOAR: low rectangular stocky body, tall bristles, protruding snout/tusks.
function boar(f,row,i){const {P,B,E,L}=painter(f,p.bristle_boar),v=poses[i],back=row===1,side=row>=2,b=v.b,s=v.s,coat=v.hurt?'hurt':'coat';
 function leg(x,y,fx,fy,near){P('ink',[[x-5,y],[x+5,y],[fx+4,fy-8],[fx+5,fy-3],[fx+5,fy],[fx-5,fy],[fx-6,fy-4],[fx-3,fy-10]]);P(near?coat:'dark',[[x-3,y+1],[x+3,y+1],[fx+2,fy-8],[fx+3,fy-3],[fx-3,fy-2],[fx-4,fy-5]]);B('dark',fx-4,fy-3,7,2);}
 if(side){leg(22,64+b,19-s,80,false);leg(49,64+b,52+s,80,false);P('ink',[[7,52+b],[17,43+b],[27,42+b],[31,38+b],[43,40+b],[51,46+b],[58,56+b],[53,68+b],[41,72+b],[26,70+b],[15,65+b],[7,59+b]]);P(coat,[[9,52+b],[18,45+b],[28,44+b],[32,40+b],[42,42+b],[50,48+b],[55,55+b],[51,66+b],[41,70+b],[26,68+b],[16,63+b],[9,58+b]]);P('shadow',[[12,58+b],[24,60+b],[30,57+b],[41,64+b],[51,58+b],[49,66+b],[40,70+b],[25,68+b],[15,62+b]]);P('fur',[[17,47+b],[20,37+b],[24,41+b],[28,33+b],[32,38+b],[36,31+b],[42,40+b],[45,46+b],[33,45+b],[24,49+b]]);L('light',[15,53+b],[27,48+b]);L('ink',[8,55+b],[3,52+b]);L('fur',[3,52+b],[3,49+b]);
 const x=43+(v.charge?1:0),y=46+b+(v.charge?4:0);P('ink',[[x-3,y-10],[x,y-22],[x+6,y-15],[x+8,y-11],[x+15,y-5],[x+20,y+1],[x+20,y+9],[x+16,y+13],[x+5,y+13],[x-3,y+8]]);P(coat,[[x-1,y-10],[x+1,y-18],[x+5,y-12],[x+9,y-9],[x+14,y-3],[x+18,y+2],[x+18,y+8],[x+15,y+11],[x+6,y+11],[x-1,y+7]]);B('nose',x+14,y+2,5,8);B('ink',x+15,y+3,2,3);B('ink',x+6,y-6,6,5);B('eye',x+7,y-5,4,3);P('tusk',[[x+8,y+10],[x+15,y+10],[x+14,y+4],[x+17,y+9],[x+15,y+14],[x+8,y+13]]);leg(23,64+b,23+s,84,true);leg(47,63+b,47-s,84,true);
 }else{leg(19,63+b,15-s,79,false);leg(53,63+b,57+s,79,false);P('ink',[[20,38+b],[34,34+b],[46,38+b],[55,47+b],[59,58+b],[54,69+b],[43,73+b],[28,73+b],[17,67+b],[13,58+b],[16,46+b]]);P(coat,[[22,40+b],[34,36+b],[45,40+b],[53,48+b],[57,58+b],[52,67+b],[43,71+b],[28,71+b],[19,65+b],[15,58+b],[18,47+b]]);P('fur',[[22,43+b],[25,30+b],[31,34+b],[36,28+b],[41,34+b],[47,30+b],[51,43+b],[42,42+b],[36,45+b],[29,42+b]]);let y=50+b+(v.charge?3:0);P('ink',[[20,y-5],[20,y-17],[28,y-11],[44,y-11],[52,y-17],[52,y-5],[51,y+9],[45,y+15],[27,y+15],[21,y+9]]);P(coat,[[22,y-5],[22,y-13],[29,y-9],[43,y-9],[50,y-13],[50,y-5],[49,y+8],[44,y+13],[28,y+13],[23,y+8]]);if(back){B('fur',31,y-5,10,6);L('light',[26,y+5],[45,y+5]);B('dark',32,y+10,8,5);}else{for(const x of [26,40]){B('ink',x-2,y-5,8,5);B('eye',x,y-4,5,3);}E('nose',36,y+8,10,5);B('ink',30,y+7,3,3);B('ink',39,y+7,3,3);P('tusk',[[24,y+8],[26,y+14],[30,y+11],[29,y+15],[24,y+15],[21,y+8]]);P('tusk',[[48,y+8],[46,y+14],[42,y+11],[43,y+15],[48,y+15],[51,y+8]]);}leg(27,65+b,24+s,84,true);leg(45,65+b,48-s,84,true);}
}
// MUSHROOM: asymmetric broad cap, striped gills, stout flexible stem and spores
// held in the cap itself. No separate projectile/effect is baked in.
function mushroom(f,row,i){const {P,B,E,L}=painter(f,p.spore_mushroom),v=poses[i],back=row===1,side=row>=2,s=v.s,d=v.b,cap=v.hurt?'hurt':'cap',cx=36+(side?Math.sign(s)*2:0),plant=84;
 function foot(x,fy){P('ink',[[x-6,fy-11],[x+5,fy-11],[x+6,fy-5],[x+8,fy-2],[x+6,fy],[x-7,fy],[x-8,fy-4]]);P('stemDark',[[x-4,fy-9],[x+3,fy-9],[x+4,fy-4],[x+6,fy-2],[x-5,fy-2],[x-6,fy-4]]);B('stemLight',x-4,fy-2,7,1);}
 foot(cx-13+s,plant-(s>0?3:0));foot(cx+13-s,plant-(s<0?3:0));
 const y=52+d;P('ink',[[cx-14,y],[cx+13,y],[cx+14,y+10],[cx+11,77],[cx+5,81],[cx-5,81],[cx-13,76],[cx-14,y+10]]);P('stem',[[cx-12,y+1],[cx+11,y+1],[cx+12,y+9],[cx+9,75],[cx+4,79],[cx-4,79],[cx-11,74],[cx-12,y+10]]);P('stemDark',[[cx-10,y+3],[cx-6,y+10],[cx-7,74],[cx-3,78],[cx+5,78],[cx+10,72],[cx+11,y+6],[cx+6,y+10]]);B('stemLight',cx-9,y+6,5,Math.max(4,74-y-6));
 if(back){L('gill',[cx-6,y+7],[cx-7,76]);L('stemLight',[cx+5,y+6],[cx+6,73]);}
 const w=v.charge?30:27+(v.attack===4?3:0),top=23+d-(v.charge===3?3:0),edge=55+d-(v.attack===3?3:0),sl=side?3:0;
 P('ink',[[cx-w,edge],[cx-w+3,edge-10],[cx-w+10,top+6],[cx-9,top],[cx+5+sl,top-2],[cx+17,top+4],[cx+w-4,edge-10],[cx+w,edge],[cx+w-5,edge+6],[cx+18,edge+7],[cx+4,edge+5],[cx-11,edge+7],[cx-w+5,edge+6]]);
 P(cap,[[cx-w+2,edge],[cx-w+5,edge-9],[cx-w+12,top+7],[cx-8,top+2],[cx+5+sl,top],[cx+16,top+6],[cx+w-6,edge-9],[cx+w-2,edge],[cx+w-6,edge+4],[cx+16,edge+5],[cx+4,edge+3],[cx-11,edge+5],[cx-w+7,edge+4]]);
 P('capDark',[[cx-w+4,edge-3],[cx-14,edge-7],[cx-3,edge-5],[cx+10,edge-6],[cx+w-5,edge-3],[cx+w-6,edge+4],[cx+16,edge+5],[cx+4,edge+3],[cx-11,edge+5],[cx-w+7,edge+4]]);
 P('capLight',[[cx-w+8,edge-11],[cx-w+15,top+8],[cx-8,top+3],[cx+4,top+1],[cx+15,top+7],[cx+9,top+10],[cx-3,top+8],[cx-15,top+14]]);
 E('spot',cx-11,top+12,4,3);E('spot',cx+9,top+9,4,3);E('spot',cx+18,top+19,3,2);E('spot',cx-18,edge-9,2,2);
 if(v.charge){E('spot',cx,top+16,3+v.charge,2);B('capLight',cx-6,edge-7,12,3);}
 for(const x of [cx-16,cx-8,cx,cx+8,cx+16])L('gill',[x-3,edge+2],[x+1,edge-1]);
 if(!back){const ex=cx+(side?5:0),ey=Math.min(73,edge+10);for(const x of side?[ex]:[ex-5,ex+5]){B('ink',x-3,ey-3,6,6);B('eye',x-2,ey-2,4,3);}B('gill',cx-3,Math.min(77,ey+5),7,2);}

}
// CRAB: broad plated carapace, one raised crushing claw and many low feet.
function crab(f,row,i){const {P,B,E,L}=painter(f,p.marsh_crab),v=poses[i],back=row===1,side=row>=2,s=v.s,d=v.b,shell=v.hurt?'hurt':'shell',cx=36+(side?1:0);
 function leg(sign,j){const hx=cx+sign*(12+j*4),hy=66+d-j*3,fx=Math.max(7,Math.min(64,cx+sign*(19+j*3)+s)),fy=84-j*4;P('ink',[[hx-4,hy],[hx+4,hy],[fx+3,fy-6],[fx+4,fy-2],[fx+3,fy],[fx-4,fy],[fx-5,fy-3],[fx-3,fy-8]]);P(shell,[[hx-2,hy+1],[hx+2,hy+1],[fx+1,fy-6],[fx+2,fy-2],[fx-2,fy-2],[fx-3,fy-4]]);B('rim',fx-2,fy-3,4,1);}
 for(let j=2;j>=0;j--)leg(-1,j);for(let j=2;j>=0;j--)leg(1,j);
 const y=52+d;P('ink',[[cx-26,y+9],[cx-21,y-4],[cx-13,y-10],[cx,y-13],[cx+13,y-10],[cx+22,y-4],[cx+26,y+9],[cx+21,y+17],[cx+10,y+24],[cx-10,y+24],[cx-22,y+17]]);P(shell,[[cx-24,y+9],[cx-19,y-3],[cx-12,y-8],[cx,y-11],[cx+12,y-8],[cx+20,y-3],[cx+24,y+9],[cx+19,y+16],[cx+9,y+22],[cx-9,y+22],[cx-20,y+16]]);P('rim',[[cx-22,y+8],[cx-16,y-4],[cx,y-9],[cx+12,y-5],[cx+19,y+1],[cx+13,y+6],[cx+3,y+3],[cx-11,y+4],[cx-17,y+11]]);L('light',[cx-12,y-5],[cx+2,y-8]);L('dark',[cx-12,y+13],[cx-3,y+18]);L('dark',[cx+8,y+18],[cx+18,y+11]);
 if(back){P('blue',[[cx-8,y-4],[cx,y-7],[cx+8,y-4],[cx+5,y+3],[cx,y+8],[cx-5,y+3]]);L('bright',[cx-5,y-2],[cx+2,y+4]);}else{const ex=cx+(side?7:0);for(const x of side?[ex]:[ex-7,ex+7]){B('ink',x-3,y-15,6,13);B('blue',x-1,y-12,3,8);B('ink',x-5,y-17,10,7);B('eye',x-3,y-15,6,3);}B('dark',cx-4,y+14,8,2);}
 function claw(sign){const active=(!side||sign===1),raise=active?(v.charge?6+v.charge*3:v.attack===2?16:v.attack===3?-3:0):0,x=cx+sign*(v.attack===3&&active?23:22),yy=y+11-raise;
 P('ink',[[cx+sign*14,y+6],[cx+sign*23,y+4],[x-5,yy-2],[x+5,yy-2],[x+6,yy+7],[x-6,yy+9],[cx+sign*14,y+18]]);P('blue',[[cx+sign*15,y+7],[cx+sign*22,y+6],[x-3,yy],[x+3,yy],[x+4,yy+6],[x-4,yy+7],[cx+sign*16,y+16]]);
 let outer=x+sign*8,inner=x-sign*8;P('ink',[[inner,yy-8],[x-sign*1,yy-14],[outer,yy-12],[outer,yy-4],[x+sign*3,yy-3],[outer,yy+1],[outer,yy+9],[x-sign*3,yy+10],[inner,yy+5]]);P(v.hurt?'hurt':'claw',[[x-sign*6,yy-7],[x-sign*1,yy-12],[outer-sign*2,yy-10],[outer-sign*2,yy-5],[x+sign*1,yy-4],[outer-sign*2,yy+2],[outer-sign*2,yy+7],[x-sign*2,yy+8],[x-sign*6,yy+4]]);L('light',[x-sign*5,yy-7],[x-sign*1,yy-11]);if(active&&v.charge)B('light',x-3,yy+3,6,3);}
 claw(-1);claw(1);
}
const renderers={cave_bat:bat,bristle_boar:boar,spore_mushroom:mushroom,marsh_crab:crab};
export function forestMarshFrame(kind,row,col){if(!FOREST_MARSH_TYPES.includes(kind)||!Number.isInteger(row)||row<0||row>=4||!Number.isInteger(col)||col<0||col>=16)throw new RangeError('creature frame outside atlas');const f=makeBuf(72,96);renderers[kind](f,row,col);if(row===2)mirrorFrame(f,0,0,72,96);return f;}
export function forestMarshSheet(kind){const out=makeBuf(1152,384);for(let r=0;r<4;r++)for(let c=0;c<16;c++)blit(out,forestMarshFrame(kind,r,c),c*72,r*96);return out;}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){const dir=process.argv[2]??'public/assets/monsters';for(const k of FOREST_MARSH_TYPES)writePng(path.join(dir,k+'.png'),forestMarshSheet(k));}
