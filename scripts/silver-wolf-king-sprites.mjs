// Original Silvermane Wolf King. Existing monster atlas ABI: 72x96, 16x4.
// A broad silver shoulder cape, slate coat, frost eyes and long muzzle make
// the king recognizable at the game's native 24x32 size without a crown icon.
// The same 6–9 attack cells are used for both pounces; cell 9 is grounded.
import { makeBuf, blit, mirrorFrame, C, px, rect, line, writePng } from './pixel-buffer.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const KING_FRAME = Object.freeze({ width:72,height:96,columns:16,rows:4,footY:84 });
const palette = Object.freeze({
  ink:'171d2d', dark:'283449', slate:'39495e', blue:'53677c', steel:'7893a6',
  silver:'b7cbd5', frost:'e4e9e4', glint:'fbf5d9', eye:'85e8ed',
  ear:'8c788c', jaw:'5d5067', hurt:'846578',
});
const col=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,C(v)]));

function painter(buf) {
  const point=(c,x,y)=>px(buf,x,y,col[c]);
  const block=(c,x,y,w,h)=>rect(buf,x,y,w,h,col[c]);
  const stroke=(c,a,b)=>line(buf,...a,...b,col[c]);
  function poly(c, points) {
    const bottom=Math.max(...points.map(p=>p[1]));
    for(let y=Math.min(...points.map(p=>p[1]));y<=bottom;y++) {
      const edges=[];
      for(let i=0;i<points.length;i++) {
        const [x0,y0]=points[i],[x1,y1]=points[(i+1)%points.length];
        if((y0>y)!==(y1>y))edges.push(x0+(x1-x0)*(y-y0)/(y1-y0));
      }
      edges.sort((a,b)=>a-b);
      for(let i=0;i+1<edges.length;i+=2)for(let x=Math.ceil(edges[i]);x<=Math.floor(edges[i+1]);x++)point(c,x,y);
    }
    for(let i=0;i<points.length;i++)stroke(c,points[i],points[(i+1)%points.length]);
  }
  return {poly,block,point,stroke};
}
// Anticipation presses body toward the ground; leap extends the fore/hind line;
// final frame lands with all mass low. No effect pixels outside the animal.
const poses=Object.freeze([
  {s:-5,b:0},{s:0,b:-2},{s:5,b:0},{s:0,b:-1},
  {s:0,b:0,idle:true},{s:0,b:-1,idle:true},
  {s:-4,b:5,c:3,j:1},{s:-6,b:-5,l:8,c:0,j:1},
  {s:7,b:-7,l:10,c:0,j:1,stretch:true},{s:5,b:5,c:2,j:1,land:true},
  {s:0,b:3,c:2,charge:true},{s:-1,b:5,c:4,charge:true},
  {s:-2,b:9,c:6,charge:true,j:1},{s:-3,b:8,c:5,charge:true,j:1},
  {s:-3,b:3,c:2,j:1,hurt:true},{s:1,b:1,c:1,hurt:true},
].map(Object.freeze));

function profile(buf,p) {
  const {poly:P,block:B,stroke:L}=painter(buf);
  const dy=p.b, lift=p.l??0, ground=84-lift, stride=p.s, crouch=p.c??0;
  const coat=p.hurt?'hurt':'blue';
  function leg(x,hip,fx,fy,hind,near) {
    const knee=Math.round((x+fx)/2)+(hind?3:-2), ky=Math.round((hip+fy)/2);
    P('ink',[[x-6,hip-3],[x+6,hip-2],[knee+4,ky-2],[fx+3,fy-5],[fx+5,fy-3],[fx+5,fy],[fx-5,fy],[fx-6,fy-3],[knee-5,ky],[x-6,hip+5]]);
    P(near?coat:'dark',[[x-4,hip-1],[x+4,hip],[knee+2,ky],[fx+1,fy-5],[fx+3,fy-2],[fx-3,fy-2],[knee-3,ky],[x-4,hip+4]]);
    if(near){P('steel',[[x-4,hip],[x-1,hip],[knee-1,ky-1],[fx-3,fy-5],[fx-4,fy-5],[knee-3,ky]]);B('silver',fx-3,fy-2,5,1);B('frost',fx+1,fy-1,2,1);}
  }
  const step=p.idle||p.charge||p.land?0:Math.abs(stride)>0?4:2;
  const rear=p.stretch?13:23+stride, fore=p.stretch?57:49-stride;
  const farRear=p.stretch?8:22-stride, farFore=p.stretch?62:50+stride;
  leg(24,65+dy,farRear,ground-(stride<0?step:0),true,false);
  leg(48,64+dy,farFore,ground-(stride>0?step:0),false,false);
  // Thick angular tail swept back; its silver tip rotates without changing the paw anchor.
  const tail=51+dy+(p.charge?1:p.idle?dy*2:p.stretch?-6:0);
  P('ink',[[23,50+dy],[15,tail-5],[6,tail-4],[3,tail+1],[5,tail+11],[12,tail+15],[19,tail+9],[27,58+dy]]);
  P('slate',[[23,52+dy],[15,tail-3],[6,tail-2],[5,tail+2],[7,tail+9],[12,tail+12],[19,tail+7],[25,58+dy]]);
  P('steel',[[11,tail-2],[6,tail],[7,tail+8],[12,tail+11],[15,tail+7],[11,tail+8],[9,tail+3]]);
  P('silver',[[7,tail],[6,tail+3],[8,tail+7],[11,tail+8],[9,tail+5]]);
  // Long muscular body, heavy forequarter, narrow waist and deep chest.
  P('ink',[[13,54+dy],[21,44+dy],[30,44+dy],[34,39+dy],[43,39+dy],[53,45+dy],[58,54+dy],[56,64+dy],[49,72+dy],[38,72+dy],[31,67+dy],[24,70+dy],[15,66+dy],[12,60+dy]]);
  P(coat,[[15,54+dy],[22,46+dy],[30,46+dy],[35,41+dy],[43,41+dy],[52,47+dy],[56,54+dy],[54,64+dy],[48,70+dy],[38,70+dy],[31,65+dy],[24,68+dy],[17,64+dy],[14,60+dy]]);
  P('dark',[[16,60+dy],[24,62+dy],[29,55+dy],[34,62+dy],[45,62+dy],[52,64+dy],[47,69+dy],[38,70+dy],[31,65+dy],[24,68+dy],[17,64+dy]]);
  P('steel',[[16,54+dy],[22,47+dy],[29,49+dy],[35,44+dy],[39,45+dy],[34,51+dy],[25,53+dy],[22,57+dy]]);
  // Silver mane: stepped angular strands down the shoulder, not a ring/crown.
  const m=dy+Math.floor(crouch/2), sw=p.stretch?4:0;
  P('ink',[[28,43+m],[31,35+m],[39,31+m],[45+sw,30+m],[52+sw,38+m],[54+sw,51+m],[59+sw,59+m],[51,62+m],[48,72+m],[41,66+m],[33,69+m],[35,60+m],[26,59+m],[30,52+m],[25,49+m]]);
  P('steel',[[29,43+m],[33,36+m],[39,33+m],[45+sw,32+m],[50+sw,39+m],[52+sw,51+m],[56+sw,58+m],[49,60+m],[47,69+m],[41,64+m],[35,66+m],[37,58+m],[29,57+m],[32,51+m],[28,48+m]]);
  P('silver',[[32,41+m],[36,34+m],[41,34+m],[45+sw,33+m],[48+sw,40+m],[47+sw,49+m],[52+sw,56+m],[45,57+m],[43,65+m],[39,58+m],[34,62+m],[36,54+m],[30,53+m],[34,47+m]]);
  P('frost',[[35,38+m],[40,34+m],[45+sw,34+m],[46+sw,39+m],[42,40+m],[39,47+m],[35,44+m],[33,47+m]]);
  L('frost',[35,51+m],[42,47+m]); L('silver',[31,55+m],[38,51+m]);
  // Wolf head: triangular pointed ears and long lowered muzzle; the jaw opens
  // during the challenge, leap and landing, distinctly from normal idle.
  const hx=p.stretch?1:0, hy=dy+crouch;
  const H=(c,a)=>P(c,a.map(([x,y])=>[x+hx,y+hy]));const HB=(c,x,y,w,h)=>B(c,x+hx,y+hy,w,h);
  const ear=p.charge?6:0;
  H('ink',[[40,41],[39,28+ear],[46,34],[53,33],[57,25+ear],[60,37],[62,42],[67,44],[68,46],[68,51],[66,53],[60,56],[55,61],[49,59],[44,55],[39,50]]);
  H('slate',[[42,41],[41,32+ear],[46,36],[53,35],[56,29+ear],[58,38],[61,43],[66,45],[66,47],[66,51],[65,52],[60,54],[55,58],[49,56],[45,53],[41,49]]);
  H('silver',[[42,41],[46,36],[53,36],[57,39],[53,42],[48,42],[46,46],[41,46]]);
  H('frost',[[44,39],[48,37],[53,37],[52,39],[48,40]]);
  H('ear',[[42,33+ear],[46,36],[43,39]]);H('ear',[[56,31+ear],[57,38],[54,36]]);
  H('steel',[[53,45],[59,44],[65,45],[67,47],[66,49],[59,51],[55,50],[51,53],[48,51]]);
  H('silver',[[54,49],[59,48],[66,48],[66,51],[62,53],[56,55],[52,53]]);
  // Three-pixel-high cyan core survives 3:1 logical-size sampling; rim is dark.
  HB('ink',52,41,6,5);HB('eye',53,42,4,3);HB('glint',53,41,1,1);HB('ink',66,46,2,3);
  if(p.j){H('ink',[[52,52],[67,51],[63,57],[56,59],[51,56]]);HB('glint',63,53,2,2);HB('jaw',55,56,4,1);}
  else HB('ink',57,53,8,1);
  leg(22,64+dy,rear,ground-(stride>0?step:0),true,true);
  leg(49,64+dy,fore,ground-(stride<0?step:0),false,true);
}

function frontal(buf,p,back) {
  const {poly:P,block:B,stroke:L}=painter(buf), d=p.b, ground=84-(p.l??0), stride=p.s;
  const coat=p.hurt?'hurt':'blue', spread=p.stretch?6:0, shift=Math.sign(stride)*2;
  const foot=(x,fy,far)=>{
    const inward=x<36?1:-1, hip=x+inward*(far?8:4), k=x+inward*2;
    P('ink',[[hip-6,fy-22],[hip+5,fy-22],[k+4,fy-11],[x+3,fy-5],[x+5,fy-3],[x+5,fy],[x-5,fy],[x-6,fy-3],[x-3,fy-6],[k-4,fy-12]]);
    P(far?'dark':coat,[[hip-4,fy-20],[hip+3,fy-20],[k+2,fy-11],[x+1,fy-5],[x+3,fy-2],[x-3,fy-2],[k-2,fy-11]]);
    if(!far){P('steel',[[hip-4,fy-18],[hip-1,fy-18],[k-1,fy-12],[x-3,fy-5],[x-4,fy-4],[k-3,fy-10]]);B('silver',x-3,fy-2,6,1);}
  };
  foot(15-spread,ground-8-(stride<0?3:0),true);
  foot(57+spread,ground-8-(stride>0?3:0),true);
  if(!back) {
    const ty=49+d+(p.idle?d*2:p.charge?3:0);
    P('ink',[[24,50+d],[17,ty+5],[10,ty],[5,ty+2],[4,ty+7],[11,ty+12],[18,ty+13],[25,60+d]]);
    P('slate',[[23,51+d],[17,ty+7],[10,ty+2],[6,ty+4],[6,ty+7],[12,ty+10],[19,ty+11],[24,58+d]]);
    P('steel',[[6,ty+4],[10,ty+2],[13,ty+6],[10,ty+8],[7,ty+7]]);B('silver',7,ty+4,3,2);
  }
  const lower=(y)=>Math.min(y+d,ground-3);
  P('ink',[[24,42+d],[34,35+d],[42,37+d],[51,42+d],[59,52+d],[58,64+d],[50,lower(72)],[43,lower(73)],[36,lower(78)],[28,lower(73)],[19,lower(70)],[13,62+d],[14,52+d]]);
  P(coat,[[25,44+d],[34,37+d],[42,39+d],[50,44+d],[57,52+d],[56,63+d],[49,lower(70)],[42,lower(71)],[36,lower(75)],[29,lower(71)],[21,lower(68)],[15,61+d],[16,53+d]]);
  P('dark',[[17,58+d],[24,62+d],[35,lower(70)],[47,62+d],[54,57+d],[53,64+d],[47,lower(69)],[36,lower(75)],[24,lower(68)],[19,62+d]]);
  // The broad jagged shoulder ruff remains readable in front and rear views.
  const m=d+Math.floor((p.c??0)/2);
  P('ink',[[17,43+m],[12,48+m],[15,57+m],[10,62+m],[20,62+m],[18,68+m],[28,67+m],[29,lower(75)],[36,lower(72)],[43,lower(75)],[46,68+m],[54,68+m],[52,62+m],[62,62+m],[57,57+m],[60,48+m],[55,43+m],[46,34+m],[36,31+m],[25,34+m]]);
  P('steel',[[19,44+m],[14,49+m],[17,57+m],[14,60+m],[23,59+m],[21,65+m],[29,64+m],[31,lower(71)],[36,lower(69)],[42,lower(71)],[45,65+m],[51,65+m],[49,60+m],[58,60+m],[55,56+m],[58,49+m],[53,44+m],[45,36+m],[36,33+m],[26,36+m]]);
  P('silver',[[23,43+m],[18,49+m],[21,56+m],[26,54+m],[25,62+m],[31,60+m],[33,lower(69)],[36,lower(66)],[40,lower(69)],[42,60+m],[47,63+m],[46,54+m],[52,56+m],[54,49+m],[49,43+m],[43,36+m],[36,35+m],[29,36+m]]);
  P('frost',[[21,46+m],[26,41+m],[30,36+m],[36,35+m],[42,36+m],[47,41+m],[51,46+m],[46,45+m],[42,42+m],[36,43+m],[30,42+m],[26,45+m]]);
  L('frost',[21,52+m],[27,47+m]);L('frost',[51,52+m],[45,47+m]);
  const y=Math.min(49+d+(p.c??0),ground-23), ear=p.charge?7:0;
  const H=(c,a)=>P(c,a.map(([x,dy])=>[x,y+dy]));
  H('ink',[[19,-5],[20,-19+ear],[24,-26+ear],[32,-17],[40,-17],[48,-26+ear],[52,-19+ear],[53,-5],[50,5],[45,11],[40,17],[32,17],[27,11],[22,5]]);
  H('slate',[[21,-5],[22,-18+ear],[25,-22+ear],[32,-15],[40,-15],[47,-22+ear],[50,-18+ear],[51,-5],[48,4],[43,10],[39,15],[33,15],[29,10],[24,4]]);
  H('silver',[[23,-6],[26,-13],[32,-14],[40,-14],[46,-13],[49,-6],[44,-8],[39,-7],[36,-2],[33,-7],[28,-8]]);
  H('frost',[[28,-11],[33,-13],[39,-13],[44,-11],[40,-9],[36,-8],[32,-9]]);
  if(back) {
    H('steel',[[23,-4],[30,-6],[36,-3],[42,-6],[49,-4],[46,4],[41,10],[36,13],[31,10],[26,4]]);
    H('silver',[[29,-3],[36,-1],[43,-3],[40,3],[36,6],[32,3]]);
  } else {
    H('ear',[[24,-20+ear],[29,-14],[24,-10+ear]]);H('ear',[[48,-20+ear],[43,-14],[48,-10+ear]]);
    H('steel',[[24,0],[29,-2],[36,3],[43,-2],[48,0],[45,8],[40,13],[32,13],[27,8]]);
    H('silver',[[27,2],[32,4],[36,7],[40,4],[45,2],[42,10],[38,14],[34,14],[30,10]]);
    B('ink',27,y-6,7,5);B('ink',38,y-6,7,5);B('eye',28,y-5,5,3);B('eye',39,y-5,5,3);B('glint',28,y-6,1,1);B('glint',43,y-6,1,1);
    B('ink',32,y+7,8,4);B('steel',34,y+7,3,1);
    if(p.j){B('ink',30,y+13,12,3);B('glint',31,y+13,2,2);B('glint',39,y+13,2,2);}else B('ink',32,y+13,8,1);
  }
  foot(25-spread+shift,ground-(stride>0?3:0),false);
  foot(47+spread-shift,ground-(stride<0?3:0),false);
  if(back) {
    const y=Math.min(62+d,ground-22);
    P('ink',[[31,y],[39,y-2],[46,y+6],[45,ground-9],[39,ground-2],[32,ground-3],[27,y+10]]);
    P('dark',[[32,y+2],[39,y],[44,y+6],[43,ground-10],[39,ground-4],[33,ground-5],[29,y+10]]);
    P('steel',[[33,y+3],[39,y+2],[42,y+7],[41,ground-12],[37,ground-7],[34,ground-10]]);
    P('silver',[[33,ground-11],[38,ground-9],[40,ground-6],[36,ground-5],[33,ground-7]]);
  }
}

export function silverWolfKingFrame(row,column) {
  if(!Number.isInteger(row)||row<0||row>=4||!Number.isInteger(column)||column<0||column>=16)
    throw new RangeError('silver wolf king frame outside atlas');
  const buf=makeBuf(KING_FRAME.width,KING_FRAME.height),p=poses[column];
  if(row<2)frontal(buf,p,row===1);
  else {profile(buf,p);if(row===2)mirrorFrame(buf,0,0,buf.w,buf.h);}
  return buf;
}
export function silverWolfKingSheet() {
  const {width,height,columns,rows}=KING_FRAME,sheet=makeBuf(width*columns,height*rows);
  for(let row=0;row<rows;row++)for(let column=0;column<columns;column++)blit(sheet,silverWolfKingFrame(row,column),column*width,row*height);
  return sheet;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])) {
  writePng(process.argv[2]??'public/assets/monsters/wolf_king.png',silverWolfKingSheet());
}
