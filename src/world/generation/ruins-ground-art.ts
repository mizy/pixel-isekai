// The old sanctuary's pavement exists as flat visual history only. No tile,
// solid, actor, prop, lamp, quest or encounter data is touched by this painter.
import { TILE } from '../../data';
import type { EnvAssets } from '../../assets';
import { NS, T, hash2 } from './tiles';

export type RuinsMark = 'approach' | 'foundation' | 'mosaic' | 'inscription' | 'sanctuary';
type Input = { getG(x:number,z:number):number; query:{circleBlocked(x:number,y:number,r:number):boolean}; env?:EnvAssets|null };
type Cell = Readonly<{x:number;z:number;mark:RuinsMark}>;
const inside=(v:number,lo:number,hi:number)=>v>=lo&&v<=hi;
const grass=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FOREST||t===T.FLOWERS;
const dirt=(t:number)=>t===T.DIRT||t===T.DIRT_DARK;
const dry=(t:number)=>t===T.RUIN_FLOOR||grass(t)||dirt(t);

// No glowing circles, arrows, warning colors or new object symbols. Broken
// floor remnants tell a story rather than suggesting an interaction.
export function ruinsGroundMark(x:number,z:number,t:number):RuinsMark|null {
  if(!dry(t)) return null;
  // Discontinuous, old east avenue in the original dirt track.
  if(dirt(t)&&inside(x,78,93)&&inside(z,70,71)&&((x+z)%4!==0))return 'approach';
  // A broad, non-radial ramp and square sanctuary near the established boss.
  if(inside(x,65,71)&&inside(z,58,64)&&Math.abs(x-68)+Math.abs(z-61)<=5){
    return (x+z)%5===0?'foundation':'sanctuary';
  }
  if(inside(x,70,74)&&inside(z,64,66)&&((x+2*z)%3!==0))return 'approach';
  // Engraved fragments lie well away from the stele's interactable approach.
  if(t===T.RUIN_FLOOR&&((x===66&&inside(z,67,69))||(x===67&&z===69)||(x===69&&z===65)||(x===70&&z===65)))return 'inscription';
  if(t!==T.RUIN_FLOOR)return null;
  // Rectangular ruins of the former reception hall; gaps allow every original
  // route and visually distinguish its floor from intact walls.
  if(inside(x,75,84)&&inside(z,64,75)){
    if((x===75||x===84)&&(z!==69&&z!==70&&z!==71)&&z%3!==0)return 'foundation';
    if((z===64||z===75)&&inside(x,76,83)&&x%3!==0)return 'foundation';
    if(inside(x,77,82)&&inside(z,66,69)&&((x+z)%4!==0))return 'mosaic';
    if(inside(x,77,82)&&inside(z,72,74)&&(x+2*z)%3===0)return 'mosaic';
  }
  return null;
}

// A small collection of pixel-inset slab textures. Coordinates are limited to
// [1,15] of the tile. Only muted stone shades; faces/actors draw later.
export function paintRuinsMark(c:CanvasRenderingContext2D, cell:Cell) {
  const {x,z,mark}=cell,left=x*TILE,top=z*TILE;
  const B=(color:string,dx:number,dy:number,w:number,h:number)=>{
    c.fillStyle=color;c.fillRect(left+dx,top+dy,w,h);
  };
  const n=Math.floor(hash2(x*13,z*19)*4);
  const base=['#62677a','#686b7d','#6d707f','#616779'][n]!;
  const sheen=['#85899a','#888b99','#858797','#82899b'][n]!;
  if(mark==='approach'){
    // Split, low profile slabs along the old road; grass/dirt visible in seams.
    B('#484f60',2,3,12,10);B(base,3,3,10,9);B(sheen,3,3,9,1);
    B('#515867',7+n%2,6,1,6);B('#96947a',4,5,2,1);
    B('#495645',10,11,3,2);return;
  }
  if(mark==='foundation'){
    // Collapsed masonry embedded in the floor, no standing edge.
    B('#575e70',1,1,14,14);B(base,2,2,12,12);
    B(sheen,2,3,10,1);B('#50576b',5+n,5,1,8);
    B('#465447',2,11,4,2);B('#76816a',10,9,3,2);return;
  }
  if(mark==='mosaic'){
    B('#555b70',1,1,14,14);B(base,2,2,12,12);
    // Abstract alternating geometric tesserae, no circle/arrow shape.
    const pattern=(x+z)%2===0;
    B('#8b897c',3,3,4,4);B('#787b8c',9,3,4,4);
    B(pattern?'#797a89':'#8b897c',3,9,4,4);B(pattern?'#8b897c':'#797a89',9,9,4,4);
    B('#51576b',7,3,2,10);
    if(n===0)B('#465346',2,11,4,3);
    else if(n===1)B('#465346',10,2,4,3);
    return;
  }
  if(mark==='inscription'){
    // Old weathered non-interactable engraved strokes in embedded fragments.
    B('#50566a',2,3,12,11);B('#797b8b',3,4,10,8);B('#929482',3,4,10,1);
    B('#555b70',5,6,6,1);B('#555b70',5,8,3,1);B('#555b70',9,8,2,1);
    B('#5d6372',4+n,10,3,1);return;
  }
  // Rough slab platform sunken into grass. Muted rectangular segments leave
  // irregular moss edge; never present a bright telegraph or boundary line.
  B('#515b69',1,1,14,14);B(base,2,2,12,12);B(sheen,2,2,10,1);
  B('#50586a',3,7+n%2,10,1);B('#7a7d89',4,9,5,2);
  if(n%2===0)B('#617052',2,11,3,3);
  else B('#617052',11,3,3,3);
}

// An optional, matte, original texture atlas for the five existing
// marks. Its ten 16px cells stay within each original inset footprint.
// Keep the old procedural mark exactly as the missing / wrong-size fallback.
const atlasColumn:Readonly<Record<RuinsMark,number>>=Object.freeze({
  approach:0,foundation:1,mosaic:2,inscription:3,sanctuary:4,
});
export function paintRuinsTexture(c:CanvasRenderingContext2D,cell:Cell,env?:EnvAssets|null):boolean {
  const art=env?.props['ruin-pavement-v1']?.[0]?.img;
  if(!env||!art||env.hdScale!==3||art.naturalWidth!==240||art.naturalHeight!==96)return false;
  const variant=Math.floor(hash2(cell.x*13,cell.z*19)*2);
  c.save();c.imageSmoothingEnabled=false;
  c.drawImage(art,atlasColumn[cell.mark]*48,variant*48,48,48,cell.x*TILE,cell.z*TILE,TILE,TILE);
  c.restore();
  return true;
}

// Each cell must be dry and unblocked at painter creation on the real map.
export function ruinsGroundCells(input:Input):readonly Cell[]{
  const cells:Cell[]=[];
  for(let z=58;z<=75;z++)for(let x=65;x<=93;x++){
    const mark=ruinsGroundMark(x,z,input.getG(x,z));
    if(mark&&!input.query.circleBlocked(x*TILE+TILE/2,z*TILE+TILE/2,6))
      cells.push({x,z,mark});
  }
  return cells;
}
// Reuse the existing terrainSurface regional painting callback. Optional
// static texture only; no separate depth job, cache or per-frame draw calls.
// The map lives with the
// world and only 125 or fewer actual cells are assigned on the present layout.
export function createRuinsGroundPainter(input:Input) {
  const planned=new Map(ruinsGroundCells(input).map(cell=>[cell.z*NS+cell.x,cell]));
  return (c:CanvasRenderingContext2D,x:number,z:number,tile:number):void=>{
    if(x<65||x>93||z<58||z>75)return;
    const cell=planned.get(z*NS+x);
    if(cell&&ruinsGroundMark(x,z,tile)===cell.mark&&!paintRuinsTexture(c,cell,input.env))paintRuinsMark(c,cell);
  };
}
