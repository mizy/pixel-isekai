// Fully collapsed foundations of the western settlement; they are ground
// history, not new structures, walls, entrances or collectible objects.
import { TILE,VALLEY } from '../../data';
import { T,hash2 } from './tiles';
type Mark='stone-edge'|'stone-floor'|'scuffed-hearth'|'yard-edge'|'yard-board'|'yard-dust'|'trace';
type Cell=Readonly<{x:number;z:number;tile:number;mark:Mark}>;
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
const dry=(tile:number)=>tile<=T.FOREST||tile===T.FLOWERS||tile===T.COBBLE||tile===T.COBBLE_DARK||tile===T.DIRT||tile===T.DIRT_DARK;

// Both footprints are outside the original arrival basin and main fork.
// The northern room has broken stone edges and a disused dark hearth; the
// southern old work yard has sparse boards and open soil, not a second house.
export function valleyWestVillageMark(x:number,z:number):Mark|null{
 if(x>=21&&x<=25&&z>=53&&z<=56){
  if((z===53&&x!==24)||(x===21&&z!==55)||(x===25&&z!==54)||(z===56&&x!==22&&x!==24))return 'stone-edge';
  if(x===23&&z===54)return 'scuffed-hearth';
  return 'stone-floor';
 }
 if(x>=19&&x<=24&&z>=69&&z<=72){
  if((z===69&&(x===19||x===20||x===24))||(z===72&&(x===19||x===23||x===24))||
    (x===19&&z===70)||(x===24&&z===71))return 'yard-edge';
  if((z===70&&x>=20&&x<=22)||(z===71&&x>=21&&x<=23))return 'yard-board';
  return 'yard-dust';
 }
 if((x===22||x===23)&&z>=57&&z<=60&&(x+z)%3!==0)return 'trace';
 if((x===21||x===22)&&z===68)return 'trace';
 return null;
}

export function valleyWestVillageCells(input:Input):readonly Cell[]{
 const cells:Cell[]=[];
 for(let z=53;z<=72;z++)for(let x=19;x<=25;x++){
  const mark=valleyWestVillageMark(x,z),tile=input.getG(x,z);
  if(mark&&dry(tile)&&!input.query.circleBlocked(x*TILE+8,z*TILE+8,6))cells.push({x,z,tile,mark});
 }
 return cells;
}

export function paintValleyWestVillageCell(c:CanvasRenderingContext2D,cell:Cell,adjacent:(dx:number,dz:number)=>boolean){
 const {x,z,mark}=cell,u=x*TILE,v=z*TILE,n=Math.floor(hash2(x*17,z*31)*4);
 const B=(color:string,dx:number,dy:number,w:number,h:number)=>{
  c.fillStyle=color;c.fillRect(u+dx,v+dy,w,h);
 };
 // Fixed world-space forms are clipped independently into each old dry
 // cell, so no cache/chunk or view boundaries introduce new overdraw.
 const l=adjacent(-1,0)?0:2+n%2,r=adjacent(1,0)?16:13+n%2;
 const t=adjacent(0,-1)?0:2+n%2,b=adjacent(0,1)?16:13+n%2;
 const northern=z<=56,trace=mark==='trace';
 const wash=trace?'rgba(113,120,128,.15)':northern?'rgba(95,105,123,.29)':'rgba(121,116,108,.25)';
 B(wash,l,t,r-l,b-t);
 B(northern?'rgba(135,139,150,.15)':'rgba(147,137,125,.15)',l+1,t+1,r-l-2,b-t-2);
 if(trace){
  B('rgba(130,131,139,.33)',3+n%2,5,6,2);
  B('rgba(100,110,118,.31)',9,10,3,1);return;
 }
 const ox=(northern?21:19)*TILE,oy=(northern?53:69)*TILE;
 const F=(color:string,dx:number,dy:number,w:number,h:number)=>{
   const x0=Math.max(u,ox+dx),y0=Math.max(v,oy+dy);
   const x1=Math.min(u+16,ox+dx+w),y1=Math.min(v+16,oy+dy+h);
   if(x1>x0&&y1>y0)B(color,x0-u,y0-v,x1-x0,y1-y0);
 };
 if(northern){
   // Sunken stone house: laid flat fragments, interrupted perimeter, a
   // missing south side, and a cooled angular ash stain in one corner.
   F('rgba(100,112,131,.36)',9,10,61,43);
   F('rgba(100,112,131,.32)',17,7,46,5);
   const stone='#777e8a',seam='#626d7d',faint='#92939b',moss='#788375';
   for(const [dx,dy,w,h] of [[4,5,20,5],[28,5,15,5],[53,6,21,5],
     [5,13,5,16],[5,36,5,16],[69,15,6,14],[68,37,6,15],
     [9,51,20,6],[45,53,17,5],[66,51,8,5]]){
     F(stone,dx,dy,w,h);F(faint,dx+1,dy,w-2,1);
     if(w>=10)F(seam,dx+Math.floor(w/2),dy+1,1,h-2);
   }
   for(const [dx,dy,w,h] of [[14,17,15,8],[34,15,13,7],[15,31,13,7],[33,34,19,8]]){
     F('rgba(128,132,145,.49)',dx,dy,w,h);
     F('rgba(157,158,166,.30)',dx+1,dy,w-3,1);
     F(seam,dx+3,dy+h-1,w-5,1);
   }
   F('rgba(71,75,87,.40)',53,21,10,13);F('#777783',52,20,12,3);
   F('#75767b',54,22,8,2);F('#666c77',57,24,4,6);
   F(moss,10,48,6,2);F(moss,21,9,6,1);F(moss,64,46,5,2);
 }else{
   // A former open work court. Continuous, sunken plank fragments differ
   // from the north house; scattered remains and grass gaps are not a fence.
   F('rgba(139,129,117,.24)',12,14,71,37);
   const board='#86807c',shadow='#716f74',edge='#99918a';
   for(const [dx,dy,w,h] of [[6,8,20,5],[29,8,10,5],[73,9,15,4],
     [8,45,11,4],[64,52,19,4],[79,46,9,4]]){
     F('#797b82',dx,dy,w,h);F('#929298',dx+1,dy,w-3,1);
   }
   for(const [dx,dy,w,h] of [[15,23,23,4],[43,23,29,4],[18,30,13,4],
     [35,31,29,4],[70,30,13,4],[23,39,25,4],[54,40,20,4]]){
     F(board,dx,dy,w,h);F(edge,dx+1,dy,w-3,1);
     F(shadow,dx+Math.floor(w/2),dy+1,1,h-1);
   }
   F('rgba(102,111,112,.37)',19,47,17,4);
   F('rgba(129,126,119,.42)',49,12,12,4);
   F('#75806f',8,28,4,2);F('#75806f',74,44,6,1);
 }
}

export function createValleyWestVillagePainter(input:Input){
 const planned=new Map(valleyWestVillageCells(input).map(c=>[c.z*VALLEY.size+c.x,c]));
 return(c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
  if(x<19||x>25||z<53||z>72)return;
  const cell=planned.get(z*VALLEY.size+x);
  if(cell&&cell.tile===tile)paintValleyWestVillageCell(c,cell,(dx,dz)=>planned.has((z+dz)*VALLEY.size+x+dx));
 };
}
