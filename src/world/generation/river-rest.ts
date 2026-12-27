// Moon River's existing northern-bank excursion: a closed riverside lodge,
// connected paths, and dry working pads. No new POI, reward, or water crossing.
import { POI_BY_ID, TILE, type Building, type Lamp } from '../../data';
import { NS, T, tileToWorld } from './tiles';

export const RIVER_LODGE=Object.freeze({
  tx:168,tz:289,tw:6,th:5,roof:'#587b76',roofLight:'#91b3a2',
  roofDark:'#385657',wall:'#c7b18a',wallDark:'#776d5e',accent:'#efd696',
});
type Rect=readonly[x:number,z:number,w:number,h:number];
type Placement={
  getG(x:number,z:number):number;setG(x:number,z:number,t:number):void;
  solid:Readonly<Uint8Array>;buildings:Building[];
  markSolid(x:number,z:number,w:number,h:number):void;
  addLamp(x:number,y:number,kind?:Lamp['kind'],color?:Lamp['color'],r?:number,intensity?:number):void;
};
const paths:readonly Rect[]=Object.freeze([
  [165,287,2,13], [167,287,9,2], [174,289,2,7], [167,294,9,2],
  [161,298,15,2], // to the existing rest site, leaving its own centre intact
  [146,307,12,2], [146,309,2,3], // landward branch; stops before the sand
]);
const pads:readonly Rect[]=Object.freeze([[148,310,3,2],[174,300,3,2],[168,294,6,1]]);
const meadow=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FLOWERS;
const dry=(t:number)=>meadow(t)||t===T.DIRT||t===T.DIRT_DARK||t===T.WOOD;

export function placeRiverRest({getG,setG,solid,buildings,markSolid,addLamp}:Placement):boolean{
  const p=RIVER_LODGE;
  const safe=([x,z,w,h]:Rect,allowed:(t:number)=>boolean)=>{
    for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++){
      if(i<0||j<0||i>=NS||j>=NS||solid[j*NS+i]||!allowed(getG(i,j)))return false;
    }
    return true;
  };
  // Keep POI anchors and the actual start of each pre-existing route protected.
  const fish=POI_BY_ID.fishing_river, camp=POI_BY_ID.camp_south;
  if(fish.tx!==146||fish.tz!==312||camp.tx!==176||camp.tz!==298)return false;
  if(!safe([158,298,3,2],t=>t===T.DIRT)||!safe([158,307,3,2],t=>t===T.DIRT))return false;
  if(!safe([fish.tx,fish.tz,1,1],t=>t===T.SAND)||!safe([camp.tx,camp.tz,1,1],meadow))return false;
  if(buildings.some(b=>b.tx<p.tx+p.tw&&p.tx<b.tx+b.tw&&b.tz<p.tz+p.th&&p.tz<b.tz+b.th))return false;
  if(!safe([p.tx,p.tz,p.tw,p.th],meadow)||[...paths,...pads].some(r=>!safe(r,dry)))return false;
  const paint=([x,z,w,h]:Rect,t:number)=>{
    for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++)if(meadow(getG(i,j)))setG(i,j,t);
  };
  // Pads precede lanes so the lodge threshold remains wood, not dirt.
  for(const r of pads)paint(r,T.WOOD);
  for(const r of paths)paint(r,T.DIRT_DARK);
  buildings.push({...p,kind:'house',doorX:(p.tx+p.tw/2)*TILE,doorY:(p.tz+p.th)*TILE});
  markSolid(p.tx,p.tz,p.tw,p.th);
  addLamp(tileToWorld(167),tileToWorld(294)-6,'lamp',[255,212,153],34,.78);
  addLamp(tileToWorld(174),tileToWorld(299)-6,'torch',[255,183,110],32,.64);
  addLamp(tileToWorld(150),tileToWorld(310)-6,'lamp',[255,213,156],30,.7);
  return true;
}
