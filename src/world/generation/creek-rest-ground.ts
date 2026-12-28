// West-bank rest loop, entirely on existing dry ground. These are static
// decorative marks, not new pathways through collision, new POIs or pickups.
import { TILE } from '../../data';
import { NS, T, hash2 } from './tiles';

type Mark='trail'|'damp'|'shelter'|'plank'|'shore';
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
type Cell=Readonly<{x:number;z:number;tile:number;mark:Mark}>;
const dry=(t:number)=>t===T.GRASS||t===T.FOREST||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.DIRT||t===T.DIRT_DARK;
export function creekRestMark(x:number,z:number):Mark|null{
  // Neither the original camp nor original fishing interaction gets painted
  // over. The northern chest and existing bridge also stay unmarked.
  if((x===96&&z===80)||(x===114&&z===82))return null;
  if(z===83&&(x===97||x===98))return 'plank';
  if((x===95&&z===82)||(x===96&&z===82)||(x===95&&z===83)||(x===96&&z===83))return 'shelter';
  if(x>=113&&x<=115&&z>=80&&z<=83)return 'shore';
  // Join the original ruins road at two existing dry spurs.
  if(x===104&&z>=72&&z<=79)return 'trail';
  if(x===112&&z>=72&&z<=81)return 'trail';
  if(z===79&&x>=97&&x<=103)return 'trail';
  if(x===97&&z===80)return 'trail';
  if(z===81&&x>=97&&x<=111)return 'trail';
  if(z>=78&&z<=84&&x>=94&&x<=100){
    if((z===78||z===84)&&(x===94||x>=99))return null;
    return 'damp';
  }
  // Sparse side wear: never a second solid lane or a causeway toward water.
  if((z===80||z===82)&&x>=101&&x<=110&&hash2(x*5,z*7)<.38)return 'damp';
  return null;
}

export function creekRestCells(input:Input):readonly Cell[]{
  const cells:Cell[]=[];
  for(let z=72;z<=84;z++)for(let x=94;x<=115;x++){
    const mark=creekRestMark(x,z),tile=input.getG(x,z);
    if(mark&&dry(tile)&&!input.query.circleBlocked(x*TILE+8,z*TILE+8,6))cells.push({x,z,tile,mark});
  }
  const hasPair=cells.filter(c=>c.mark==='plank').length===2;
  return cells.filter(c=>hasPair||c.mark!=='plank');
}

function paint(c:CanvasRenderingContext2D,cell:Cell,adjacent:(dx:number,dz:number)=>boolean){
  const {x,z,mark}=cell,u=x*TILE,v=z*TILE,n=Math.floor(hash2(x*17,z*13)*5);
  const B=(color:string,dx:number,dy:number,w:number,h:number)=>{
    c.fillStyle=color;c.fillRect(u+dx,v+dy,w,h);
  };
  // Shape the wear as a union of connected rounded arms rather than a
  // rectangular tile wash. The same global pixel hash controls both sides
  // of each tile boundary, so no visible squares or sharp seams emerge.
  const left=adjacent(-1,0),right=adjacent(1,0),up=adjacent(0,-1),down=adjacent(0,1);
  const soil=mark==='trail'?'rgba(124,110,77,.74)':'rgba(78,94,77,.48)';
  const edge=mark==='trail'?'rgba(82,94,64,.36)':'rgba(51,77,64,.30)';
  const core=mark==='trail'?'rgba(148,129,88,.58)':'rgba(98,117,92,.39)';
  const dist=(px:number,py:number)=>{
    let d=Math.hypot(px-7.5,py-7.5);
    if(left&&px<7.5)d=Math.min(d,Math.abs(py-7.5));
    if(right&&px>7.5)d=Math.min(d,Math.abs(py-7.5));
    if(up&&py<7.5)d=Math.min(d,Math.abs(px-7.5));
    if(down&&py>7.5)d=Math.min(d,Math.abs(px-7.5));
    return d;
  };
  for(let py=0;py<16;py++){
    let previous='',start=0;
    for(let px=0;px<=16;px++){
      const q=hash2(u+px,v+py),d=dist(px,py);
      const width=(mark==='trail'?5.2:6.3)+(q-.5)*1.4;
      const color=px===16||d>width+1.4?'':d>width-.5?edge:q>.89?core:soil;
      if(color!==previous){if(previous)B(previous,start,py,px-start,1);previous=color;start=px;}
    }
  }
  if(mark==='damp'){
    if(n%2===0){
      B('rgba(52,81,76,.41)',5,8,7,2);B('rgba(52,81,76,.41)',6,7,4,1);
      B('rgba(119,135,108,.38)',6,8,3,1);
    }
  }
  if(mark==='shelter'){
    // Ragged wet tarp, flat on the ground (no fake standing wall).
    B('#655f4c',2,4,12,8);B('#817f63',3,3,10,4);
    B('#555c52',4,7,7,5);B('#98977c',3,3,5,1);
    B('#494e42',8,9,5,2);B('#737b68',2,11,7,1);
  }
  if(mark==='plank'){
    // One collapsed wooden pole across two valid cells, fully flat/still.
    const left=x===97?2:0,right=x===97?16:13;
    B('#405047',left,7,right-left,5);
    B('#756d51',left,7,right-left,3);
    B('#a29770',left,7,right-left,1);
    B('#565e4e',left+1,11,right-left-2,1);
    B('#9a8b66',x===97?9:4,8,3,1);
  }
  if(mark==='shore'){
    // Low, flat embedded stepping stones, not a bridge over water.
    const a=n%3;
    B('#526861',3+a,4,7,5);B('#7b8d7d',3+a,4,6,2);
    B('#9caa94',4+a,4,3,1);B('#415b53',4+a,8,5,1);
    if(n%2===0){B('#566b60',10,11,4,3);B('#84937e',10,11,3,1);}
  }
}

export function createCreekRestGroundPainter(input:Input){
  const marks=new Map(creekRestCells(input).map(c=>[c.z*NS+c.x,c]));
  return (c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
    if(x<94||x>115||z<72||z>84)return;
    const cell=marks.get(z*NS+x);
    if(cell&&cell.tile===tile)paint(c,cell,(dx,dz)=>marks.has((z+dz)*NS+x+dx));
  };
}
