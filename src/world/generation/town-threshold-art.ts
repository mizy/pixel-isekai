import type { EnvAssets } from '../../assets';
import { TILE } from '../../data';
import { NS, T, hash2 } from './tiles';

type Mark='drain-north'|'drain-east'|'drain-south'|'guild-wear'|'smithy-coal'|'tavern-wear'|'tower-step';
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
type Cell=Readonly<{x:number;z:number;tile:number;mark:Mark}>;
// Existing fountain perimeter and the four real service thresholds only.
// These are flat marks on their existing stone, not new paths or obstacles.
function thresholdMarks():readonly (readonly [number,number,Mark])[]{return [
  [154,162,'drain-north'],[155,162,'drain-north'],[157,163,'drain-east'],[157,165,'drain-east'],[155,166,'drain-south'],[156,166,'drain-south'],
  [151,155,'guild-wear'],[152,155,'guild-wear'],
  [172,151,'smithy-coal'],[173,151,'smithy-coal'],[173,152,'smithy-coal'],
  [172,180,'tavern-wear'],[173,180,'tavern-wear'],
  [146,179,'tower-step'],[147,179,'tower-step'],
];}
const stone=(t:number)=>t===T.STONE||t===T.STONE_DARK||t===T.COBBLE||t===T.COBBLE_DARK;
export function townThresholdCells(input:Input):readonly Cell[]{
  return thresholdMarks().flatMap(([x,z,mark])=>{
    const tile=input.getG(x,z);
    return stone(tile)&&!input.query.circleBlocked(x*TILE+8,z*TILE+8,6)?[{x,z,tile,mark}]:[];
  });
}
// Six original flat rune tiles immediately south of the known tower door.
// No new magic interaction, no update to the separate rune pulse pass.
export function towerForecourtCells(input:Input){
  const cells:{x:number;z:number}[]=[];
  for(let z=180;z<=181;z++)for(let x=145;x<=147;x++){
    if(input.getG(x,z)===T.RUNE&&!input.query.circleBlocked(x*TILE+8,z*TILE+8,6))cells.push({x,z});
  }
  return cells;
}
export function createTownThresholdPainter(input:Input&{env?:EnvAssets|null}){
  const tower=new Set(towerForecourtCells(input).map(c=>c.z*NS+c.x));
  const plan=new Map(townThresholdCells(input).map(c=>[c.z*NS+c.x,c]));
  return(c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
    if(tile===T.RUNE&&x>=145&&x<=147&&z>=180&&z<=181&&tower.has(z*NS+x)){
      const env=input.env,art=env?.props['tower-forecourt-mosaic-v1']?.[0]?.img;
      if(env?.hdScale===3&&art?.naturalWidth===144&&art.naturalHeight===96){
        c.save();c.imageSmoothingEnabled=false;
        c.drawImage(art,(x-145)*48,(z-180)*48,48,48,x*TILE,z*TILE,TILE,TILE);
        c.restore();
      }
      return; // no-op on missing/invalid atlas: original rune texture remains
    }
    if(x<144||x>174||z<151||z>180)return;
    const cell=plan.get(z*NS+x);if(!cell||cell.tile!==tile)return;
    const u=x*TILE,v=z*TILE;
    const B=(color:string,i:number,j:number,w:number,h:number)=>{c.fillStyle=color;c.fillRect(u+i,v+j,w,h)};
    if(cell.mark==='drain-north'||cell.mark==='drain-south'||cell.mark==='drain-east'){
      // A few discontinuous short drainage stones echo the original pavers.
      // They do not form a ring or resemble a directional/attack indicator.
      const vertical=cell.mark==='drain-east',edge=cell.mark==='drain-north'?12:1;
      const band=(i:number,j:number,w:number,h:number,color:string)=>vertical?B(color,j,i,h,w):B(color,i,j,w,h);
      band(3,edge,10,2,'rgba(43,42,50,.36)');
      band(3,edge-1>0?edge-1:0,10,1,'rgba(164,151,130,.34)');
      for(const i of [4,7,10])band(i,edge,1,2,'rgba(134,126,111,.42)');
    } else if(cell.mark==='smithy-coal'){
      // A few flat charcoal crumbs near the working edge, deliberately away
      // from the center of the existing door or any luminous pickup marker.
      for(let i=0;i<7;i++){
        const dx=3+Math.floor(hash2(x*11+i,z*19)*10),dy=3+Math.floor(hash2(x*7,z*17+i)*10);
        B('rgba(38,32,31,.38)',dx,dy,i%3===0?2:1,1);
      }
    }else{
      // Worn old stone/canvas at each service threshold; use broad soft
      // scratches over the original paving texture, never glowing lines.
      const linen=cell.mark==='tavern-wear',tower=cell.mark==='tower-step';
      const shade=linen?'rgba(110,88,66,.23)':tower?'rgba(50,49,56,.25)':'rgba(111,98,84,.24)';
      for(let i=0;i<5;i++){
        const dx=2+Math.floor(hash2(x*13+i,z*23)*8),dy=3+i*2;
        B(shade,dx,dy,3+Math.floor(hash2(x,z+i)*4),1);
      }
      B('rgba(202,183,151,.17)',3,7,7,1);
    }
  };
}

// The one existing east-market cart sits on walkable scenery. Its ground
// contact follows the original art anchor rather than adding a solid object.
export function marketCartContact(x:number,y:number,w:number){
  return { x0:x-w/2, x1:x+w/2, y0:y-5, y1:y+4, y, radius:0, ground:true as const,
    draw(c:CanvasRenderingContext2D){
      c.fillStyle='rgba(38,30,29,.20)';
      c.beginPath();c.ellipse(x,y-1,w*.40,3,0,0,Math.PI*2);c.fill();
      c.fillStyle='rgba(38,30,29,.14)';
      for(const at of [-.25,.25]){c.beginPath();c.ellipse(x+w*at,y,4,2,0,0,Math.PI*2);c.fill();}
    },
  };
}

// At equal feet depth the walkable cart can still draw over the actor.
// Keep this expanded visual overlap local to the single marked art job.
export function walkableCartOverlapsActor(job:Readonly<{x0:number;x1:number;y0:number;y1:number;occludedAlpha?:number}>,actors:readonly Readonly<{x:number;y:number}>[]){
 return job.occludedAlpha!==undefined&&actors.some(a=>a.x>=job.x0-3&&a.x<=job.x1+3&&a.y>=job.y0&&a.y<=job.y1+4);
}
