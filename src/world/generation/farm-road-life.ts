import type { EnvAssets } from '../../assets';
import type { Building, Lamp } from '../../data';
import { POIS, TILE } from '../../data';
import { NS, T, hash2, tileToWorld } from './tiles';
import { createFarmVegetablePainter } from './farm-vegetable-ground';
import { createFarmWheatPainter } from './farm-wheat-canopy';

type GroundQuery={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};

/** Only the two already registered, closed farm cottages receive rural art.
 * Footprint, lamps and original optional building fallback are unchanged. */
export function ruralCottageSpec(b:Readonly<Building>){
 if(b.kind!=='house'||b.tw!==6||b.th!==5||b.tz!==138)return null;
 if(b.tx===209)return {id:'thatch-cottage',door:13};
 if(b.tx===226)return {id:'sage-cottage',door:-7};
 return null;
}
export function ruralCottageArt(b:Readonly<Building>,env:EnvAssets|null){
 const spec=ruralCottageSpec(b);if(!spec||!env)return null;
 const s=env.buildings['farm-road-life-'+spec.id];if(!s)return null;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;
 if(!w||!h)return null;
 const center=(b.tx+b.tw/2)*TILE,base=(b.tz+b.th)*TILE,x=center+s.ox,y=base+s.oy;
 return {door:center+spec.door,smoke:null,body:{x0:x,x1:x+w,y0:y,y1:y+h,y:base,radius:b.tw*TILE/2,
  draw(c:CanvasRenderingContext2D){c.imageSmoothingEnabled=true;c.drawImage(s.img,x,y,w,h);}}};
}

/** Flat detail jobs. No change to terrain, collision, reward or world state.
 * The cloth's free edge rises a fraction of a pixel with the wind, while its
 * anchored body and depth remain stable. */
export function farmRoadGroundJob(env:EnvAssets|null,id:string,x:number,y:number,opacity=1){
 const s=env?.props['farm-road-life-'+id]?.[0];
 if(!env||!s)return null;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;
 if(!w||!h)return null;
 const left=x+s.ox,top=y+s.oy,flutter=id==='sage-drying-cloth';
 return {x0:left,x1:left+w,y0:top-1,y1:top+h+1,y,radius:0,ground:true as const,
   ...(flutter?{motion:'town' as const}:{}),
   draw(c:CanvasRenderingContext2D,t:number){
    c.save();c.globalAlpha=opacity;c.imageSmoothingEnabled=false;
    if(flutter){
     const crop=Math.floor(s.img.naturalWidth*.75),main=crop/env.hdScale,dy=Math.sin(t*Math.PI/2)*.7;
     c.drawImage(s.img,0,0,crop,s.img.naturalHeight,left,top,main,h);
     c.drawImage(s.img,crop,0,s.img.naturalWidth-crop,s.img.naturalHeight,left+main,top+dy,w-main,h);
    }else c.drawImage(s.img,left,top,w,h);
    c.restore();
   }};
}

// Use legal original dry tiles only. The farm has no existing irrigation
// ditch here; the narrow damp earth along the crop borders is paint only,
// never a fabricated channel or a third crossroad.
function farmMudMarks():readonly (readonly [number,number,'edge'|'damp'])[]{
 return [[218,149,'damp'],[224,149,'damp'],[218,156,'damp'],[224,156,'damp'],
 [219,148,'edge'],[223,148,'edge'],[218,164,'damp'],[224,164,'damp'],
 [218,172,'damp'],[224,172,'damp'],[219,174,'edge'],[223,174,'edge'],
 [219,189,'edge'],[223,189,'edge']];
}
export function farmMudCells(input:GroundQuery){
 return farmMudMarks().flatMap(([x,z,mark])=>{
  const tile=input.getG(x,z);
  if((tile!==T.DIRT&&tile!==T.DIRT_DARK)||input.query.circleBlocked(tileToWorld(x),tileToWorld(z),6))return [];
  return [{x,z,tile,mark}];
 });
}
export function createFarmMudPainter(input:GroundQuery&{env?:EnvAssets|null}){
 const paintCrops=createFarmVegetablePainter(input,input.env??null),paintWheat=createFarmWheatPainter(input,input.env??null);
 const plan=new Map(farmMudCells(input).map(c=>[c.z*NS+c.x,c]));
 return(c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
  paintCrops(c,x,z,tile);paintWheat(c,x,z,tile);
  if(x<218||x>224||z<148||z>189)return;
  const cell=plan.get(z*NS+x);if(!cell||cell.tile!==tile)return;
  const u=x*16,v=z*16,fromLeft=x===218||x===219,edge=fromLeft?11:1;
  c.fillStyle=cell.mark==='damp'?'rgba(96,66,41,.26)':'rgba(116,75,39,.2)';
  for(let i=0;i<4;i++)c.fillRect(u+edge+(fromLeft?-1:1)*Math.floor(hash2(x*17+i,z*19)*3),v+2+i*4,2,2);
  c.fillStyle='rgba(217,158,84,.15)';c.fillRect(u+edge,v+8,2,4);
 };
}

const dryRoad=(t:number)=>t===T.DIRT||t===T.DIRT_DARK||t===T.RUIN_FLOOR||t===T.STONE||t===T.COBBLE||t===T.COBBLE_DARK||t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FLOWERS;
/** Ground detail at the existing north fork, apron and two actual lamps.
 * No new marker, lamp, stele or route. */
export function northRoadLifeJobs(env:EnvAssets|null,input:GroundQuery,lamps:readonly Lamp[]){
 const jobs:NonNullable<ReturnType<typeof farmRoadGroundJob>>[]=[];
 const place=(id:string,x:number,y:number,alpha:number)=>{
  const tx=Math.floor(x/TILE),tz=Math.floor(y/TILE);
  if(!dryRoad(input.getG(tx,tz))||input.query.circleBlocked(x,y,6))return;
  const j=farmRoadGroundJob(env,id,x,y,alpha);if(j)jobs.push(j);
 };
 place('road-pebbles',tileToWorld(163.5),tileToWorld(124),.57);
 place('road-pebbles',tileToWorld(160.4),tileToWorld(115),.51);
 const stele=POIS.find(p=>p.id==='stele_north'&&p.tx===166&&p.tz===122);
 if(stele)place('stele-contact-stones',tileToWorld(stele.tx),tileToWorld(stele.tz)+3,.61);
 for(const [tx,tz] of [[168.5,121],[163,114]]){
  const lamp=lamps.find(l=>l.kind==='lamp'&&l.x===tileToWorld(tx)&&l.y===tileToWorld(tz)-6);
  if(lamp)place('lamp-foot-stones',lamp.x,lamp.y+8,.52);
 }
 return jobs;
}
