import { TILE,type Building } from '../../data';
import type { EnvAssets } from '../../assets';
import { forestGround,isForestWatchpost,WATCHPOST_TRAILS,WATCHPOST_PADS } from './forest-watchpost';
import { NS,T,hash2 } from './tiles';
type Mark='worn'|'trail'|'board';
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean};buildings:readonly Building[];env?:EnvAssets|null};
type Cell={x:number;z:number;mark:Mark;tile:number};
function cover(x:number,z:number,rect:readonly number[]){
 return x>=rect[0]!&&x<rect[0]!+rect[2]!&&z>=rect[1]!&&z<rect[1]!+rect[3]!;
}
function campMark(x:number,z:number):Mark|null{
 // Broad irregular packed clearing, no circular boundary or direction arrows
 // that could be mistaken for a combat telegraph.
 if(z>=196&&z<=204){
  const width=z===196||z===204?2:z===197||z===203?3:4;
  if(x>=272-width&&x<=272+width)return 'worn';
 }
 return null;
}
export function forestCampCells(input:Input):readonly Cell[]{
 const hut=input.buildings.some(isForestWatchpost),cells:Cell[]=[];
 for(let z=189;z<=204;z++)for(let x=268;x<=285;x++){
  const tile=input.getG(x,z);
  if(!forestGround(tile)||input.query.circleBlocked(x*TILE+8,z*TILE+8,6))continue;
  let mark=campMark(x,z);
  if(hut&&WATCHPOST_TRAILS.some(r=>cover(x,z,r)))mark='trail';
  if(hut&&WATCHPOST_PADS.some(r=>cover(x,z,r)))mark='board';
  // Keep the ranger, anchor and night-only merchant's original tiles untouched.
  if(mark&&!(x===272&&(z===197||z===200))&&!(x===276&&z===200))cells.push({x,z,mark,tile});
 }
 return cells;
}
function paint(c:CanvasRenderingContext2D,cell:Cell,adjacent:(dx:number,dz:number)=>boolean){
 const {x,z,mark}=cell,u=x*TILE,v=z*TILE,n=Math.floor(hash2(x*13,z*11)*4);
 const B=(color:string,dx:number,dy:number,w:number,h:number)=>{
  c.fillStyle=color;c.fillRect(u+dx,v+dy,w,h);
 };
 if(mark==='board'){
  B('#564a38',0,2,16,12);B('#87744f',1,3,14,10);
  for(let i=3;i<13;i+=4){B('#bba172',1,i,14,1);B('#65573e',1,i+3,14,1);}
  B('#514b32',3,6,1,1);B('#54492e',12,10,1,1);return;
 }
 // The subdued, broken-edge soil joins the old path naturally and adds no
 // tile kind, collision, emitter, dynamic sprite or gameplay surface.
 const trail=mark==='trail';
 const l=adjacent(-1,0)?0:2,r=adjacent(1,0)?16:14;
 const t=adjacent(0,-1)?0:2+(n%2),b=adjacent(0,1)?16:14-(n%2);
 // Adjacent worn cells meet flush. Only the outside edge retains grass;
 // semi-opaque tints retain underlying earth texture instead of stone slabs.
 const base=trail?'rgba(125,92,54,.84)':'rgba(125,101,62,.77)';
 B('rgba(88,72,42,.52)',l,t,r-l,b-t);B(base,l,t+1,r-l,b-t-2);
 B(base,l+1,t,r-l-2,b-t);B('rgba(176,144,91,.44)',3+n,5,3,1);
 B('rgba(74,57,38,.48)',10,11-n,3,1);B('rgba(181,155,98,.4)',6,9,1,1);
 if(l>0||t>0)B('rgba(83,98,48,.64)',l,t,2,2);
}
// Single optional static continuous atlas; exact old local marks remain the
// authority for art coverage. Each tile samples its original world position,
// never repeats one miniature tile across the clearing.
function paintMaterial(c:CanvasRenderingContext2D,cell:Cell,adjacent:(dx:number,dz:number)=>boolean,env?:EnvAssets|null):boolean {
 const art=env?.props['forest-camp-material-v1']?.[0]?.img;
 if(!env||env.hdScale!==3||!art||art.naturalWidth!==624||art.naturalHeight!==672)return false;
 const {x,z,mark}=cell,u=x*TILE,v=z*TILE;
 if(mark==='board')return false; // existing threshold's wide boards are more legible
 const trail=mark==='trail',originX=trail?273:268,originZ=trail?189:196;
 const sx=(x-originX)*48,sy=(z-originZ)*48+(trail?432:0);
 if(sx<0||sx+48>(trail?624:432)||sy<(trail?432:0)||sy+48>(trail?672:432))return false;
 const n=Math.floor(hash2(x*13,z*11)*4);
 const l=adjacent(-1,0)?0:2,r=adjacent(1,0)?16:14;
 const t=adjacent(0,-1)?0:2+(n%2),b=adjacent(0,1)?16:14-(n%2);
 // Existing inset edge unchanged. Adjacent old marks meet without a seam.
 c.save();c.imageSmoothingEnabled=false;c.globalAlpha=.9;
 c.beginPath();c.rect(u+l,v+t,r-l,b-t);c.clip();
 c.drawImage(art,sx,sy,48,48,u,v,TILE,TILE);
 c.restore();return true;
}
export function createForestCampGroundPainter(input:Input){
 const cells=new Map(forestCampCells(input).map(cell=>[cell.z*NS+cell.x,cell]));
 return(c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
  if(x<268||x>285||z<189||z>204)return;
  const cell=cells.get(z*NS+x);if(!cell||cell.tile!==tile||tile===T.WATER)return;
  const adjacent=(dx:number,dz:number)=>cells.get((z+dz)*NS+x+dx)?.mark===cell.mark;
  if(!paintMaterial(c,cell,adjacent,input.env))paint(c,cell,adjacent);
 };
}
