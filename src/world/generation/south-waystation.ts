// Original south road: a real closed two-building wayside yard. Every
// addition is transactional and placed after existing trees are reserved.
import { TILE,type Building,type Lamp } from '../../data';
import { NS,T,tileToWorld } from './tiles';

export const SOUTH_WAYSTATION=Object.freeze([
  Object.freeze({tx:163,tz:218,tw:6,th:4,roof:'#426f72',roofLight:'#78a2a1',
    roofDark:'#2d484f',wall:'#c5a479',wallDark:'#765b46',accent:'#e9c98a'}),
  Object.freeze({tx:171,tz:218,tw:5,th:4,roof:'#8b5848',roofLight:'#b77b58',
    roofDark:'#573d38',wall:'#9c7950',wallDark:'#524031',accent:'#e1ba7d'}),
] as const);
type Rect=readonly[x:number,z:number,w:number,h:number];
export const SOUTH_LANES:readonly Rect[]=Object.freeze([
  [161,217,16,1], // short north entrance on the original road
  [161,218,2,5],[169,218,2,5],[176,218,1,5], // west, central and east passages
  [161,223,16,2], // two-cell-wide south forecourt
  [164,222,4,1],[171,222,3,1], // walkable south-facing thresholds
]);
export const SOUTH_PADS:readonly Rect[]=Object.freeze([
  [164,222,4,1],[171,222,3,1], // thresholds avoiding existing nearby trees
  [164,225,3,2],[168,225,3,2], // flat unloading / repair yards
]);
type Placement={
  getG(x:number,z:number):number;setG(x:number,z:number,t:number):void;
  solid:Readonly<Uint8Array>;buildings:Building[];
  markSolid(x:number,z:number,w:number,h:number):void;
  addLamp(x:number,y:number,kind?:Lamp['kind'],color?:Lamp['color'],r?:number,intensity?:number):void;
};
const meadow=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FLOWERS;
const dry=(t:number)=>meadow(t)||t===T.DIRT||t===T.DIRT_DARK||t===T.WOOD;
export function southWaystationKind(b:Readonly<Building>){
  if(b.kind!=='house')return null;
  const i=SOUTH_WAYSTATION.findIndex(p=>b.tx===p.tx&&b.tz===p.tz&&b.tw===p.tw&&b.th===p.th);
  return i===0?'inn':i===1?'shed':null;
}

export function placeSouthWaystation({getG,setG,solid,buildings,markSolid,addLamp}:Placement):boolean{
  const safe=([x,z,w,h]:Rect,allow:(t:number)=>boolean)=>{
    for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++){
      if(i<0||j<0||i>=NS||j>=NS||solid[j*NS+i]||!allow(getG(i,j)))return false;
    }
    return true;
  };
  if(!safe([158,217,3,8],t=>t===T.DIRT))return false;
  for(const p of SOUTH_WAYSTATION){
    if(!safe([p.tx,p.tz,p.tw,p.th],meadow)||
      buildings.some(b=>b.tx<p.tx+p.tw&&p.tx<b.tx+b.tw&&b.tz<p.tz+p.th&&p.tz<b.tz+b.th))
      return false;
  }
  if([...SOUTH_LANES,...SOUTH_PADS].some(r=>!safe(r,dry)))return false;
  const paint=([x,z,w,h]:Rect,t:number)=>{
    for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++)if(meadow(getG(i,j)))setG(i,j,t);
  };
  // Wood before soil; door thresholds remain unobstructed and no existing
  // tree tile, main road, object or wildlife origin is changed.
  for(const r of SOUTH_PADS)paint(r,T.WOOD);
  for(const r of SOUTH_LANES)paint(r,T.DIRT_DARK);
  for(const p of SOUTH_WAYSTATION){
    buildings.push({...p,kind:'house',doorX:(p.tx+p.tw/2)*TILE,doorY:(p.tz+p.th)*TILE});
    markSolid(p.tx,p.tz,p.tw,p.th);
  }
  addLamp(tileToWorld(162),tileToWorld(217)-6,'lamp',[255,214,150],35,.78);
  addLamp(tileToWorld(169),tileToWorld(223)-6,'lamp',[255,208,138],32,.72);
  addLamp(tileToWorld(176),tileToWorld(223)-6,'torch',[255,181,109],31,.66);
  return true;
}
