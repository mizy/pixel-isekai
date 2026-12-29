// Dry residue from the existing east-bank pigment court. The worn edge
// spills onto grass, not a new building, path, service or interactive marker.
import { TILE } from '../../data';
import { T,hash2 } from './tiles';
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
type Cell=Readonly<{x:number;z:number;tile:number;density:number}>;
const edgeCells=Object.freeze([
  [69,48,2],[70,48,3],[71,48,3],[72,48,2],[73,48,3],[74,48,2],[75,48,1],
  [75,47,2],[74,49,1],[70,49,1],
] as const);
const grass=(tile:number)=>tile===T.GRASS||tile===T.GRASS_TUFT||tile===T.GRASS_FLOWER;
export function valleyApproachCells(input:Input):readonly Cell[]{
  return edgeCells.flatMap(([x,z,density])=>{
    const tile=input.getG(x,z);
    return grass(tile)&&!input.query.circleBlocked(x*TILE+8,z*TILE+8,6)?[{x,z,tile,density}]:[];
  });
}
export function createValleyApproachPainter(input:Input){
  const plan=new Map(valleyApproachCells(input).map(m=>[m.x+','+m.z,m]));
  return (ctx:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
    const cell=plan.get(x+','+z);
    if(!cell||cell.tile!==tile)return;
    // Sparse pressed fibers and faded pigment specks have no outline, shadow,
    // icon or sparkle. Small irregular horizontal fragments read as soil.
    for(let i=0;i<cell.density;i++){
      const u=3+Math.floor(hash2(x*43+i,z*19)*9);
      const v=2+Math.floor(hash2(x*29,z*61+i)*10);
      const shade=hash2(x*11+i,z*31);
      ctx.fillStyle=shade>.66?'rgba(139,137,147,.46)':shade>.33?'rgba(154,146,128,.40)':'rgba(111,126,132,.46)';
      ctx.fillRect(x*TILE+u,z*TILE+v,3+(i%2),1);
      ctx.fillRect(x*TILE+u+1,z*TILE+v+1,2,1);
      if(i===0){ctx.fillStyle='rgba(159,151,137,.22)';ctx.fillRect(x*TILE+u-1,z*TILE+v-1,3,1);}
    }
  };
}
