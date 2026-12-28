// Flat street wear around the EXISTING east-market cart and storage apron.
// No tile, collision, object, prop, NPC, lamp or interaction is created.
import { TILE } from '../../data';
import { NS, T, hash2 } from './tiles';
type Mark='access'|'yard'|'wheel'|'apron';
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
type Cell=Readonly<{x:number;z:number;tile:number;mark:Mark}>;
const grass=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER;
const dirt=(t:number)=>t===T.DIRT||t===T.DIRT_DARK;
const paving=(t:number)=>t===T.COBBLE||t===T.COBBLE_DARK||t===T.STONE||t===T.STONE_DARK;
export function eastMarketYardMark(x:number,z:number):Mark|null{
  // Northern approach from the real east-west street, bending toward the
  // existing cart beside the market. Keep the greener fringe and tree intact.
  if((z===163&&x>=174&&x<=175)||(z===164&&x>=174&&x<=175))return 'access';
  // Existing cart parking and wheel marks linking to the paved stock apron.
  if(z===165&&x>=173&&x<=176 || z===166&&x>=172&&x<=177 || z===167&&x>=173&&x<=176)
    return 'wheel';
  if(z===164&&x===176 || z===165&&x===177)
    return 'yard';
  // Different material on the original pavement: weathered transition only.
  if(z===165&&x===172 || z===166&&x===171)return 'apron';
  // Side foothold leading from the real western curb to the market apron.
  if(z===163&&x===169 || z===164&&x>=168&&x<=169)return 'access';
  return null;
}
export function eastMarketYardCells(input:Input):readonly Cell[]{
  const cells:Cell[]=[];
  for(let z=163;z<=168;z++)for(let x=168;x<=177;x++){
    const mark=eastMarketYardMark(x,z),tile=input.getG(x,z);
    const valid=mark==='apron'?paving(tile):grass(tile)||dirt(tile);
    if(mark&&valid&&!input.query.circleBlocked(x*TILE+8,z*TILE+8,6))cells.push({x,z,tile,mark});
  }
  return cells;
}
function paint(c:CanvasRenderingContext2D,cell:Cell){
  const {x,z,mark}=cell,u=x*TILE,v=z*TILE;
  const B=(color:string,i:number,j:number,w:number,h:number)=>{
    c.fillStyle=color;c.fillRect(u+i,v+j,w,h);
  };
  // Existing pavers remain visible through thin muddy traces.
  if(mark==='apron'){
    for(const j of [5,11])for(let i=0;i<16;i+=3){
      const n=hash2(u+i,v+j);
      if(n>.2){B('rgba(99,75,53,.25)',i,j,Math.min(3,16-i),1);if(n>.67)B('rgba(171,139,92,.30)',i,j+1,1,1);}
    }
    return;
  }
  // Compute the surface from world-coordinate curves, not one circle per
  // tile. A cart yard should be a continuous worn patch with a soft perimeter.
  const seg=(px:number,py:number,ax:number,ay:number,bx:number,by:number)=>{
    const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(px-ax-dx*t,py-ay-dy*t);
  };
  const depth=(i:number,j:number)=>{
    const px=x+(i+.5)/16,py=z+(j+.5)/16;
    const oval=1-Math.hypot((px-175.05)/2.15,(py-166.3)/1.48);
    // Curved connection to the real northern street and the western paving.
    const north=Math.max(.54-seg(px,py,174.85,163,174.65,164.35),.55-seg(px,py,174.65,164.35,175.1,166.1));
    const west=.68-seg(px,py,172.5,166.2,175.3,166.1);
    const foot=Math.max(.35-seg(px,py,169.5,163,169.45,164.6),.38-seg(px,py,169.45,164.6,168.65,164.8));
    return Math.max(oval,north,west,foot);
  };
  for(let j=0;j<16;j++){
    let prev='',from=0;
    for(let i=0;i<=16;i++){
      const q=hash2(u+i,v+j),d=depth(i,j)+(q-.5)*.17;
      const tint=i===16||d<=0?'':d<.12?'rgba(105,91,57,.22)':d<.25?'rgba(116,91,57,.43)':
        q>.94?'rgba(153,117,80,.58)':'rgba(120,88,60,.67)';
      if(tint!==prev){if(prev)B(prev,from,j,i-from,1);prev=tint;from=i;}
    }
  }
  if(mark==='wheel'){
    for(let j=1;j<15;j++)for(let i=1;i<15;i++){
      const px=x+i/16,py=z+j/16;
      const d=Math.min(seg(px,py,172.6,166.04,176.2,165.93),seg(px,py,172.6,166.55,176.2,166.43));
      const n=hash2(u+i,v+j);
      if(d<.045&&depth(i,j)>.23&&n>.20)B('rgba(74,55,43,.37)',i,j,1,1);
      else if(d<.09&&depth(i,j)>.23&&n>.79)B('rgba(171,139,90,.31)',i,j,1,1);
    }
  }

  if(mark==='yard'||mark==='wheel'){
    // Small half-buried aggregate in the existing wear, no raised prop.
    const q=hash2(x*11,z*13);
    if(q>.38){const i=4+Math.floor(q*5),j=8+Math.floor(q*3);if(depth(i,j)>.25){B('#796f60a0',i,j,3,2);B('#bba4838c',i,j,2,1);}}
  }
}
export function createEastMarketYardPainter(input:Input){
  const marks=new Map(eastMarketYardCells(input).map(c=>[c.z*NS+c.x,c]));
  return (c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
    if(x<168||x>177||z<163||z>168)return;
    const cell=marks.get(z*NS+x);
    if(cell&&cell.tile===tile)paint(c,cell);
  };
}
