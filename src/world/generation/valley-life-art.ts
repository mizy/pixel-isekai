import type { EnvAssets } from '../../assets';
import { VALLEY,TILE } from '../../data';
import { T } from './tiles';
import { createValleyRouteHintPainter } from './valley-route-hint-art';
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
type Mark=Readonly<{id:string;x:number;z:number;alpha:number;bridge?:true;draft?:true}>;
const dry=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FOREST||t===T.DIRT||t===T.DIRT_DARK||t===T.STONE||t===T.STONE_DARK||t===T.COBBLE||t===T.COBBLE_DARK||t===T.RUIN_FLOOR||t===T.SAND;
const marks:readonly Mark[]=Object.freeze([
 {id:'pressed-paper-edge',x:16,z:61,alpha:.46},
 {id:'old-threshold',x:25,z:56,alpha:.58},
 {id:'old-threshold',x:23,z:56,alpha:.51},
 {id:'workyard-planks',x:20,z:70,alpha:.62},
 {id:'workyard-planks',x:22,z:71,alpha:.55},
 // One sparse old trace at the western yard, no extra paper-like clue at
 // (19,63); the original story marker remains visually singular.
 {id:'faded-remnants',x:22,z:58,alpha:.25},
 {id:'bridge-stump',x:43,z:48,alpha:.56,draft:true},
 {id:'bridge-stump',x:52,z:50,alpha:.56,draft:true},
 {id:'wood-seam',x:44,z:49,alpha:.68,bridge:true},
 {id:'wood-seam',x:47,z:49,alpha:.56,bridge:true},
 {id:'wood-seam',x:51,z:49,alpha:.65,bridge:true},
 {id:'waterline-slate',x:42,z:78,alpha:.54},
 {id:'waterline-slate',x:53,z:80,alpha:.48},
 // Always neutral ground layer under the existing story outcome sprites.
 // The existing lamp glow and memory boat alone respond to player choice.
 {id:'ferry-rope',x:81,z:32,alpha:.42},
 {id:'lamp-plinth',x:76,z:31,alpha:.52},
]);
export function valleyLifeCells(input:Input,restored:boolean){
 return marks.flatMap(m=>{
  if(m.bridge&&!restored||m.draft&&restored)return [];
  const tile=input.getG(m.x,m.z);
  if(m.bridge?tile!==T.BRIDGE:!dry(tile))return [];
  if(input.query.circleBlocked(m.x*TILE+8,m.z*TILE+8,6))return [];
  return [{...m,tile}];
 });
}
/** Add only the muted authored material to the existing terrain tile during
 * chunk bake. Neither the choice nor a decoration changes region state. */
export function createValleyLifePainter(env:EnvAssets|null,input:Input,restored:boolean){
 const plan=new Map(valleyLifeCells(input,restored).map(m=>[m.z*VALLEY.size+m.x,m]));
 const route=createValleyRouteHintPainter(env,input,restored);
 return(c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
  if(!env)return;
  route(c,x,z,tile);
  const m=plan.get(z*VALLEY.size+x);if(!m||m.tile!==tile)return;
  const s=env.props['valley-life-'+m.id]?.[0];if(!s)return;
  const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;
  if(!w||!h||w>TILE||h>TILE)return;
  c.save();c.globalAlpha=m.alpha;c.imageSmoothingEnabled=false;
  c.drawImage(s.img,x*TILE+(TILE-w)/2,z*TILE+(TILE-h)/2,w,h);
  c.restore();
 };
}
