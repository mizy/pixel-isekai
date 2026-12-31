// Actual dry route marks; no new interaction, obstacle, route, state or reward.
import { TILE, VALLEY } from '../../data';
import type { EnvAssets } from '../../assets';
import { T } from './tiles';
type Input=Readonly<{getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}}>;type RouteMark=Readonly<{id:string;x:number;z:number;turn?:number;draft?:true;restored?:true;alpha:number}>;
const marks:readonly RouteMark[]=Object.freeze([
 {id:'route-bridge-draft',x:31,z:60,draft:true,alpha:.89},
 {id:'route-bridge-restored',x:31,z:60,restored:true,alpha:.89},
 {id:'route-south-stone',x:28,z:64,alpha:.86},
 {id:'route-bridge-draft',x:62,z:48,turn:-Math.PI/2,draft:true,alpha:.89},
 {id:'route-bridge-restored',x:62,z:48,turn:-Math.PI/2,restored:true,alpha:.89},
 {id:'route-south-stone',x:59,z:52,alpha:.88},
 {id:'route-south-stone',x:59,z:63,alpha:.73},
 {id:'route-south-stone',x:59,z:73,alpha:.73},
 {id:'route-exit',x:14,z:62,alpha:.87},
].map(x=>Object.freeze(x as RouteMark)));
const dryRoute=(tile:number)=>tile===T.DIRT||tile===T.DIRT_DARK||tile===T.STONE||tile===T.STONE_DARK||tile===T.COBBLE||tile===T.COBBLE_DARK;
/** The actual repaired bit selects only the matching texture; southern
 * guidance and west return are identical before and after restoration. */
export function valleyRouteHintCells(input:Input,restored:boolean){return marks.flatMap(m=>{if(m.draft&&restored||m.restored&&!restored)return[];const tiles=[];for(let z=m.z;z<m.z+2;z++)for(let x=m.x;x<m.x+2;x++){const tile=input.getG(x,z);if(!dryRoute(tile)||input.query.circleBlocked(x*TILE+8,z*TILE+8,6))return[];tiles.push(Object.freeze({x,z,tile}));}return [Object.freeze({...m,tiles:Object.freeze(tiles)})];});}
/** Render the actual 2x2 texture once per clipped constituent tile. Chunk
 * edges are identical and the inlay never paints water or another route. */
export function createValleyRouteHintPainter(env:EnvAssets|null,input:Input,restored:boolean){
 const cells=new Map(valleyRouteHintCells(input,restored).flatMap(m=>m.tiles.map(t=>[t.z*VALLEY.size+t.x,{m,t}] as const)));
 return(c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{const hit=cells.get(z*VALLEY.size+x);if(!env||!hit||hit.t.tile!==tile)return;const {m}=hit;const key='valley-'+m.id;const usable=(s:NonNullable<EnvAssets['props'][string]>[number]|undefined)=>s?.img.naturalWidth===2*TILE*env.hdScale&&s.img.naturalHeight===2*TILE*env.hdScale;const preferred=env.props[key+'-v2']?.[0],original=env.props[key]?.[0];const s=usable(preferred)?preferred:original;if(!s||!usable(s))return;const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;c.save();c.beginPath();c.rect(x*TILE,z*TILE,TILE,TILE);c.clip();c.globalAlpha=m.alpha;c.imageSmoothingEnabled=false;const cx=(m.x+1)*TILE,cy=(m.z+1)*TILE;if(m.turn){c.translate(cx,cy);c.rotate(m.turn);c.drawImage(s.img,-w/2,-h/2,w,h);}else c.drawImage(s.img,cx-w/2,cy-h/2,w,h);c.restore();};
}
