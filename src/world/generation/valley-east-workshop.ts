// Ground-only archaeology on the original east bank of the Faded Valley.
// The former pigment court and dry runoff apron are non-interactive: no
// upright objects, new walls, hazards, spawns, collision or rewards.
import { TILE,VALLEY } from '../../data';
import { T,hash2 } from './tiles';
type Mark='court'|'drainage'|'trace';
type Cell=Readonly<{x:number;z:number;tile:number;mark:Mark}>;
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
const dry=(t:number)=>t<=T.FOREST||t===T.FLOWERS||t===T.DIRT||t===T.DIRT_DARK||t===T.COBBLE||t===T.COBBLE_DARK||t===T.STONE||t===T.STONE_DARK;
const seg=(x:number,z:number,ax:number,az:number,bx:number,bz:number)=>{
 const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
 return Math.hypot(x-ax-dx*t,z-az-dz*t);
};
const oval=(x:number,z:number,cx:number,cz:number,rx:number,rz:number)=>1-Math.hypot((x-cx)/rx,(z-cz)/rz);
// All surfaces use continuous world coordinates; noise is applied to the
// local perimeter, not to the entire cell, so tile/chunk seams do not appear.
function depth(mark:Mark,x:number,z:number){
 if(mark==='court')return Math.max(oval(x,z,70.9,44.9,3.64,2.58),oval(x,z,72.5,45.7,1.8,1.6));
 if(mark==='drainage')return Math.max(oval(x,z,65.9,57.6,3.12,2.42),oval(x,z,67.7,58.6,1.5,1.5));
 return Math.max(.36-seg(x,z,66,48.8,68.2,46.9),.42-seg(x,z,62,57.2,64.2,57.4));
}
export function valleyEastWorkshopMark(x:number,z:number):Mark|null{
 let mark:Mark|null=null;
 if(x>=67&&x<=74&&z>=42&&z<=47)mark='court';
 else if(x>=63&&x<=69&&z>=55&&z<=60)mark='drainage';
 else if(x>=65&&x<=68&&z>=46&&z<=49||x>=61&&x<=63&&z>=56&&z<=58)mark='trace';
 if(!mark)return null;
 // Reject candidate cells without actual continuous surface. This prevents
 // nominal painted cells that contain no mark and keeps the playable route intact.
 for(let j=0;j<16;j+=2)for(let i=0;i<16;i+=2)if(depth(mark,x+(i+.5)/16,z+(j+.5)/16)>.07)return mark;
 return null;
}
export function valleyEastWorkshopCells(input:Input):readonly Cell[]{
 const out:Cell[]=[];
 for(let z=42;z<=60;z++)for(let x=61;x<=74;x++){
  const mark=valleyEastWorkshopMark(x,z),tile=input.getG(x,z);
  if(mark&&dry(tile)&&!input.query.circleBlocked(x*TILE+8,z*TILE+8,6))out.push({x,z,tile,mark});
 }
 return out;
}
export function paintValleyEastWorkshopCell(c:CanvasRenderingContext2D,cell:Cell){
 const {x,z,mark}=cell,u=x*TILE,v=z*TILE;
 const B=(color:string,i:number,j:number,w:number,h:number)=>{
  c.fillStyle=color;c.fillRect(u+i,v+j,w,h);
 };
 // Every sub-pixel of the authored ground pattern is sampled in the same
 // global coordinates. Muted ash and clay expose the original HD grass.
 const color=(i:number,j:number)=>{
  const px=x+(i+.5)/16,pz=z+(j+.5)/16;
  const n=hash2(u+i,v+j),d=depth(mark,px,pz)+(n-.5)*.13;
  if(d<=0)return '';
  if(mark==='trace')return d<.1?'rgba(114,116,119,.20)':n>.91?'rgba(150,144,136,.38)':'rgba(118,110,109,.34)';
  if(d<.10)return 'rgba(112,119,127,.22)';
  if(d<.22)return 'rgba(114,114,125,.39)';
  // Broken, old flagstone seams. The interior is not a square tiled stamp:
  // seams stagger between rows and only parts of old tiles remain visible.
  const row=Math.floor((v+j)/11),gx=u+i+(row%2)*13,gy=v+j;
  const seam=gx%24<1.4||gy%11===0;
  const fracture=hash2(Math.floor(gx/24)*7,row*11);
  if(seam&&fracture>.23&&d>.30&&n>.30)return 'rgba(65,70,82,.58)';
  if(mark==='court'){
    // Dried mineral dyes beneath the stone dust of the former painting yard.
    // No glowing markers, full circles or collectible silhouettes.
    const rose=oval(px,pz,69.15,44.05,1.72,.64);
    const blue=oval(px,pz,71.0,44.85,1.90,.59);
    const gold=oval(px,pz,72.0,46.0,1.45,.59);
    const pigment=Math.max(rose,blue,gold)+(n-.5)*.29;
    if(pigment>.06&&d>.2){
      if(rose>=blue&&rose>=gold)return pigment>.35?'rgba(142,111,119,.82)':'rgba(134,109,114,.47)';
      if(blue>=gold)return pigment>.35?'rgba(102,134,144,.82)':'rgba(98,117,130,.48)';
      return pigment>.35?'rgba(161,143,108,.78)':'rgba(132,121,104,.48)';
    }
  }else{
    // Dried runoff and sediment on recessed flat slabs, a subtle gradient
    // of faded grey-blue / ochre, not a river or new traversability rule.
    const run=Math.min(seg(px,pz,63.6,57.0,67.8,57.9),seg(px,pz,64.2,58.4,68.2,59.0));
    if(run<.09&&d>.30)return 'rgba(90,100,113,.48)';
    if(run<.19&&n>.55&&d>.23)return 'rgba(156,137,105,.38)';
  }
  if(n>.94)return 'rgba(162,157,157,.45)';
  if(n<.07)return 'rgba(77,86,101,.40)';
  return fracture>.33?'rgba(127,132,140,.72)':'rgba(112,117,131,.66)';
 };
 for(let j=0;j<16;j++){
  let prev='',start=0;
  for(let i=0;i<=16;i++){
   const next=i===16?'':color(i,j);
   if(next!==prev){if(prev)B(prev,start,j,i-start,1);prev=next;start=i;}
  }
 }
 // Distinct clipped masonry remnants in world pixels. Broken low slabs
 // flank the drying ribbons and old runoff grooves; no continuous upright wall.
 const F=(color:string,ax:number,az:number,w:number,h:number)=>{
  const xx=Math.max(u,ax),zz=Math.max(v,az),xe=Math.min(u+16,ax+w),ze=Math.min(v+16,az+h);
  if(xe>xx&&ze>zz)B(color,xx-u,zz-v,xe-xx,ze-zz);
 };
 const slab=(ax:number,az:number,w:number,h:number)=>{
  // Two muted planes with broken corner and staggered seam, sunk in grass.
  F('rgba(55,65,78,.72)',ax+1,az+1,w,h);
  F('#7d8490',ax,az,w,h-1);
  F('#a0a2aa',ax+1,az,w-3,1);
  if(w>10)F('#606a7b',ax+Math.floor(w*.58),az+2,1,h-3);
  F('#748174',ax+w-3,az+h-3,2,2);
 };
 if(mark==='court'){
  const ox=67*TILE,oz=42*TILE;
  for(const [dx,dz,w,h] of [[24,11,18,5],[44,11,19,5],[67,12,15,5],[93,19,13,5],
   [8,29,6,18],[9,51,7,15],[25,77,20,5],[49,80,14,5],[70,78,22,5],[100,62,5,12]])slab(ox+dx,oz+dz,w,h);
  // Partly surviving recess edging around three asymmetric drying bands,
  // left half missing; pigment can be seen through the old sunken surface.
  for(const [dx,dz,w,h] of [[30,26,22,3],[54,26,10,3],[42,47,20,3],[65,47,18,3],[62,66,19,3],[86,66,12,3]]){
   F('rgba(66,72,84,.72)',ox+dx,oz+dz,w,h);F('rgba(156,151,153,.62)',ox+dx+1,oz+dz,w-2,1);
  }
 }else if(mark==='drainage'){
  const ox=63*TILE,oz=55*TILE;
  for(const [dx,dz,w,h] of [[11,24,15,5],[29,23,17,5],[53,23,16,5],[74,25,15,5],
   [18,49,17,5],[41,50,14,5],[60,51,18,5],[82,51,12,5]])slab(ox+dx,oz+dz,w,h);
  // Flat stains running between the old channels.
  F('rgba(89,122,133,.45)',ox+27,oz+35,23,2);
  F('rgba(146,129,99,.40)',ox+57,oz+40,18,2);
 }
 // Sparse, half-buried stone pieces with chipped faces, confined to the
 // footprint. These lie flat, unlike upright world obstacle sprites.
 if(mark!=='trace'){
  const n=hash2(x*31,z*13);
  if(n>.65){
   const i=4+Math.floor(n*3),j=5+Math.floor(n*5);
   if(depth(mark,x+i/16,z+j/16)>.40){
    B('rgba(86,91,105,.55)',i,j,5,3);
    B('rgba(159,158,164,.50)',i,j,4,1);
    B('rgba(120,124,133,.54)',i+1,j+1,3,1);
   }
  }
 }
}
export function createValleyEastWorkshopPainter(input:Input){
 const cells=new Map(valleyEastWorkshopCells(input).map(a=>[a.z*VALLEY.size+a.x,a]));
 return (c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
  if(x<61||x>74||z<42||z>60)return;
  const a=cells.get(z*VALLEY.size+x);if(a&&a.tile===tile)paintValleyEastWorkshopCell(c,a);
 };
}
