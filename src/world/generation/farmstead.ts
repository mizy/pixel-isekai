// Two closed, collision-bearing farm cottages north of the existing east
// fields. This is a village expansion, not a merchant or new quest location.
// Run after the original trees; never clear vegetation or crop state.
import { TILE, type Building, type Lamp } from '../../data';
import { NS, T, tileToWorld } from './tiles';
export const FARMSTEAD_HOUSES=Object.freeze([
  Object.freeze({tx:209,tz:138,tw:6,th:5,roof:'#916444',roofLight:'#ca9b68',roofDark:'#59413c',wall:'#c9b69a',wallDark:'#8b755b',accent:'#efc88b'}),
  Object.freeze({tx:226,tz:138,tw:6,th:5,roof:'#6e8770',roofLight:'#a8b498',roofDark:'#3f5a51',wall:'#c4b9a3',wallDark:'#8a846b',accent:'#f3d39a'}),
]);
type Rect=readonly[x:number,z:number,w:number,h:number];
type Placement={
  getG(x:number,z:number):number;setG(x:number,z:number,t:number):void;
  solid:Readonly<Uint8Array>;buildings:Building[];
  markSolid(x:number,z:number,w:number,h:number):void;
  addLamp(x:number,y:number,kind?:Lamp['kind'],color?:Lamp['color'],r?:number,intensity?:number):void;
};
const lanes:readonly Rect[]=Object.freeze([
  [207,135,27,2], // north lane, with free exits at both ends
  [207,144,27,2], // south forecourt, short of crop border z148
  [207,137,2,7], [232,137,2,7], // side bypasses
  [215,137,11,7], // open spine, including original five-wide field road
  [219,146,5,2], // existing north entry to farm (do not repaint existing dirt)
]);
const porches:readonly Rect[]=Object.freeze([[209,143,6,1],[226,143,6,1]]);
const meadow=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FLOWERS;
const dry=(t:number)=>meadow(t)||t===T.DIRT||t===T.DIRT_DARK||t===T.WOOD;

export function placeFarmstead({getG,setG,solid,buildings,markSolid,addLamp}:Placement):boolean{
  const safe=([tx,tz,tw,th]:Rect,allowed:(t:number)=>boolean)=>{
    for(let z=tz;z<tz+th;z++)for(let x=tx;x<tx+tw;x++){
      if(x<0||z<0||x>=NS||z>=NS||solid[z*NS+x]||!allowed(getG(x,z)))return false;
    }
    return true;
  };
  // Require the genuine existing farm entrance, rather than a disconnected
  // decorative side village; keep the crop border and through-road intact.
  for(let z=146;z<=150;z++)for(let x=219;x<=223;x++)
    if(solid[z*NS+x]||getG(x,z)!==T.DIRT)return false;
  if(FARMSTEAD_HOUSES.some(p=>buildings.some(b=>b.tx===p.tx&&b.tz===p.tz)))return false;
  for(const {tx,tz,tw,th} of FARMSTEAD_HOUSES)if(!safe([tx,tz,tw,th],meadow))return false;
  for(const r of [...lanes,...porches])if(!safe(r,dry))return false;
  // Both ends connect to existing open ground with a full two-tile width.
  if(!safe([205,144,2,2],dry)||!safe([234,144,2,2],dry))return false;
  const paint=([tx,tz,tw,th]:Rect,t:number)=>{
    for(let z=tz;z<tz+th;z++)for(let x=tx;x<tx+tw;x++)if(meadow(getG(x,z)))setG(x,z,t);
  };
  for(const r of porches)paint(r,T.WOOD);
  for(const r of lanes)paint(r,T.DIRT_DARK);
  for(const p of FARMSTEAD_HOUSES){
    buildings.push({...p,kind:'house',doorX:(p.tx+p.tw/2)*TILE,doorY:(p.tz+p.th)*TILE});
    markSolid(p.tx,p.tz,p.tw,p.th);
  }
  // Modest outside lamps at the cottages and road, never inside a wall.
  addLamp(tileToWorld(209),tileToWorld(144)-6,'lamp',[255,202,132],33,.75);
  addLamp(tileToWorld(222),tileToWorld(144)-6,'lamp',[255,221,147],34,.72);
  addLamp(tileToWorld(231),tileToWorld(144)-6,'torch',[255,176,107],32,.6);
  return true;
}
