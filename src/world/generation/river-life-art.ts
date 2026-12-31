import type { EnvAssets } from '../../assets';
import type { Building } from '../../data';
import { POIS,TILE } from '../../data';
import { RIVER_LODGE } from './river-rest';
import { NS,T,tileToWorld } from './tiles';
type GroundQuery={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};

export function isRiverLodge(b:Readonly<Building>){
 const p=RIVER_LODGE;return b.kind==='house'&&b.tx===p.tx&&b.tz===p.tz&&b.tw===p.tw&&b.th===p.th;
}

/** Exact existing closed lodge only; art, paving apron and contained anchors
 * never change the original collision or advertise a new inn. */
export function riverResidenceArt(b:Readonly<Building>,env:EnvAssets|null){
 if(!isRiverLodge(b)||!env)return null;
 const s=env.buildings['river-life-river-lodge'];if(!s)return null;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;if(!w||!h)return null;
 const center=(b.tx+b.tw/2)*TILE,base=(b.tz+b.th)*TILE,x=center+s.ox,y=base+s.oy;
 return {door:center,smoke:null,body:{x0:x,x1:x+w,y0:y,y1:y+h,y:base,radius:b.tw*TILE/2,
  draw(c:CanvasRenderingContext2D){c.imageSmoothingEnabled=true;c.drawImage(s.img,x,y,w,h);}}};
}

export function riverLifeGroundJob(env:EnvAssets|null,id:string,x:number,y:number,opacity=1){
 const s=env?.props['river-life-'+id]?.[0];if(!env||!s)return null;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;if(!w||!h)return null;
 const left=x+s.ox,top=y+s.oy;
 return {x0:left,x1:left+w,y0:top,y1:top+h,y,radius:0,ground:true as const,
  draw(c:CanvasRenderingContext2D){c.save();c.globalAlpha=opacity;c.imageSmoothingEnabled=false;c.drawImage(s.img,left,top,w,h);c.restore();}};
}

const dry=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FOREST||t===T.DIRT||t===T.DIRT_DARK||t===T.WOOD||t===T.STONE||t===T.SAND||t===T.BRIDGE;
const wet=(t:number)=>t===T.WATER||t===T.WATER_DEEP;
export function riverLifeDetails(env:EnvAssets|null,input:GroundQuery,buildings:readonly Building[]){
 const jobs:NonNullable<ReturnType<typeof riverLifeGroundJob>>[]=[];
 const place=(id:string,tx:number,tz:number,alpha:number)=>{
  const x=tileToWorld(tx),y=tileToWorld(tz),a=Math.floor(tx),b=Math.floor(tz);
  if(!dry(input.getG(a,b))||input.query.circleBlocked(x,y,6))return;
  const j=riverLifeGroundJob(env,id,x,y,alpha);if(j)jobs.push(j);
 };
 if(buildings.some(isRiverLodge)){
  place('drainage-stones',168,294,.64);place('drainage-stones',173,294,.64);
  place('repair-planks',169,294,.76);
 }
 const camp=POIS.find(p=>p.id==='camp_south'&&p.tx===176&&p.tz===298);
 if(camp)place('campfire-ash',camp.tx+.45,camp.tz+.2,.76);
 // Original Moon River bridge abutments, outside the main central travel
 // strip, plus original west/east creek crossing edges. Never add a deck.
 place('bridge-moss-stones',153,311,.62);
 place('bridge-moss-stones',165,320,.57);
 place('bridge-moss-stones',120,70,.6);
 place('bridge-moss-stones',126,71,.6);
 // Existing west-bank clearing, dry route branches only. Low root art is
 // flat and deliberately does not imply a collidable new tree.
 place('creek-root-grass',94,81,.47);place('creek-root-grass',95,82,.49);
 place('drainage-stones',104,76,.36);place('drainage-stones',112,78,.46);
 return jobs;
}

/** Tiny quiet return-flow, in the original water only, below the actual
 * original rod and float. No splash reward or fake fishing target. */
export function riverReturnFlowJob(input:GroundQuery){
 const p=POIS.find(p=>p.id==='fishing_river'&&p.tx===146&&p.tz===312);
 if(!p)return null;
 const tx=p.tx,tz=p.tz+2;if(!wet(input.getG(tx,tz)))return null;
 const x=tileToWorld(tx),y=tileToWorld(tz);
 return {x0:x-6,x1:x+6,y0:y-3,y1:y+4,y,radius:0,ground:true as const,motion:'town' as const,
  draw(c:CanvasRenderingContext2D,t:number){
   c.save();c.globalAlpha=.15+.05*Math.sin(t*2.2);c.fillStyle='#d8f2e4';
   const dy=Math.sin(t*1.3);c.fillRect(x-4,y+dy,6,1);c.fillRect(x+1,y+2+dy,3,1);c.restore();
  }};
}

/** Main Moon River crossing only; the original irregular bank outline and
 * 105 traversable BRIDGE cells keep their existing topology and collision.
 * The atlas is contiguous in world coordinates, not repeated per tile. */
export function moonRiverBridgeCells(input:GroundQuery){
 const cells:{x:number;z:number}[]=[];
 for(let z=311;z<=320;z++)for(let x=153;x<=165;x++){
  if(input.getG(x,z)===T.BRIDGE&&!input.query.circleBlocked(tileToWorld(x),tileToWorld(z),6))cells.push({x,z});
 }
 return cells;
}

export function createMoonRiverBridgePainter(input:GroundQuery&{env?:EnvAssets|null}){
 const cells=new Set(moonRiverBridgeCells(input).map(({x,z})=>z*NS+x));
 return(c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
  if(tile!==T.BRIDGE||x<153||x>165||z<311||z>320||!cells.has(z*NS+x))return;
  const env=input.env,art=env?.props['river-bridge-material-v1']?.[0]?.img;
  if(env?.hdScale!==3||art?.naturalWidth!==624||art.naturalHeight!==480)return;
  // Preserve original two-pixel abutment detail on land transitions. The
  // contact with the water and any original ground fixtures remains unchanged.
  const left=input.getG(x-1,z)!==T.BRIDGE?2:0,right=input.getG(x+1,z)!==T.BRIDGE?2:0;
  const top=input.getG(x,z-1)!==T.BRIDGE?2:0,bottom=input.getG(x,z+1)!==T.BRIDGE?2:0;
  const w=TILE-left-right,h=TILE-top-bottom;
  c.save();c.imageSmoothingEnabled=false;
  c.drawImage(art,(x-153)*48+3*left,(z-311)*48+3*top,3*w,3*h,x*TILE+left,z*TILE+top,w,h);
  c.restore();
 };
}
