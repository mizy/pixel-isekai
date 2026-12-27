// Remains of the original dungeon approach, painted only on the existing
// legal ground. The live entrance, return point, anchor and guards are
// owned by the world and interaction domains; this adds no geometry.
import { TILE } from '../../data';
import { forestGround } from './forest-watchpost';
import { NS,T,hash2 } from './tiles';

type Mark='path'|'paving'|'remnant';
type Cell=Readonly<{x:number;z:number;tile:number;mark:Mark}>;
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
const dry=(tile:number)=>forestGround(tile)||tile===T.DIRT||tile===T.DIRT_DARK;
export function dungeonForecourtMark(x:number,z:number):Mark|null{
  if(z<157||z>159||x<314||x>321)return null;
  // The central passage joins the original road at z160 without touching it.
  if(x>=317&&x<=319)return 'path';
  if(z===157&&x>=315&&x<=321)return 'paving';
  if(z===158&&(x===316||x===320||x===315||x===321))return 'paving';
  if(z===159&&(x===316||x===320))return 'remnant';
  if(z===158&&x===314)return 'remnant';
  return null;
}

export function dungeonForecourtCells(input:Input):readonly Cell[]{
  const cells:Cell[]=[];
  for(let z=157;z<=159;z++)for(let x=314;x<=321;x++){
    const mark=dungeonForecourtMark(x,z),tile=input.getG(x,z);
    if(mark&&dry(tile)&&!input.query.circleBlocked(x*TILE+8,z*TILE+8,6))
      cells.push({x,z,tile,mark});
  }
  return cells;
}

export function paintDungeonForecourtCell(c:CanvasRenderingContext2D,cell:Cell,adjacent:(dx:number,dz:number)=>boolean){
  const {x,z,mark}=cell,u=x*TILE,v=z*TILE,n=Math.floor(hash2(x*19,z*13)*4);
  const B=(color:string,dx:number,dy:number,w:number,h:number)=>{
    c.fillStyle=color;c.fillRect(u+dx,v+dy,w,h);
  };
  // Gravel remains flat and attenuated, no glowing signs or raised paving.
  const l=adjacent(-1,0)?0:2,r=adjacent(1,0)?16:14;
  const t=adjacent(0,-1)?0:2,b=adjacent(0,1)||mark==='path'&&z===159?16:13;
  B('rgba(72,72,66,.31)',l,t,r-l,b-t);
  B('rgba(99,94,84,.36)',l,t+1,r-l,b-t-2);
  // The arch itself is blue-purple stone; muted slate with varied fractured
  // shapes avoids the regular, bright grid that reads as a new tile system.
  const slate=['#656775','#6a6975','#5f636e','#6d6c75'][n]!;
  const light=['#777783','#787680','#727681','#7f7c83'][n]!;
  if(mark==='path'){
    const a=1+n%2,d=3+(n%3);
    B('rgba(61,62,68,.70)',a,2,13-a,10);
    B(slate,a+1,2,12-a,9);
    B(light,a+2,2,8-a,1);
    B('#585b65',d,8,6,1);B('#585b65',d+5,5,1,4);
    if((x+z)%2===0){B(slate,5,12,8,3);B(light,6,12,4,1);}
    else{B(slate,1,11,6,4);B(light,2,11,3,1);}
  }else if(mark==='paving'){
    const w=8+n,h=7+n%3,dx=2+n%2;
    B('rgba(61,62,68,.64)',dx,3,w,h+2);
    B(slate,dx,3,w,h);B(light,dx+1,3,w-3,1);
    B('#535960',dx+2,7,Math.min(5,w-2),1);
    B('#687056',dx,3+h-2,3,2);
    if(n%2===0)B('#777568',11,12,3,1);
  }else{
    B(slate,3,5,6+n%2,3);B(light,4,5,4,1);
    B('#636957',9,10,4,2);
  }
}

export function createDungeonForecourtPainter(input:Input){
  const planned=new Map(dungeonForecourtCells(input).map(c=>[c.z*NS+c.x,c]));
  return (c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
    if(x<314||x>321||z<157||z>159)return;
    const cell=planned.get(z*NS+x);
    if(cell&&cell.tile===tile)paintDungeonForecourtCell(c,cell,(dx,dz)=>planned.has((z+dz)*NS+x+dx));
  };
}
