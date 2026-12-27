// North camp and the landward part of the Moon Lake fishing landing.
// Only existing dry tiles are repainted. The moonlit crossing and water,
// collision, anchors, discoverable POIs and encounter ownership are unchanged.
import type { Lamp, WorldProp } from '../../data';
import { T, tileToWorld } from './tiles';

type Rect = readonly [x: number, z: number, width: number, height: number];
type Ground = { getG(x: number,z: number): number; setG(x: number,z: number,t: number): void };
const tracks: readonly Rect[] = Object.freeze([
  Object.freeze([170, 96, 2, 4] as const), // camp spur from the north road
  Object.freeze([170, 99, 4, 2] as const), // compact tent clearing
  Object.freeze([181, 86, 6, 2] as const), // existing traveler's roadside lay-by
  Object.freeze([188, 70, 13, 2] as const), // landward shore path from the main road
  Object.freeze([199, 69, 3, 2] as const), // approach to landing
]);
const landing: readonly Rect[] = Object.freeze([
  Object.freeze([200, 68, 5, 3] as const), // shore-side planks, never over water
  Object.freeze([201, 66, 3, 2] as const), // existing fishing spot stays reachable
]);
const grass = (t: number) => t===T.GRASS || t===T.GRASS_TUFT ||
  t===T.GRASS_FLOWER || t===T.FOREST || t===T.FLOWERS;
const dryLanding = (t: number) => grass(t) || t===T.SAND || t===T.DIRT_DARK;

export function paintLakeShore({getG,setG}: Ground): void {
  function paint([x0,z0,w,h]: Rect,t: number,allow:(old:number)=>boolean) {
    for(let z=z0;z<z0+h;z++) for(let x=x0;x<x0+w;x++)
      if(allow(getG(x,z))) setG(x,z,t);
  }
  for(const r of tracks) paint(r,T.DIRT_DARK,grass);
  for(const r of landing) paint(r,T.WOOD,dryLanding);
  paint([169,101,2,2],T.GRASS_FLOWER,grass);
  paint([175,98,2,2],T.GRASS_TUFT,grass);
  paint([195,72,3,2],T.GRASS_TUFT,grass);
  paint([205,69,2,2],T.GRASS_FLOWER,grass);
}

type Decoration = {
  props: WorldProp[];
  addLamp(x:number,y:number,kind?:Lamp['kind'],color?:Lamp['color'],r?:number,intensity?:number):void;
};
export function decorateLakeShore({props,addLamp}: Decoration): void {
  // Passable markers use the same small roadside scenery convention as the
  // original world. Do not place solid-looking buildings until safe old-save
  // relocation in the region is available.
  props.push(
    {kind:'sign',x:tileToWorld(169),y:tileToWorld(96)+8,variant:1},
    {kind:'sign',x:tileToWorld(189.5),y:tileToWorld(71)+8,variant:1},
  );
  addLamp(tileToWorld(173.5),tileToWorld(99)-6,'lamp',[255,204,144],34,.76);
  addLamp(tileToWorld(195),tileToWorld(70)-6,'lamp',[255,215,157],36,.78);
  addLamp(tileToWorld(204.5),tileToWorld(68)-6,'lamp',[255,215,157],38,.84);
}
