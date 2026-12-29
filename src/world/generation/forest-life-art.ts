import type { EnvAssets } from '../../assets';
import type { Building } from '../../data';
import { POIS,TILE,STRONGHOLD_BY_ID,strongholdAnchorPos } from '../../data';
import { isForestWatchpost } from './forest-watchpost';
import { T,tileToWorld } from './tiles';

type GroundQuery={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
/** Existing 4×3 closed watchpost only. Same feet and collision, no new
 * doorway, lamp or travel connection. */
export function forestWatchpostArt(b:Readonly<Building>,env:EnvAssets|null){
 if(!isForestWatchpost(b)||!env)return null;
 const s=env.buildings['forest-life-watchpost-cabin'];if(!s)return null;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;if(!w||!h)return null;
 const center=(b.tx+b.tw/2)*TILE,base=(b.tz+b.th)*TILE,x=center+s.ox,y=base+s.oy;
 return {x0:x,x1:x+w,y0:y,y1:y+h,y:base,radius:b.tw*TILE/2,
  draw(c:CanvasRenderingContext2D){c.imageSmoothingEnabled=true;c.drawImage(s.img,x,y,w,h);}};
}

export function forestLifeGroundJob(env:EnvAssets|null,id:string,x:number,y:number,alpha=1){
 const s=env?.props['forest-life-'+id]?.[0];if(!env||!s)return null;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;if(!w||!h)return null;
 const left=x+s.ox,top=y+s.oy,motion=id==='worn-leather-mat';
 return {x0:left,x1:left+w,y0:top-1,y1:top+h+1,y,radius:0,ground:true as const,
   ...(motion?{motion:'town' as const}:{}),
   draw(c:CanvasRenderingContext2D,t:number){
    c.save();c.imageSmoothingEnabled=false;c.globalAlpha=alpha;
    if(motion){const crop=Math.floor(s.img.naturalWidth*.82),main=crop/env.hdScale;
     c.drawImage(s.img,0,0,crop,s.img.naturalHeight,left,top,main,h);
     c.drawImage(s.img,crop,0,s.img.naturalWidth-crop,s.img.naturalHeight,left+main,top+.58*Math.sin(t*Math.PI/2),w-main,h);
    }else c.drawImage(s.img,left,top,w,h);
    c.restore();
   }};
}
const dry=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FOREST||t===T.DIRT||t===T.DIRT_DARK||t===T.WOOD;
export function forestLifeDetails(env:EnvAssets|null,input:GroundQuery,buildings:readonly Building[]){
 const jobs:NonNullable<ReturnType<typeof forestLifeGroundJob>>[]=[];
 const anchor=strongholdAnchorPos(STRONGHOLD_BY_ID.camp);
 const guard=STRONGHOLD_BY_ID.camp.guardOffsets.map(([dx,dz])=>[tileToWorld(272)+dx*TILE,tileToWorld(200)+dz*TILE]);
 const place=(id:string,tx:number,tz:number,alpha:number)=>{
  const x=tileToWorld(tx),y=tileToWorld(tz),a=Math.floor(tx),b=Math.floor(tz);
  if(!dry(input.getG(a,b))||input.query.circleBlocked(x,y,6))return;
  // Preserve the original marker, ranger and guard silhouette. Very low
  // ground art near footpaths does not change their movement or state.
  if(Math.hypot(x-anchor.x,y-anchor.y)<23||Math.hypot(x-tileToWorld(272),y-tileToWorld(197))<18||guard.some(([gx,gy])=>Math.hypot(x-gx!,y-gy!)<15))return;
  const j=forestLifeGroundJob(env,id,x,y,alpha);if(j)jobs.push(j);
 };
 place('pine-roots',288,181,.52);
 const chest=POIS.find(p=>p.id==='chest_forest'&&p.tx===292&&p.tz===186);
 if(chest){place('pressed-grass',291,185,.46);place('pressed-grass',293,185,.44);}
 if(buildings.some(isForestWatchpost)){
  place('pine-roots',280,190,.38);place('pressed-grass',285,192,.45);
  place('mud-footprints',274,192,.43);place('mud-footprints',273,195,.39);
  place('pressed-grass',270,196,.34);place('pressed-grass',268,199,.46);
 }
 // The existing night merchant remains at its original interaction. A
 // worn, subdued ground mat to one side is not a display, shop or signal;
 // it is flat by day, with no new visibility/interaction state.
 place('frayed-straw-mat',276,199,.42);
 return jobs;
}
