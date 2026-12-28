// Static details over the existing walkable masonry only. They are old
// inlaid floor stone, damp staining and iron impressions, not new furniture,
// barriers, drops or attack indicators.
import { hash, type Paint } from './masonry';

type Mark='inlay'|'entry-wear'|'drain'|'damp'|'iron';
type FloorCell=Readonly<{x:number;z:number;mark:Mark}>;

export function interiorFloorMark(x:number,z:number):Mark|null {
  // Two faded stone panels framing the entrance hall's open center.
  // Original exit stairs, middle gold border and doorway are untouched.
  if(x>=4&&x<=8&&(z===7||z===8||z===12||z===13)){
    if((x===4||x===8)&&(z===7||z===13))return 'entry-wear';
    return 'inlay';
  }
  if((x===3||x===9)&&(z===7||z===8||z===12||z===13))return 'entry-wear';
  // The prison once had shallow drainage along both wall edges. Leave
  // the central corridor and the throne room's original regalia clear.
  if((x===13||x===21)&&((z>=5&&z<=8)||(z>=12&&z<=16)))return 'drain';
  if((x===14||x===20)&&((z>=5&&z<=7)||(z>=13&&z<=16)))return 'damp';
  if((x===15&&z===5)||(x===19&&z===15))return 'iron';
  if((x===15||x===19)&&(z===6||z===7||z===13||z===14||z===16))return 'damp';
  return null;
}

export function interiorFloorCells(open:(x:number,z:number)=>boolean):readonly FloorCell[]{
  const cells:FloorCell[]=[];
  for(let z=5;z<=16;z++)for(let x=3;x<=21;x++){
    const mark=interiorFloorMark(x,z);
    if(mark&&open(x,z))cells.push({x,z,mark});
  }
  return cells;
}

export function paintDungeonInterior(p:Paint,open:(x:number,z:number)=>boolean){
  const cells=interiorFloorCells(open);
  const planned=new Map(cells.map(c=>[c.z*32+c.x,c.mark]));
  for(const {x,z,mark} of cells){
    const u=x*16,v=z*16,n=Math.floor(hash(x*17,z*13)*5);
    // Restrict each decoration to its original open 16px cell. The
    // owner paints original props, bars and torches on top as before.
    const B=(dx:number,dy:number,w:number,h:number,color:string)=>p(u+dx,v+dy,w,h,color);
    if(mark==='inlay'){
      const west=planned.get(z*32+x-1)==='inlay',east=planned.get(z*32+x+1)==='inlay';
      const north=planned.get((z-1)*32+x)==='inlay',south=planned.get((z+1)*32+x)==='inlay';
      const l=west?0:2,r=east?16:14,t=north?0:2,b=south?16:14;
      // A weathered flush stone panel stretches across the original
      // flagstones. Leave their joints visible rather than draw per-tile
      // raised squares (which could be mistaken for pressure plates).
      B(l,t,r-l,b-t,'#7e879528');
      B(l+1,t+1,r-l-2,b-t-2,'#78878c11');
      const grout=(x+z)%2===0?'#9e9b8e30':'#9e9b8e23';
      if(!north&&n!==0)B(l+2,t+1,r-l-4,1,grout);
      if(!south&&n!==3)B(l+1,b-2,r-l-2,1,'#84857935');
      if(!west)B(l+1,t+2,1,b-t-4,grout);
      if(!east)B(r-2,t+2,1,b-t-4,grout);
      // Interrupted smaller bands follow the horizontal original flooring.
      if(n!==1){B(l+1,6,r-l-2,1,'#59657631');}
      if(n===0||n===4){B(4,4,2,2,'#242b3b88');B(6,6,1,3,'#252b3b80');B(7,8,3,1,'#262c3b70');}
      else {B(5+n,5,3,1,'#acb3a840');B(8,10+n%2,4,1,'#161b2a35');}
    }else if(mark==='entry-wear'){
      B(4+n,6,6,3,'#77808b25');B(3+n,8,4,2,'#171b2c44');
      B(7,10,4,1,'#545c6b');
      B(9,11,2,1,'#1d2335');
    }else if(mark==='drain'){
      const inner=x===13?6:8;
      B(inner,0,5,16,'#171e2d60');
      B(inner+1,0,3,16,'#131a2a8c');
      B(inner+4,0,1,16,'#53655f48');
      for(const dy of [3,10])B(inner+1,dy,3,1,'#64756b5c');
      B(inner+1,n+2,2,2,'#324f4d70');
      B(x===13?12:4,6+n,3,2,'#526e633b');
    }else if(mark==='damp'){
      // Broken bloom of seepage, not a solid puddle or phase marker.
      // Uneven translucent seepage, elongated from the side of the cell
      // toward its wall, with clipped and softly staggered contours.
      const towardWall=x<17?-1:1;
      for(let row=0;row<9;row++){
        const phase=hash(u+row,v+n*7),dy=3+row;
        const w=Math.max(2,Math.round(10-4*Math.abs(row-4)/4+phase*2));
        const dx=towardWall<0?1+Math.floor(phase*3):15-w-Math.floor(phase*3);
        B(dx,dy,w,1,row===0||row===8?'#44635f20':'#44635f3e');
        if(row===3&&n%2===0)B(dx+1,dy,Math.max(1,w-3),1,'#73897b29');
      }
      if(n>1)B(4,12,5,1,'#131d294e');
    }else{
      // Small dull rust imprint of broken links; flat and visibly weathered.
      for(const [dx,dy] of (x<17?[[4,4],[8,6],[10,10]]:[[10,3],[7,7],[4,10]])){
        B(dx,dy,4,3,'#24232d');B(dx+1,dy,2,1,'#6f655e');
        B(dx,dy+1,1,2,'#4e4b4c');B(dx+3,dy+1,1,2,'#765c50');
        B(dx+1,dy+2,2,1,'#474148');
      }
    }
  }
}
