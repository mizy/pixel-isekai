import type { EnvAssets } from '../../assets';
import { interiorFloorCells } from './interior-art';
type Open=(x:number,z:number)=>boolean;
type Placement=Readonly<{id:string;x:number;z:number;alpha:number;wall?:true;vertical?:true}>;
/** Single-tile surface treatments on original open floor or original solid
 * wall end only. No new geometry, door, bars, collision or combat target. */
export function dungeonLifePlacements(open:Open):readonly Placement[]{
 const originalFloor=new Set(interiorFloorCells(open).map(c=>c.x+':'+c.z));
 const plan:Placement[]=[
  {id:'stair-edge',x:4,z:9,alpha:.72},{id:'stair-edge',x:4,z:11,alpha:.55},
  {id:'torch-soot',x:1,z:7,alpha:.59,wall:true},{id:'torch-soot',x:1,z:13,alpha:.48,wall:true},
  {id:'fine-cracks',x:6,z:7,alpha:.43},{id:'fine-cracks',x:8,z:12,alpha:.42},
  {id:'inlaid-fragments',x:5,z:8,alpha:.43},{id:'inlaid-fragments',x:7,z:13,alpha:.43},
  {id:'wall-end',x:11,z:8,alpha:.57,wall:true},{id:'wall-end',x:12,z:12,alpha:.54,wall:true},
  {id:'iron-footing',x:14,z:3,alpha:.63},{id:'iron-footing',x:16,z:3,alpha:.63},{id:'iron-footing',x:19,z:3,alpha:.63},
  {id:'damp-stone',x:14,z:6,alpha:.44},{id:'damp-stone',x:20,z:14,alpha:.44},
  {id:'drain-groove',x:13,z:7,alpha:.43,vertical:true},{id:'drain-groove',x:21,z:14,alpha:.43,vertical:true},
  {id:'wall-end',x:22,z:8,alpha:.59,wall:true},{id:'wall-end',x:23,z:12,alpha:.53,wall:true},
  {id:'threshold-slab',x:23,z:9,alpha:.55},{id:'threshold-slab',x:23,z:11,alpha:.55},
 ];
 return plan.filter(p=>{
  if(p.x<0||p.x>=32||p.z<0||p.z>=20)return false;
  if(p.wall)return !open(p.x,p.z)&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>open(p.x+dx!,p.z+dz!));
  if(!open(p.x,p.z))return false;
  return ['stair-edge','iron-footing','threshold-slab'].includes(p.id)||originalFloor.has(p.x+':'+p.z);
 });
}
/** Static pre-render only. Per-cell clipping remains independent of
 * game navigation. Existing stairs, bars, regalia, torches draw afterwards. */
export function paintDungeonLife(ctx:CanvasRenderingContext2D,open:Open,env:EnvAssets|null){
 if(!env)return 0;
 let count=0;
 for(const p of dungeonLifePlacements(open)){
  const s=env.props['dungeon-life-'+p.id]?.[0];if(!s)continue;
  const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;
  if(!w||!h||w>16||h>16)continue;
  const x=p.x*16+8,y=p.z*16+8;
  ctx.save();ctx.globalAlpha=p.alpha;ctx.imageSmoothingEnabled=false;
  if(p.vertical){ctx.translate(x,y);ctx.rotate(Math.PI/2);ctx.drawImage(s.img,-w/2,-h/2,w,h);}
  else ctx.drawImage(s.img,x-w/2,y-h/2,w,h);
  ctx.restore();count++;
 }
 return count;
}
