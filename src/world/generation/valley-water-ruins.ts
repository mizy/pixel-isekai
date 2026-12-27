// Ruined masonry in existing blocked water: the original shore, crossings,
// movement, quests, saves and water tile kinds stay exactly the same.
// This painter belongs only to the Faded Valley's static terrain surface.
import { TILE } from '../../data';
import { T } from './tiles';

type Pier = Readonly<{x:number;z:number;w:number;h:number;style:'quay'|'ridge';east:boolean}>;
export const VALLEY_WATER_PIERS:readonly Pier[]=Object.freeze([
  Object.freeze({x:44,z:43,w:2,h:3,style:'quay',east:false}),
  Object.freeze({x:50,z:53,w:2,h:3,style:'quay',east:true}),
  Object.freeze({x:44,z:73,w:2,h:3,style:'ridge',east:false}),
  Object.freeze({x:50,z:83,w:2,h:3,style:'ridge',east:true}),
]);
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
const wet=(tile:number)=>tile===T.WATER||tile===T.WATER_DEEP;
const at=(p:Pier,x:number,z:number)=>x>=p.x&&x<p.x+p.w&&z>=p.z&&z<p.z+p.h;
const protectedRow=(z:number)=>z>=47&&z<=51||z>=77&&z<=81;

export function valleyWaterPiers({getG,query}:Input):readonly Pier[]{
  return VALLEY_WATER_PIERS.filter(p=>{
    // An incomplete pier must not turn into a one-tile spurious path. Every
    // footprint cell must remain existing water and be unwalkable.
    for(let z=p.z;z<p.z+p.h;z++)for(let x=p.x;x<p.x+p.w;x++){
      if(protectedRow(z)||!wet(getG(x,z))||!query.circleBlocked(x*TILE+TILE/2,z*TILE+TILE/2,6))return false;
    }
    return true;
  });
}
type Fill=(color:string,x:number,y:number,w:number,h:number)=>void;

// Draw the same 2×3 world-space form once per clipped tile. No neighbouring
// chunk needs to be present; no shape can escape its original water cells.
function pierForm(p:Pier,fill:Fill){
  // Submerged flat shadow, then continuous stone walls and stepped slabs.
  // Coordinates are local to the 32x48 footprint. All columns retain a
  // surrounding water gutter; these are broken vertical supports, not decks.
  const bottom=p.style==='quay'?'#42475b':'#454f5c',
    wall=p.style==='quay'?'#626070':'#626c75',
    top=p.style==='quay'?'#92929a':'#8e9d99',
    edge=p.style==='quay'?'#b8b6b2':'#b0beba',
    shade=p.style==='quay'?'#595461':'#51606a',
    moss=p.style==='quay'?'#657b73':'#627f70';
  fill('rgba(22,49,69,.58)',2,3,28,42);
  fill(bottom,5,9,22,34);
  fill(bottom,2,14,4,24);fill(bottom,26,17,4,21);
  // Face is darker and interrupted by mortar seams and recessed repairs.
  fill(wall,5,12,22,29);
  fill(shade,5,19,22,2);fill(shade,5,29,22,2);fill(shade,5,38,22,2);
  fill(shade,12,20,2,9);fill(shade,18,31,2,7);
  fill('#7c8690',7,14,16,2);fill('#737e83',7,23,8,2);
  fill('#707d83',20,32,4,2);
  // Separate upper, middle and lower ruined shoulder stones. Mirroring only
  // changes the weathered side; no continuous route through the water.
  fill(bottom,7,3,18,13);fill(top,8,3,16,11);fill(edge,9,4,12,2);
  fill(bottom,4,13,24,9);fill(top,5,13,22,7);fill(edge,6,14,19,1);
  fill(shade,13,13,2,7);fill(shade,21,15,1,5);
  const crack=p.east?10:20;
  fill(shade,crack,5,2,6);fill(shade,crack-2,10,3,2);
  if(p.style==='ridge'){
    // Short terraced buttresses at the southern stone path, rough caps.
    fill(bottom,3,23,11,9);fill(top,4,23,9,7);fill(edge,4,23,7,1);
    fill(bottom,19,26,10,9);fill(top,20,26,8,7);fill(edge,20,26,6,1);
    fill(moss,8,34,6,3);fill(moss,21,40,5,2);
  }else{
    // Broken old quay masonry, dry inset mooring hole as visual wear only.
    fill(shade,9,7,5,4);fill(edge,10,6,3,1);
    fill(moss,p.east?6:21,24,5,3);fill(moss,p.east?22:8,36,4,3);
    fill(wall,11,40,9,2);
  }
  // Waterline, not a hazard ring or an interaction icon.
  fill('rgba(93,172,181,.63)',3,44,7,1);
  fill('rgba(93,172,181,.63)',18,44,10,1);
}
export function createValleyWaterRuins(input:Input){
  const piers=valleyWaterPiers(input);
  function pierAt(x:number,z:number,tile:number){
    if(!wet(tile))return undefined;
    // Tiny fixed plan: no per-frame allocation, only four regional records.
    for(const p of piers)if(at(p,x,z))return p;
    return undefined;
  }
  function paint(c:CanvasRenderingContext2D,tx:number,tz:number,tile:number){
    const p=pierAt(tx,tz,tile);if(!p)return;
    const baseX=p.x*TILE,baseY=p.z*TILE,
      x0=tx*TILE,y0=tz*TILE,x1=x0+TILE,y1=y0+TILE;
    pierForm(p,(color,x,y,w,h)=>{
      const l=Math.max(baseX+x,x0),t=Math.max(baseY+y,y0),
        r=Math.min(baseX+x+w,x1),b=Math.min(baseY+y+h,y1);
      if(r<=l||b<=t)return;
      c.fillStyle=color;c.fillRect(l,t,r-l,b-t);
    });
  }
  // Precompute exact opaque rectangle footprints once. A ripple glyph is
  // skipped only if its 7×2 pixel bounds intersect stone; free water within
  // the same tile and all neighbouring waves retain the original animation.
  const footprints=new Map<Pier,readonly [number,number,number,number][]>();
  for(const p of piers){
    const boxes:[number,number,number,number][]=[];
    pierForm(p,(col,x,y,w,h)=>{if(!col.startsWith('rgba('))boxes.push([x,y,x+w,y+h]);});
    footprints.set(p,boxes);
  }
  function occludesMotion(tx:number,tz:number,tile:number,x:number,y:number,w:number,h:number){
    const p=pierAt(tx,tz,tile);if(!p)return false;
    const left=(tx-p.x)*TILE+x,top=(tz-p.z)*TILE+y,right=left+w,bottom=top+h;
    for(const [a,b,c,d] of footprints.get(p)??[])if(left<c&&right>a&&top<d&&bottom>b)return true;
    return false;
  }
  return Object.freeze({paint,occludesMotion});
}
