import { STRONGHOLD_BY_ID, TILE, strongholdAnchorPos, type Building, type Lamp } from '../../data';
import { NS,T,tileToWorld } from './tiles';

// A small real forester's storehouse outside the camp's battle space.
// Max anchor search extent: 84 + 77 + 5 = 166 world pixels.
export const FOREST_WATCHPOST=Object.freeze({
  tx:281,tz:190,tw:4,th:3,roof:'#5d6645',roofLight:'#899673',
  roofDark:'#384333',wall:'#92734d',wallDark:'#514137',accent:'#e4c491',
});
export const WATCHPOST_PROTECTION=166;
type Rect=readonly[x:number,z:number,w:number,h:number];
type Placement={
  getG(x:number,z:number):number;solid:Readonly<Uint8Array>;buildings:Building[];
  markSolid(x:number,z:number,w:number,h:number):void;
  addLamp(x:number,y:number,kind?:Lamp['kind'],color?:Lamp['color'],r?:number,intensity?:number):void;
};
export const WATCHPOST_TRAILS:readonly Rect[]=Object.freeze([
  [273,190,8,1],[273,192,8,1],[273,191,3,1], // follow clear narrow forks around existing trees
  [280,189,6,1],[280,190,1,4],[285,190,1,4],[280,193,6,1],
]);
const yards:readonly Rect[]=Object.freeze([[281,193,4,1]]);
export const WATCHPOST_PADS=yards;
export const forestGround=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FLOWERS||t===T.FOREST;
export function isForestWatchpost(b:Readonly<Building>):boolean{
  const p=FOREST_WATCHPOST;
  return b.kind==='house'&&b.tx===p.tx&&b.tz===p.tz&&b.tw===p.tw&&b.th===p.th;
}
export function placeForestWatchpost({getG,solid,buildings,markSolid,addLamp}:Placement):boolean{
  const p=FOREST_WATCHPOST,a=strongholdAnchorPos(STRONGHOLD_BY_ID.camp);
  const dx=Math.max(p.tx*TILE-a.x,0,a.x-(p.tx+p.tw)*TILE);
  const dy=Math.max(p.tz*TILE-a.y,0,a.y-(p.tz+p.th)*TILE);
  if(Math.hypot(dx,dy)<=WATCHPOST_PROTECTION)return false;
  const safe=([x,z,w,h]:Rect,allow:(t:number)=>boolean)=>{
    for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++){
      if(i<0||j<0||i>=NS||j>=NS||solid[j*NS+i]||!allow(getG(i,j)))return false;
    }
    return true;
  };
  if(buildings.some(b=>b.tx<p.tx+p.tw&&p.tx<b.tx+b.tw&&b.tz<p.tz+p.th&&p.tz<b.tz+b.th))return false;
  if(!safe([270,190,3,3],t=>t===T.DIRT))return false;
  if(!safe([p.tx-1,p.tz-1,p.tw+2,p.th+2],forestGround))return false;
  if([...WATCHPOST_TRAILS,...yards,[269,194,1,1] as const].some(r=>!safe(r,forestGround)))return false;
  // No terrain writes: even the original tile kinds at the anchor search
  // boundary remain the same. The worn paths are static ground artwork.
  buildings.push({...p,kind:'house',doorX:(p.tx+p.tw/2)*TILE,doorY:(p.tz+p.th)*TILE});
  markSolid(p.tx,p.tz,p.tw,p.th);
  addLamp(tileToWorld(273),tileToWorld(190)-6,'lamp',[255,203,135],32,.72);
  addLamp(tileToWorld(280),tileToWorld(193)-6,'lamp',[255,209,146],34,.8);
  addLamp(tileToWorld(269),tileToWorld(194)-6,'torch',[255,180,105],31,.65);
  return true;
}
