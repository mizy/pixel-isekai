// Local atelier field capability only. No live AreaId, interaction command,
// unlocking, region replacement, NPC, rewards or persistence.
import source from './atelier-layouts.json';
import { movementCollision } from '../collision/tiles';
export type AtelierKey='foyer'|'gallery'|'deep'|'finale';
export type AtelierNeighbor=AtelierKey|'valley';
type Side='north'|'south'|'east'|'west';
type XY=readonly [number,number];
export type AtelierFeet=Readonly<{x:number;y:number}>;
type Rect=readonly [number,number,number,number];
type Placement=Readonly<{id:string;at:XY}>;
type PhysicalPlacement=Placement & Readonly<{foot:XY}>;
export type AtelierDoor=Readonly<{
 to:AtelierNeighbor;side:Side;at:XY;width:number;depth:number;arrival:XY;
 /** Original dry valley candidate, not an authorized world door. */
 externalCandidate?:XY;
}>;
export type AtelierLayout=Readonly<{
 key:AtelierKey;size:XY;floor:readonly Rect[];
 material:Readonly<{north:number;side:number;lip:number;doorWidth:number;trimAnchor:number}>;
 doors:readonly AtelierDoor[];props:readonly PhysicalPlacement[];
 wallHangs:readonly Placement[];decals:readonly Placement[];surfaceProps:readonly Placement[];
 clear:readonly Rect[];
}>;
function frozen<T>(v:T):T{
 if(v!==null&&typeof v==='object'&&!Object.isFrozen(v)){
  for(const item of Object.values(v))frozen(item);
  Object.freeze(v);
 }
 return v;
}
export const ATELIER_LAYOUTS=frozen(source as unknown as Readonly<Record<AtelierKey,AtelierLayout>>);
const xy=([x,y]:XY):AtelierFeet=>Object.freeze({x,y});
const contains=([x,y,w,h]:Rect,px:number,py:number)=>px>=x&&px<x+w&&py>=y&&py<y+h;
function doorHit(door:AtelierDoor,p:AtelierFeet){
 const [x,y]=door.at,dx=p.x-x,dy=p.y-y;
 const [inward,lateral]=door.side==='north'?[dy,dx]:door.side==='south'?[-dy,dx]:door.side==='east'?[-dx,dy]:[dx,dy];
 return inward>=0&&inward<=door.depth&&Math.abs(lateral)<=door.width/2;
}
/** A pure instance using the original world sliding movement. The mutable
 * point in moveWithCollision always belongs to the caller, never this room. */
export function createAtelierRoom(key:AtelierKey){
 const layout=ATELIER_LAYOUTS[key];if(!layout)throw Error('Unknown atelier field: '+key);
 const [width,height]=layout.size;
 const collision=movementCollision((x,y)=>
  !Number.isFinite(x)||!Number.isFinite(y)||!layout.floor.some(r=>contains(r,x,y))||
  layout.props.some(({at:[px,py],foot:[w,h]})=>Math.abs(x-px)<=w/2&&y>=py-h&&y<=py)
 );
 const entries=Object.freeze(Object.fromEntries(layout.doors.map(d=>[d.to,xy(d.arrival)]))) as Readonly<Partial<Record<AtelierNeighbor,AtelierFeet>>>;
 function entryFrom(from:AtelierNeighbor):AtelierFeet|null{
  return Object.hasOwn(entries,from)?entries[from]??null:null;
 }
 function portalAt(p:AtelierFeet):AtelierDoor|null{
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||collision.circleBlocked(p.x,p.y,5))return null;
  return layout.doors.find(d=>doorHit(d,p))??null;
 }
 return Object.freeze({key,width,height,layout,...collision,entryFrom,portalAt});
}
export type AtelierRoom=ReturnType<typeof createAtelierRoom>;
