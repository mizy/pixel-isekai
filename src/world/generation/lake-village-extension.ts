// Two native solid houses on the landward edge of Moonshadow Lake. The
// expansion is all-or-nothing: no orphan roads/lamps if land turns occupied.
// Run after the original tree pass to avoid clearing existing vegetation.
import { TILE, type Building, type Lamp } from '../../data';
import { NS, T, tileToWorld } from './tiles';

export const LAKE_VILLAGE_EXTENSIONS = Object.freeze([
  Object.freeze({tx:219,tz:70,tw:6,th:5,roof:'#9c7158',roofLight:'#d1ab82',roofDark:'#64463d',wall:'#c3b096',wallDark:'#8a705a',accent:'#efce93'}),
  Object.freeze({tx:229,tz:71,tw:6,th:5,roof:'#486f78',roofLight:'#88a6ab',roofDark:'#29434c',wall:'#b8c3af',wallDark:'#748474',accent:'#ffdb99'}),
]);
type Rect = readonly [x:number,z:number,w:number,h:number];
type Placement = {
  getG(x:number,z:number): number;
  setG(x:number,z:number,t:number): void;
  solid: Readonly<Uint8Array>;
  buildings: Building[];
  markSolid(x:number,z:number,w:number,h:number):void;
  addLamp(x:number,y:number,kind?:Lamp['kind'],color?:Lamp['color'],r?:number,intensity?:number):void;
};
const lanes: readonly Rect[] = Object.freeze([
  Object.freeze([217,68,20,2] as const), // northern lane
  Object.freeze([217,76,20,2] as const), // existing porch street extension
  Object.freeze([217,70,2,6] as const), // wide west bypass beside old x215–216
  Object.freeze([225,70,4,6] as const), // between the two new houses
  Object.freeze([235,70,2,6] as const), // east gate / alternate way out
]);
const porches: readonly Rect[] = Object.freeze([
  Object.freeze([219,75,6,1] as const),
  Object.freeze([229,76,6,1] as const),
]);
const meadow = (g:number) => g===T.GRASS||g===T.GRASS_TUFT||g===T.GRASS_FLOWER||g===T.FLOWERS;
const dryLane = (g:number) => meadow(g)||g===T.DIRT||g===T.DIRT_DARK||g===T.WOOD;

export function extendLakeVillage({getG,setG,solid,buildings,markSolid,addLamp}:Placement): boolean {
  // No new disconnected hamlet when the original cottage is unavailable.
  if (!buildings.some(b=>b.kind==='house'&&b.tx===208&&b.tz===70&&b.tw===7&&b.th===6)) return false;
  if (LAKE_VILLAGE_EXTENSIONS.some(p=>buildings.some(b=>b.tx===p.tx&&b.tz===p.tz))) return false;
  const valid = (x:number,z:number) => x>=0&&x<NS&&z>=0&&z<NS&&!solid[z*NS+x];
  const check = ([x,z,w,h]:Rect,predicate:(t:number)=>boolean) => {
    for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++)if(!valid(i,j)||!predicate(getG(i,j)))return false;
    return true;
  };
  for(const p of LAKE_VILLAGE_EXTENSIONS)if(!check([p.tx,p.tz,p.tw,p.th],meadow))return false;
  // Preserve existing dry paths, protected surface kinds and obstacle cells,
  // including the original east bypass and the two escape lanes.
  for(const r of [...lanes,...porches])if(!check(r,dryLane))return false;
  if(!check([215,68,2,10],dryLane))return false;

  const paint = ([x,z,w,h]:Rect,t:number) => {
    for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++)if(meadow(getG(i,j)))setG(i,j,t);
  };
  for(const r of porches)paint(r,T.WOOD);
  for(const r of lanes)paint(r,T.DIRT_DARK);
  for(const p of LAKE_VILLAGE_EXTENSIONS){
    buildings.push({...p,kind:'house',doorX:(p.tx+p.tw/2)*TILE,doorY:(p.tz+p.th)*TILE});
    markSolid(p.tx,p.tz,p.tw,p.th);
  }
  // Lights belong to actual new buildings, outside all solid footprints.
  addLamp(tileToWorld(218),tileToWorld(76)-6,'lamp',[255,204,148],36,.78);
  addLamp(tileToWorld(226),tileToWorld(76)-6,'torch',[255,167,89],32,.65);
  addLamp(tileToWorld(235.5),tileToWorld(76)-6,'lamp',[255,217,158],35,.76);
  return true;
}
