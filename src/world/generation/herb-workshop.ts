import { TILE, type Building, type Lamp } from '../../data';
import { forestGround } from './forest-watchpost';
import { NS,T,tileToWorld } from './tiles';

// A closed storehouse for the existing garden, outside its fence and
// outside both NPCs' authored movement/interaction areas.
export const HERB_WORKSHOP=Object.freeze({
 tx:151,tz:196,tw:4,th:3,roof:'#5a6650',roofLight:'#92967a',roofDark:'#39483b',
 wall:'#947451',wallDark:'#544235',accent:'#dabc83',
});
type Rect=readonly[x:number,z:number,w:number,h:number];
type Placement={
 getG(x:number,z:number):number;solid:Readonly<Uint8Array>;buildings:Building[];
 markSolid(x:number,z:number,w:number,h:number):void;
 addLamp(x:number,y:number,kind?:Lamp['kind'],color?:Lamp['color'],r?:number,intensity?:number):void;
};
export const HERB_WORKSHOP_TRAILS:readonly Rect[]=Object.freeze([
 [145,195,13,1], // outside original southern gate
 [145,196,2,1],
 [150,195,1,5],  // west side of workshop
 [155,190,3,10], // east lane connects original east road
 [150,199,8,2],  // southern closed-door work yard
]);
export const HERB_WORKSHOP_PADS:readonly Rect[]=Object.freeze([[151,199,4,1]]);
export function isHerbWorkshop(b:Readonly<Building>):boolean{
 const p=HERB_WORKSHOP;
 return b.kind==='house'&&b.tx===p.tx&&b.tz===p.tz&&b.tw===p.tw&&b.th===p.th;
}
export function placeHerbWorkshop({getG,solid,buildings,markSolid,addLamp}:Placement):boolean{
 const p=HERB_WORKSHOP;
 const safe=([x,z,w,h]:Rect,allow:(t:number)=>boolean)=>{
  for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++){
   if(i<0||j<0||i>=NS||j>=NS||solid[j*NS+i]||!allow(getG(i,j)))return false;
  }return true;
 };
 if(buildings.some(b=>b.tx<p.tx+p.tw&&p.tx<b.tx+b.tw&&b.tz<p.tz+p.th&&p.tz<b.tz+b.th))return false;
 // No tile writes. Both existing exits, external road and all new yard
 // cells are verified before a single actual collision or lamp is added.
 const dry=(t:number)=>forestGround(t)||t===T.DIRT||t===T.DIRT_DARK;
 if(!safe([145,194,2,1],dry)||!safe([150,188,9,2],t=>t===T.DIRT))return false;
 if(!safe([158,195,3,6],t=>t===T.DIRT))return false;
 if(!safe([p.tx,p.tz,p.tw,p.th],forestGround))return false;
 if([...HERB_WORKSHOP_TRAILS,...HERB_WORKSHOP_PADS].some(rect=>!safe(rect,forestGround)))return false;
 buildings.push({...p,kind:'house',doorX:(p.tx+p.tw/2)*TILE,doorY:(p.tz+p.th)*TILE});
 markSolid(p.tx,p.tz,p.tw,p.th);
 addLamp(tileToWorld(154),tileToWorld(199)-6,'lamp',[255,203,142],30,.72);
 return true;
}
