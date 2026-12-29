import { movementCollision } from '../collision/tiles';
import { MOON_DEER_ART_LAYOUT as room, MORNINGSTAR_GUILD_ART_LAYOUT as guild, MORNINGSTAR_SMITHY_ART_LAYOUT as smithy, STAR_TOWER_ART_LAYOUT as tower, INTERIOR_ART_LAYOUTS, type InteriorArtLayout } from './moon-deer-art';
import type { InteriorId } from '../../data';

import { INTERIOR_BASES } from './interior-bases';
import type { InteriorTarget } from './interior-target-types';
export type { InteriorTarget } from './interior-target-types';
type Point=Readonly<{x:number;y:number}>;
/** The exact original target priority, shared by interaction and painting.
 * It reads the immutable room layout and the feet only; it neither checks nor
 * changes gameplay state. Callers retain their existing mode/area guards. */
export function interiorTargetAt(id:InteriorId,p:Point):InteriorTarget|null {
  const layout=INTERIOR_ART_LAYOUTS[id],{at:[dx,dy],width:span}=layout.door;
  if(Math.abs(p.x-dx)<=span/2 && p.y>=dy-14)return 'exit';
  const [sx,sy]=layout.service;
  if(id==='moon-deer-tavern'){
    const [px,py]=room.actors.pip;
    if(p.y>=sy-13&&Math.hypot(p.x-sx,p.y-sy)<=27)return 'rosa';
    return Math.hypot(p.x-px,p.y-py)<=24?'pip':null;
  }
  if(id==='morningstar-guild'){
    const [qx,qy]=guild.quest;
    if(p.y>=sy-13&&Math.hypot(p.x-sx,p.y-sy)<=27)return 'mira';
    return Math.hypot(p.x-qx,p.y-qy)<=22?'board':null;
  }
  if(id==='morningstar-smithy'){
    const [fx,fy]=smithy.forge;
    if(p.y>=sy-13&&Math.hypot(p.x-sx,p.y-sy)<=24)return 'geln';
    return Math.hypot(p.x-fx,p.y-fy)<=23?'anvil':null;
  }
  return p.y>=sy-13&&Math.hypot(p.x-sx,p.y-sy)<=24?'luna':null;
}
function createRoom(layout:InteriorArtLayout,footprints:Readonly<Record<string,readonly [number,number]>>) {
  const [width,height]=layout.canvasSize, [left,top,w,h]=layout.floor;
  const obstacles=layout.props.map(({id,at:[x,y],scale=1})=>{
    const [span,depth]=footprints[id];
    return {x,y,half:span*scale/2,depth:depth*scale};
  });
  for(const [x,y] of Object.values(layout.actors)) obstacles.push({x,y:y+3,half:6,depth:9});
  const collision=movementCollision((x,y)=>
    !(x>=left+5 && x<left+w-5 && y>=top && y<top+h) ||
    obstacles.some(o=>Math.abs(x-o.x)<=o.half && y>=o.y-o.depth && y<=o.y)
  );
  const target=(p:Point)=>interiorTargetAt(layout.id,p);
  const entry=Object.freeze({x:layout.entry[0],y:layout.entry[1]});
  return Object.freeze({width,height,entry,...collision,target});
}
export function createMoonDeerRoom(){return createRoom(room,INTERIOR_BASES[room.id]);}
export function createMorningstarGuildRoom(){return createRoom(guild,INTERIOR_BASES[guild.id]);}
export function createMorningstarSmithyRoom(){return createRoom(smithy,INTERIOR_BASES[smithy.id]);}
export function createStarTowerRoom(){return createRoom(tower,INTERIOR_BASES[tower.id]);}
const factories=Object.freeze({'moon-deer-tavern':createMoonDeerRoom,'morningstar-guild':createMorningstarGuildRoom,'morningstar-smithy':createMorningstarSmithyRoom,'star-tower':createStarTowerRoom});
export function createInteriorRoom(id:InteriorId){return factories[id]();}
