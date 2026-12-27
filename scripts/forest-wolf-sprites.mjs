// Original forest gray wolf. Isolated 72x96 cells, arranged down/up/left/right.
// Pixel geometry intentionally follows the existing encounter sprite atlas contract.
import { makeBuf, blit, mirrorFrame, C, px, rect, line, writePng } from './pixel-buffer.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const WOLF_FRAME = Object.freeze({ width: 72, height: 96, columns: 16, rows: 4, footY: 84 });
const palette = Object.freeze({
  ink: '211f32', black: '302d43', shade: '454c60', gray: '68778b',
  light: 'a2b1bb', pale: 'c9c8b7', white: 'e2dccc', ear: 'a46971',
  amber: 'ffcf68', nose: '29283a', tongue: 'ac6670', recoil: '89677a',
});
const colors = Object.fromEntries(Object.entries(palette).map(([k, v]) => [k, C(v)]));

// Integer scan-conversion with separate silhouette and interior colour clusters.
function polygon(b, color, points) {
  const c = colors[color];
  const minY = Math.min(...points.map(p => p[1]));
  const maxY = Math.max(...points.map(p => p[1]));
  for (let y = minY; y <= maxY; y++) {
    const xs = [];
    for (let i = 0; i < points.length; i++) {
      const [x1,y1] = points[i], [x2,y2] = points[(i + 1) % points.length];
      if ((y1 > y) === (y2 > y)) continue;
      xs.push(x1 + (x2-x1)*(y-y1)/(y2-y1));
    }
    xs.sort((a,b) => a-b);
    for (let i = 0; i+1 < xs.length; i+=2)
      for (let x = Math.ceil(xs[i]); x <= Math.floor(xs[i+1]); x++) px(b,x,y,c);
  }
  for (let i=0;i<points.length;i++) line(b,...points[i],...points[(i+1)%points.length],c);
}
const poses = Object.freeze([
  // walk diagonal foot pairs: physical stance stays at y=84, swing paw rises.
  { stride: -5, rise: 0 }, { stride: 0, rise: 1 }, { stride: 5, rise: 0 }, { stride: 0, rise: 2 },
  { stride: 0, rise: 0, idle: true }, { stride: 0, rise: 1, idle: true },
  // anticipatory foot plant, leap, full stretch, grounded recovery.
  { low: 5, stride: -3, head: -3, open: true },
  { low: -5, stride: -6, head: 3, leap: 8, open: true },
  { low: -6, stride: 7, head: 4, leap: 10, open: true, stretch: true },
  { low: 2, stride: 5, head: 2, open: true },
  // charge: lower head, bend legs, tail rigid, ears pin and mouth opens.
  { low: 2, head: -1, stride: 0, charge: true },
  { low: 5, head: -2, stride: -1, charge: true },
  { low: 8, head: -4, stride: -2, charge: true, open: true },
  { low: 6, head: -4, stride: -3, charge: true, open: true },
  // impact recoil then regain balance.
  { low: 2, head: -3, stride: -3, recoil: true, open: true },
  { low: 1, head: -1, stride: 1, recoil: true },
].map(Object.freeze));

function side(buf, p) {
  const low = p.low ?? -(p.rise ?? 0), stride = p.stride ?? 0;
  const head = p.head ?? 0, leap = p.leap ?? 0;
  const body = p.stretch ? 3 : 0;
  const gray = p.recoil ? 'recoil' : 'gray';
  const poly = (c, arr) => polygon(buf,c,arr);
  const dot = (x,y,c) => px(buf,x,y,colors[c]);
  const box = (x,y,w,h,c) => rect(buf,x,y,w,h,colors[c]);
  const tailY = 54 + low + (p.charge ? -3 : p.idle ? (p.rise ?? 0)*2 : stride > 0 ? -2 : 1);
  // Four paw silhouettes: far pair before the body; near pair after the belly.
  function leg(x, hipY, footX, footY, rear, far) {
    const kneeX = Math.round((x+footX)/2) + (rear ? 3 : -2);
    const kneeY = Math.round((hipY+footY)/2);
    const p1 = [x-5,hipY-2], p2=[x+5,hipY], p3=[kneeX+3,kneeY];
    poly('ink',[p1,p2,p3,[footX+3,footY-4],[footX+5,footY-2],
      [footX+5,footY],[footX-4,footY],[footX-5,footY-4],[kneeX-4,kneeY]]);
    poly(far?'shade':gray,[[x-3,hipY-1],[x+3,hipY+1],[kneeX+1,kneeY],
      [footX+1,footY-4],[footX+3,footY-2],[footX-2,footY-2],[kneeX-2,kneeY]]);
    if (!far) {
      poly('light',[[x-3,hipY+2],[x,hipY+2],[kneeX-1,kneeY],[footX-2,footY-4],[footX-3,footY-5]]);
      box(footX-2,footY-2,4,1,'pale');
    }
  }
  const planted = 84-leap;
  const nearRearX = p.stretch ? 18 : 25+stride;
  const nearFrontX = p.stretch ? 56 : 47-stride;
  const farRearX = p.stretch ? 11 : 23-stride;
  const farFrontX = p.stretch ? 62 : 49+stride;
  const lift = p.idle || p.charge ? 0 : p.leap ? 3 : stride ? 4 : 1;
  leg(24,69+low,farRearX,planted-(stride<0?lift:0),true,true);
  leg(46+body,67+low,farFrontX,planted-(stride>0?lift:0),false,true);

  poly('ink',[[22,55+low],[15,tailY-4],[10,tailY-2],[5,tailY+3],[3,tailY+11],
    [11,tailY+8],[16,tailY+12],[22,tailY+6],[27,61+low]]);
  poly('shade',[[22,56+low],[14,tailY-2],[9,tailY+1],[5,tailY+8],
    [12,tailY+6],[16,tailY+9],[21,tailY+4],[25,61+low]]);
  poly('light',[[20,56+low],[14,tailY],[9,tailY+3],[7,tailY+6],[13,tailY+4],[17,tailY+6]]);
  poly('ink',[[17,52+low],[24,47+low],[32,47+low],[37,44+low],[43+body,44+low],
    [50+body,48+low],[53+body,57+low],[50+body,68+low],[42,73+low],
    [34,71+low],[29,68+low],[23,72+low],[17,65+low],[15,58+low]]);
  poly(gray,[[18,53+low],[25,49+low],[32,50+low],[38,46+low],[43+body,46+low],
    [49+body,50+low],[51+body,58+low],[48+body,66+low],[41,70+low],[34,68+low],
    [29,65+low],[24,69+low],[19,63+low],[17,58+low]]);
  poly('shade',[[18,60+low],[24,63+low],[30,59+low],[34,64+low],[43,61+low],
    [50+body,57+low],[47+body,66+low],[41,70+low],[34,68+low],[29,65+low],[24,69+low]]);
  poly('light',[[19,54+low],[26,50+low],[31,52+low],[37,48+low],[40,49+low],
    [47+body,48+low],[43+body,53+low],[36,55+low],[30,54+low],[25,57+low]]);
  poly('pale',[[41,57+low],[48+body,52+low],[50+body,58+low],[46+body,65+low],
    [42,68+low],[37,66+low],[42,63+low]]);
  // Distinct jagged forehead, triangular ears, cheek ruff and long angular muzzle.
  const hx = 0+head, hy = low + (p.charge?4:0);
  const hpoly = (c, arr) => poly(c,arr.map(([x,y])=>[x+hx,y+hy]));
  const hbox = (x,y,w,h,c) => box(x+hx,y+hy,w,h,c);
  const hdot = (x,y,c) => dot(x+hx,y+hy,c);
  hpoly('ink',[[38,49],[39,43],[39+(p.charge?1:0),32+(p.charge?8:0)],
    [47,38],[51,38],[55,30+(p.charge?9:0)],[58,42],[62,45],
    [p.stretch?64:65,47],[p.stretch?65:66,54],[61,58],[55,59],[50,65],[45,62],[40,63],[42,57]]);
  hpoly('shade',[[41,47],[41,36+(p.charge?6:0)],[46,40],[51,40],[55,34+(p.charge?7:0)],
    [56,43],[60,47],[64,48],[64,53],[60,56],[54,57],[50,62],[46,59],[43,60]]);
  hpoly(gray,[[41,47],[45,41],[51,40],[55,42],[60,46],[61,50],[53,53],[50,58],[44,57]]);
  hpoly('light',[[43,45],[47,42],[52,42],[56,45],[53,47],[48,47],[45,50]]);
  hpoly('ear',[[42,39+(p.charge?5:0)],[45,42],[42,44]]);
  hpoly('ear',[[55,36+(p.charge?6:0)],[56,44],[53,42]]);
  hpoly('pale',[[48,52],[53,51],[58,51],[64,50],[64,53],[60,56],[54,56],[50,60],[46,57]]);
  hbox(62,48,3,3,'nose');
  hbox(52,46,5,3,'ink'); hbox(53,47,3,2,'amber'); hdot(55,47,'ink');
  if (p.open) {
    hpoly('ink',[[52,53],[64,53],[61,59],[55,58],[52,56]]);
    hbox(59,54,2,2,'white'); hbox(55,56,4,1,'tongue');
  } else hbox(55,54,8,1,'shade');
  leg(25,67+low,nearRearX,planted-(stride>0&&!p.stretch?lift:0),true,false);
  leg(47+body,66+low,nearFrontX,planted-(stride<0&&!p.stretch?lift:0),false,false);
}

function face(buf,p,back) {
  const low = p.low ?? -(p.rise ?? 0), stride=p.stride??0, leap=p.leap??0;
  const gray=p.recoil?'recoil':'gray';
  const poly=(c,a)=>polygon(buf,c,a);
  const box=(x,y,w,h,c)=>rect(buf,x,y,w,h,colors[c]);
  const ground=84-leap;
  const belly=(y)=>Math.min(y+low,ground-2);
  const foot = (x,y,far) => {
    // Angled shoulder/hock and narrow wrist; avoid squared humanoid arms.
    const inwards=x<36?1:-1, hip=x+inwards*(far?6:2), knee=x+inwards*2;
    poly('ink',[[hip-5,y-18],[hip+5,y-18],[knee+3,y-11],[x+2,y-5],
      [x+4,y-3],[x+4,y],[x-4,y],[x-5,y-3],[x-3,y-6],[knee-4,y-11]]);
    poly(far?'shade':gray,[[hip-3,y-16],[hip+3,y-16],[knee+1,y-10],[x+1,y-5],
      [x+2,y-2],[x-2,y-2],[x-2,y-6],[knee-2,y-11]]);
    if(!far){
      poly('light',[[hip-3,y-15],[hip-1,y-15],[knee-1,y-10],[x-1,y-5],[x-2,y-6]]);
      box(x-2,y-2,4,1,'pale');
    }
  };
  const spread=p.stretch?6:0, shift=Math.sign(stride)*2;
  // Hind and forepaws are separate groups in depth, no two-legged silhouette.
  foot(20-spread,ground-7-(stride<0?3:0),true);
  foot(51+spread,ground-7-(stride>0?3:0),true);
  if(!back) {
    poly('ink',[[26,52+low],[20,40+low],[14,37+low],[8,41+low],[10,46+low],[16,48+low],[20,54+low],[27,57+low]]);
    poly('shade',[[25,51+low],[18,41+low],[14,39+low],[10,42+low],[12,45+low],[17,46+low],[22,53+low]]);
    poly('light',[[12,41+low],[15,40+low],[20,43+low],[17,45+low],[12,44+low]]);
  }
  poly('ink',[[25,47+low],[32,42+low],[40,43+low],[46,47+low],[53,55+low],
    [53,67+low],[46,belly(73)],[41,belly(72)],[36,belly(77)],[30,belly(72)],[24,belly(73)],[19,65+low],[20,55+low]]);
  poly(gray,[[26,49+low],[32,44+low],[39,45+low],[45,49+low],[51,56+low],
    [51,66+low],[45,belly(71)],[41,belly(69)],[36,belly(74)],[31,belly(70)],[25,belly(71)],[21,64+low],[22,56+low]]);
  poly('shade',[[22,59+low],[27,64+low],[29,belly(69)],[36,belly(73)],[42,belly(68)],[49,61+low],[49,66+low],[45,belly(71)],[41,belly(69)],[36,belly(74)],[31,belly(70)],[25,belly(71)],[21,64+low]]);
  if (back) {
    poly('light',[[25,52+low],[30,48+low],[36,49+low],[42,48+low],[47,53+low],[42,56+low],[36,54+low],[29,57+low]]);
    const y=47+low-(p.charge?3:0);
    poly('ink',[[24,y+4],[21,y-12],[31,y-8],[36,y-10],[43,y-8],[50,y-13],
      [48,y+4],[49,y+8],[43,y+14],[29,y+14],[23,y+8]]);
    poly(gray,[[26,y+4],[24,y-8],[31,y-5],[36,y-8],[43,y-5],[47,y-9],
      [46,y+5],[47,y+8],[42,y+12],[30,y+12],[25,y+8]]);
    poly('light',[[27,y+2],[32,y-3],[40,y-3],[45,y+2],[41,y+6],[31,y+5]]);
  } else {
    poly('pale',[[24,57+low],[30,56+low],[36,60+low],[42,56+low],[48,57+low],
      [46,65+low],[42,belly(69)],[36,belly(73)],[30,belly(68)],[26,64+low]]);
    const y=Math.min(52+low+(p.charge?4:0),ground-20);
    poly('ink',[[21,y+2],[21,y-10+(p.charge?4:0)],[24,y-22+(p.charge?8:0)],
      [32,y-14],[39,y-14],[47,y-22+(p.charge?8:0)],[50,y-10+(p.charge?4:0)],
      [50,y+2],[45,y+7],[43,y+15],[36,y+19],[28,y+15],[26,y+7]]);
    poly(gray,[[23,y+2],[23,y-9+(p.charge?3:0)],[25,y-18+(p.charge?6:0)],
      [32,y-12],[39,y-12],[46,y-18+(p.charge?6:0)],[48,y-9+(p.charge?3:0)],
      [48,y+2],[43,y+6],[41,y+13],[36,y+16],[30,y+13],[28,y+6]]);
    poly('ear',[[25,y-15+(p.charge?4:0)],[29,y-10],[24,y-8+(p.charge?3:0)]]);
    poly('ear',[[46,y-15+(p.charge?4:0)],[43,y-10],[47,y-8+(p.charge?3:0)]]);
    poly('light',[[26,y-7],[32,y-10],[39,y-10],[45,y-7],[41,y-3],[36,y-5],[31,y-3]]);
    poly('pale',[[26,y+4],[31,y+2],[36,y+7],[41,y+2],[45,y+4],[42,y+11],[36,y+15],[30,y+11]]);
    box(27,y-2,6,3,'ink');box(39,y-2,6,3,'ink');box(28,y-1,3,2,'amber');box(41,y-1,3,2,'amber');
    box(33,y+7,7,4,'nose'); box(34,y+7,2,1,'light');
    if(p.open){box(31,y+12,11,3,'ink');box(32,y+12,2,2,'white');box(39,y+12,2,2,'white');}
    else box(32,y+12,9,1,'shade');
  }
  foot(28-spread+shift,ground-(stride>0?3:0),false);
  foot(43+spread-shift,ground-(stride<0?3:0),false);
  if(back) {
    const y=Math.min(64+low,ground-21);
    poly('ink',[[33,y],[40,y],[44,y+8],[42,ground-5],[35,ground-1],[31,y+12]]);
    poly('shade',[[34,y+2],[39,y+2],[42,y+8],[40,ground-6],[35,ground-3],[33,y+12]]);
    poly('light',[[35,y+4],[38,y+4],[40,y+8],[39,ground-8],[36,ground-5]]);
  }
}

export function forestWolfFrame(row,col) {
  if (!Number.isInteger(row)||row<0||row>=4||!Number.isInteger(col)||col<0||col>=16)
    throw new RangeError('forest wolf frame outside atlas');
  const b=makeBuf(WOLF_FRAME.width,WOLF_FRAME.height), p=poses[col];
  if(row<2) face(b,p,row===1);
  else { side(b,p); if(row===2) mirrorFrame(b,0,0,b.w,b.h); }
  return b;
}
export function forestWolfSheet() {
  const {width,height,columns,rows}=WOLF_FRAME, sheet=makeBuf(width*columns,height*rows);
  for(let r=0;r<rows;r++) for(let c=0;c<columns;c++)
    blit(sheet,forestWolfFrame(r,c),c*width,r*height);
  return sheet;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const target=process.argv[2]??'public/assets/monsters/forest_wolf.png';
  writePng(target,forestWolfSheet());
}
