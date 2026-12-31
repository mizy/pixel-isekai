/** Distinct overhead crop rosettes on existing non-interactive farm soil only.
 * The original wheat stripes, terrain ids, obstacles and garden pickups are unchanged. */
import { TILE } from '../../data';
import type { EnvAssets } from '../../assets';
import { NS, T, tileToWorld } from './tiles';

type GroundQuery=Readonly<{getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}}>;
type CropPatch=Readonly<{x:number;z:number;kind:'mature'|'young';cells:readonly number[]}>;
const plots=Object.freeze([[194,148],[224,148],[194,164],[224,164],[194,178],[224,178],[194,192],[224,192]] as const);
const width=4;
export function farmVegetablePatches(input:GroundQuery):readonly CropPatch[]{
  return plots.flatMap(([x,z],i)=>{
    // Four non-overlapping 4x1 patches of different maturity in alternating
    // ORIGINAL vegetable-soil rows. Vary horizontal starts rather than tile
    // the same picture across the field. No wheat, perimeter or road paints.
    const shift=(i%2?2:0)+Math.floor(i/2)%3, early=Math.floor(i/2)%2!==0;
    const first=early?'mature' as const:'young' as const,second=early?'young' as const:'mature' as const;
    const plans=[{x:x+3+shift,z:z+1,kind:first},
      {x:x+13-shift,z:z+3,kind:second},
      {x:x+7+shift,z:z+5,kind:first},
      {x:x+17-shift,z:z+7,kind:second}];
    return plans.flatMap(p=>{
      const cells=Array.from({length:width},(_,k)=>p.x+k);
      if(!cells.every(cx=>input.getG(cx,p.z)===T.HERB_SOIL&&!input.query.circleBlocked(tileToWorld(cx),tileToWorld(p.z),6)))return [];
      return [{...p,cells:Object.freeze(cells)}];
    });
  });
}
export function createFarmVegetablePainter(input:GroundQuery,env:EnvAssets|null){
  const cells=new Map(farmVegetablePatches(input).flatMap(p=>p.cells.map(x=>[p.z*NS+x,p] as const)));
  return(c:CanvasRenderingContext2D,x:number,z:number,tile:number):void=>{
    if(!env||tile!==T.HERB_SOIL||x<194||x>=249||z<148||z>=202)return;
    const p=cells.get(z*NS+x);if(!p)return;
    const s=env.props['farm-vegetable-'+p.kind+'-v1']?.[0];
    const w=width*TILE,h=TILE;
    if(!s||s.img.naturalWidth!==w*env.hdScale||s.img.naturalHeight!==h*env.hdScale)return;
    // Original terrain cache chunks clip by each constituent tile. One
    // unbroken source position for every tile prevents seams at chunk edges.
    c.save();c.beginPath();c.rect(x*TILE,z*TILE,TILE,TILE);c.clip();
    c.imageSmoothingEnabled=false;c.drawImage(s.img,p.x*TILE,p.z*TILE,w,h);c.restore();
  };
}
