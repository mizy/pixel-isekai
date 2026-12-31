/** One existing wheat row per farm plot shows a distinct growth stage, while
 * the other original mature gold rows, vegetable soil and boundaries stay intact.
 * Source texture spans are whole authored rows, not repeated per-cell sprites. */
import { TILE } from '../../data';
import type { EnvAssets } from '../../assets';
import { NS,T,tileToWorld } from './tiles';
type Input={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
type Span=Readonly<{x:number;z:number;width:number;variant:number;cells:readonly number[]}>;
const plots=Object.freeze([[194,148],[224,148],[194,164],[224,164],[194,178],[224,178],[194,192],[224,192]] as const);
export function farmWheatSpans(input:Input):readonly Span[]{
 return plots.flatMap(([x,z],i)=>{
  const row=z+4,cells=Array.from({length:23},(_,k)=>x+k+1);
  if(!cells.every(tx=>input.getG(tx,row)===T.CROP&&!input.query.circleBlocked(tileToWorld(tx),tileToWorld(row),6)))return [];
  const a=(i*3+Math.floor(i/2))%4,b=(a+1+i%3)%4;
  return [{x:x+1,z:row,width:12,variant:a,cells:Object.freeze(cells.slice(0,12))},{x:x+13,z:row,width:11,variant:b,cells:Object.freeze(cells.slice(12))}];
 });
}
export function createFarmWheatPainter(input:Input,env:EnvAssets|null){
 const plan=new Map(farmWheatSpans(input).flatMap(p=>p.cells.map(x=>[p.z*NS+x,p] as const)));
 return(c:CanvasRenderingContext2D,x:number,z:number,tile:number):void=>{
  if(!env||tile!==T.CROP||x<194||x>=249||z<148||z>=202)return;
  const p=plan.get(z*NS+x),art=env.props['farm-wheat-canopy-v1']?.[0]?.img;
  if(!p||env.hdScale!==3||!art||art.naturalWidth!==576||art.naturalHeight!==192)return;
  c.save();c.imageSmoothingEnabled=false;
  c.beginPath();c.rect(x*TILE,z*TILE,TILE,TILE);c.clip();
  c.drawImage(art,0,p.variant*48,576,48,p.x*TILE,p.z*TILE,p.width*TILE,TILE);
  c.restore();
 };
}
