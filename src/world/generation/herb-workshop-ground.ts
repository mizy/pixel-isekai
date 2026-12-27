import { TILE,type Building } from '../../data';
import { forestGround } from './forest-watchpost';
import { isHerbWorkshop,HERB_WORKSHOP_TRAILS,HERB_WORKSHOP_PADS } from './herb-workshop';
import { NS,hash2 } from './tiles';
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean};buildings:readonly Building[]};
type Cell=Readonly<{x:number;z:number;tile:number;mark:'track'|'mat'}>;
const cover=(x:number,z:number,r:readonly number[])=>x>=r[0]!&&x<r[0]!+r[2]!&&z>=r[1]!&&z<r[1]!+r[3]!;
export function herbWorkshopCells(input:Input):readonly Cell[]{
 if(!input.buildings.some(isHerbWorkshop))return [];
 const cells:Cell[]=[];
 for(let z=190;z<=200;z++)for(let x=145;x<=157;x++){
  const tile=input.getG(x,z);
  if(!forestGround(tile)||input.query.circleBlocked(x*TILE+8,z*TILE+8,6))continue;
  if(HERB_WORKSHOP_PADS.some(r=>cover(x,z,r)))cells.push({x,z,tile,mark:'mat'});
  else if(HERB_WORKSHOP_TRAILS.some(r=>cover(x,z,r)))cells.push({x,z,tile,mark:'track'});
 }
 return cells;
}
export function createHerbWorkshopGroundPainter(input:Input){
 const planned=new Map(herbWorkshopCells(input).map(cell=>[cell.z*NS+cell.x,cell]));
 return(c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
  if(x<145||x>157||z<190||z>200)return;
  const cell=planned.get(z*NS+x);if(!cell||cell.tile!==tile)return;
  const u=x*TILE,v=z*TILE,n=Math.floor(hash2(x*11,z*31)*4);
  const B=(color:string,dx:number,dy:number,w:number,h:number)=>{
   c.fillStyle=color;c.fillRect(u+dx,v+dy,w,h);
  };
  const adjacent=(dx:number,dz:number)=>planned.has((z+dz)*NS+x+dx);
  const l=adjacent(-1,0)?0:2,r=adjacent(1,0)?16:14,t=adjacent(0,-1)?0:2,b=adjacent(0,1)?16:14;
  B('rgba(86,74,48,.35)',l,t,r-l,b-t);
  B('rgba(133,108,66,.58)',l,t+1,r-l,b-t-2);
  B('rgba(133,108,66,.47)',l+1,t,r-l-2,b-t);
  B('rgba(172,144,88,.48)',4+n,6,3,1);
  B('rgba(85,71,43,.44)',9,10+n%2,4,1);
  if(l>0)B('rgba(86,110,52,.41)',l,t+2+n,2,3);
  if(r<16)B('rgba(86,110,52,.41)',r-2,t+7-n%2,2,3);
  if(t>0)B('rgba(86,110,52,.38)',l+3+n,t,4,1);
  if(b<16)B('rgba(86,110,52,.38)',l+5,b-1,4,1);
  if(cell.mark==='mat'){
   // Flat, old fibre mat with muted dried plant strips, not luminous
   // moonlight-grass pickups or an additional solid drying rack.
   B('#7f6d4a',2,5,12,8);B('#9e8860',3,6,10,6);
   B('#6c6046',3,8,10,1);B('#766c4b',4,11,8,1);
   B('#9c9270',4,6,3,1);B('#817e58',9,10,3,1);
  }
 };
}
