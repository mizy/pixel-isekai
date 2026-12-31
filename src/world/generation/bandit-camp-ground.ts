// The camp's second tent has collapsed. The old fabric and worn paths are
// static ground art, never new interactables, obstacles, light or encounter data.
import { TILE } from '../../data';
import type { EnvAssets } from '../../assets';
import { forestGround } from './forest-watchpost';
import { NS, T, hash2 } from './tiles';

type Mark = 'track' | 'clearing' | 'cloth-left' | 'cloth-right' | 'debris';
type Input = { getG(x:number,z:number):number; query:{circleBlocked(x:number,y:number,r:number):boolean}; env?:EnvAssets|null };
type Cell = Readonly<{x:number;z:number;tile:number;mark:Mark}>;
const dry=(tile:number)=>forestGround(tile)||tile===T.DIRT||tile===T.DIRT_DARK;
const protectedCell=(x:number,z:number)=>
  (x===300&&z===176)||(x===300&&z>=179)||(x===306&&z===178);

// The actual north-south approach follows the walkable x300 corridor from
// the east-west road; lateral patches retain irregular grass and tree gaps.
export function banditCampMark(x:number,z:number):Mark|null {
  if(protectedCell(x,z))return null;
  if(z===174&&x===302)return 'cloth-left';
  if(z===174&&x===303)return 'cloth-right';
  if((z===175&&x===304)||(z===177&&x===303))return 'debris';
  if(x===300&&z>=163&&z<=175)return 'track';
  if(x===301&&z>=164&&z<=173&&z!==167)return 'track';
  if(z>=173&&z<=178){
    const left=z===173||z===178?299:297;
    const right=z===173||z===178?302:304;
    if(x>=left&&x<=right)return 'clearing';
  }
  return null;
}

export function banditCampCells(input:Input):readonly Cell[]{
  const available:Cell[]=[];
  for(let z=163;z<=178;z++)for(let x=297;x<=304;x++){
    const mark=banditCampMark(x,z),tile=input.getG(x,z);
    if(mark&&dry(tile)&&!input.query.circleBlocked(x*TILE+8,z*TILE+8,6))
      available.push({x,z,tile,mark});
  }
  // Only render a coherent two-tile cloth if both original cells are valid.
  const fullCloth=available.some(c=>c.mark==='cloth-left')&&available.some(c=>c.mark==='cloth-right');
  return available.filter(c=>fullCloth||(c.mark!=='cloth-left'&&c.mark!=='cloth-right'));
}

export function paintBanditCampCell(c:CanvasRenderingContext2D,cell:Cell,adjacent:(dx:number,dz:number)=>boolean,authoredCloth=false){
  const {x,z,mark}=cell,u=x*TILE,v=z*TILE,n=Math.floor(hash2(x*17,z*11)*4);
  const B=(color:string,dx:number,dy:number,w:number,h:number)=>{
    c.fillStyle=color;c.fillRect(u+dx,v+dy,w,h);
  };
  const l=adjacent(-1,0)?0:2,r=adjacent(1,0)?16:14;
  const t=adjacent(0,-1)?0:2+n%2,b=adjacent(0,1)?16:14-n%2;
  const soil=mark==='track'?'rgba(123,99,61,.74)':'rgba(119,96,62,.65)';
  B('rgba(82,73,44,.49)',l,t,r-l,b-t); B(soil,l,t+1,r-l,b-t-2);
  B(soil,l+1,t,r-l-2,b-t);
  if(l>0)B('rgba(89,104,56,.40)',l,t+3+(n%2),2,4);
  if(r<16)B('rgba(89,104,56,.40)',r-2,t+7-(n%2),2,4);
  B('rgba(168,133,87,.39)',4+n,5,3,1);
  B('rgba(73,63,39,.44)',9,10+n%2,4,1);
  if(mark==='cloth-left'&&!authoredCloth){
    // A torn flat sheet: subdued canvas, ragged hems, fold lines rather
    // than a roof silhouette. A fallen pole lies flush with the cloth.
    B('#655b46',3,6,13,8);B('#9b9271',4,4,12,9);
    B('#aaa17f',7,3,9,2);B('#b4aa86',4,5,5,2);
    B('#766c55',8,6,2,5);B('#766c55',10,8,3,2);
    B('#b4aa86',11,5,5,2);B('#8d805f',13,9,3,4);
    B('#7a654a',2,12,5,1);B('#967d55',7,11,7,1);
    B('#7a654a',14,10,2,1);
  }
  if(mark==='cloth-right'&&!authoredCloth){
    B('#655b46',0,6,12,8);B('#9b9271',0,4,10,9);
    B('#aaa17f',0,3,7,2);B('#b4aa86',0,5,5,2);
    B('#766c55',4,6,2,5);B('#766c55',6,9,3,2);
    B('#aaa17f',9,6,2,3);B('#9b9271',10,10,3,2);
    B('#7a654a',0,10,4,1);B('#967d55',4,9,4,1);
    B('#7a654a',8,8,4,1);B('#75694d',13,5,2,1);
  }
  if(mark==='debris'){
    // Weathered scraps, no glint or pickup-sized gold discs.
    B('#644e39',3,10,8,2);B('#8b734f',5,9,6,1);
    B('#75674a',10,4,3,2);B('#99805a',10,4,2,1);
  }
}

// One continuous original ground texture follows the pre-existing legal route
// and clearing mask only. Old cloth/debris and protected region remain intact.
function paintTrackMaterial(c:CanvasRenderingContext2D,cell:Cell,adjacent:(dx:number,dz:number)=>boolean,env?:EnvAssets|null):boolean{
  if(cell.mark!=='track'&&cell.mark!=='clearing')return false;
  const art=env?.props['bandit-track-material-v1']?.[0]?.img;
  if(!env||env.hdScale!==3||!art||art.naturalWidth!==384||art.naturalHeight!==768)return false;
  const {x,z}=cell,u=x*TILE,v=z*TILE,n=Math.floor(hash2(x*17,z*11)*4);
  const l=adjacent(-1,0)?0:2,r=adjacent(1,0)?16:14;
  const t=adjacent(0,-1)?0:2+n%2,b=adjacent(0,1)?16:14-n%2;
  c.save();c.imageSmoothingEnabled=false;c.globalAlpha=.9;
  c.beginPath();c.rect(u+l,v+t,r-l,b-t);c.clip();
  c.drawImage(art,(x-297)*48,(z-163)*48,48,48,u,v,TILE,TILE);
  c.restore();return true;
}

export function createBanditCampGroundPainter(input:Input,authoredCloth=false){
  const planned=new Map(banditCampCells(input).map(c=>[c.z*NS+c.x,c]));
  return (c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
    if(x<297||x>304||z<163||z>178)return;
    const cell=planned.get(z*NS+x);
    if(!cell||cell.tile!==tile)return;
    const adjacent=(dx:number,dz:number)=>planned.has((z+dz)*NS+x+dx);
    if(!paintTrackMaterial(c,cell,adjacent,input.env))paintBanditCampCell(c,cell,adjacent,authoredCloth);
  };
}
