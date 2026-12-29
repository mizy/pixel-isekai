import { movementCollision } from '../collision/tiles';
import { MOON_DEER_ART_LAYOUT as room, MORNINGSTAR_GUILD_ART_LAYOUT as guild, MORNINGSTAR_SMITHY_ART_LAYOUT as smithy, STAR_TOWER_ART_LAYOUT as tower, INTERIOR_ART_LAYOUTS, type InteriorArtLayout } from './moon-deer-art';
import type { InteriorId } from '../../data';

// Feet occupy the base of each sprite. Upper edges are deliberately walk-behind.
const bases: Readonly<Record<string, readonly [number,number]>> = Object.freeze({
  tavern_firewood_basket:[25,14], tavern_soup_cauldron:[31,22],
  tavern_prep_table:[48,19], tavern_barrel_rack:[40,21],
  round_table:[39,22], chair_front:[17,13], bar_counter:[96,23],
  tavern_ingredient_sacks:[23,15], tavern_traveler_pack:[21,12], flower_planter:[19,12],
});

type Point=Readonly<{x:number;y:number}>;
import type { InteriorTarget } from './interior-target-types';
export type { InteriorTarget } from './interior-target-types';
const guildBases:Readonly<Record<string, readonly [number,number]>>=Object.freeze({
 guild_map_basket:[22,13],guild_floor_lantern:[11,8],bench:[43,14],
 round_table:[39,22],chair_front:[17,13],guild_reception_counter:[104,25],
 guild_scroll_archive:[40,16],guild_strategy_table:[62,27],guild_training_display:[34,16],
 guild_dispatch_chest:[27,17],
});
const smithyBases:Readonly<Record<string,readonly [number,number]>>=Object.freeze({
 smithy_hearth_forge:[55,22],smithy_closed_bellows:[32,16],smithy_charcoal_bin:[30,18],smithy_water_barrel:[28,21],smithy_anvil_stump:[32,18],smithy_workbench:[64,22],smithy_copper_lantern:[12,10],smithy_ore_crate:[30,18],
});
const towerBases:Readonly<Record<string,readonly [number,number]>>=Object.freeze({
 tower_spellbook_shelf:[43,15],tower_teaching_lectern:[30,18],tower_armillary:[30,17],tower_crystal_pedestal:[23,16],tower_study_table:[61,20],tower_scroll_crate:[23,16],tower_gem_lantern:[12,9],
});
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
function createRoom(layout:InteriorArtLayout,footprints:typeof bases) {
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
export function createMoonDeerRoom(){return createRoom(room,bases);}
export function createMorningstarGuildRoom(){return createRoom(guild,guildBases);}
export function createMorningstarSmithyRoom(){return createRoom(smithy,smithyBases);}
export function createStarTowerRoom(){return createRoom(tower,towerBases);}
const factories=Object.freeze({'moon-deer-tavern':createMoonDeerRoom,'morningstar-guild':createMorningstarGuildRoom,'morningstar-smithy':createMorningstarSmithyRoom,'star-tower':createStarTowerRoom});
export function createInteriorRoom(id:InteriorId){return factories[id]();}
