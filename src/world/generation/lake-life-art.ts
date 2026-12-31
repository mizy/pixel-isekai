import type { EnvAssets } from '../../assets';
import type { Building } from '../../data';
import { POIS,TILE } from '../../data';
import { NS,T,hash2,tileToWorld } from './tiles';

type GroundQuery={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
/** The existing three shore dwellings only; their closed doors, physical
 * footprints and original external lights stay exactly where they were. */
export function lakeResidenceSpec(b:Readonly<Building>){
 if(b.kind!=='house')return null;
 if(b.tx===208&&b.tz===70&&b.tw===7&&b.th===6)return {id:'patched-fisher-cottage',door:2};
 if(b.tx===219&&b.tz===70&&b.tw===6&&b.th===5)return {id:'cedar-fisher-cottage',door:-1};
 if(b.tx===229&&b.tz===71&&b.tw===6&&b.th===5)return {id:'teal-fisher-cottage',door:-2};
 return null;
}
export function lakeResidenceArt(b:Readonly<Building>,env:EnvAssets|null){
 const spec=lakeResidenceSpec(b);if(!spec||!env)return null;
 const s=env.buildings['lake-life-'+spec.id];if(!s)return null;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;
 if(!w||!h)return null;
 const center=(b.tx+b.tw/2)*TILE,base=(b.tz+b.th)*TILE,x=center+s.ox,y=base+s.oy;
 return {door:center+spec.door,smoke:null,body:{x0:x,x1:x+w,y0:y,y1:y+h,y:base,radius:b.tw*TILE/2,
  draw(c:CanvasRenderingContext2D){c.imageSmoothingEnabled=true;c.drawImage(s.img,x,y,w,h);}}};
}
/** Original low workyard anchors, dry plank detail and water-only foam.
 * The fabric's free corner drifts locally, and foam stays behind the true
 * fishing float. No pickups, extra docks, poles or interactables. */
export function lakeLifeGroundJob(env:EnvAssets|null,id:string,x:number,y:number,alpha=1){
 const s=env?.props['lake-life-'+id]?.[0];if(!env||!s)return null;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;
 if(!w||!h)return null;
 const left=x+s.ox,top=y+s.oy,net=id==='flat-fishing-net',foam=id==='water-foam';
 return {x0:left-(foam?2:0),x1:left+w+(foam?2:0),y0:top-1,y1:top+h+1,y,radius:0,ground:true as const,
   ...(net||foam?{motion:'town' as const}:{}),
   draw(c:CanvasRenderingContext2D,t:number){
    c.save();c.imageSmoothingEnabled=false;c.globalAlpha=alpha;
    if(net){
     const crop=Math.floor(s.img.naturalWidth*.8),main=crop/env.hdScale,dy=Math.sin(t*Math.PI/2)*.65;
     c.drawImage(s.img,0,0,crop,s.img.naturalHeight,left,top,main,h);
     c.drawImage(s.img,crop,0,s.img.naturalWidth-crop,s.img.naturalHeight,left+main,top+dy,w-main,h);
    }else if(foam){
     c.globalAlpha=alpha*(.78+.22*Math.sin(t*Math.PI/2));
     c.drawImage(s.img,left+Math.sin(t*Math.PI/2)*1.4,top,w,h);
    }else c.drawImage(s.img,left,top,w,h);
    c.restore();
   }};
}
// Only existing dry village lanes; short damp foot marks never extend the
// water edge or visually suggest a new crossing.
function laneMarks():readonly (readonly [number,number])[]{return [[225,70],[226,70],[227,71],[226,72],[228,74],[225,74],[226,76],[227,77],[218,68],[235,69]];}
export function lakeLaneCells(input:GroundQuery){
 return laneMarks().flatMap(([x,z])=>{
  const tile=input.getG(x,z);return (tile===T.DIRT_DARK||tile===T.DIRT)&&!input.query.circleBlocked(tileToWorld(x),tileToWorld(z),6)?[{x,z,tile}]:[];
 });
}
/** Only the old 3×2 + 5×3 dry fishing landing, never a new water crossing.
 * The continuous wood source is clipped by the original legal T.WOOD cells. */
export function lakeLandingCells(input:GroundQuery){
 const cells:{x:number;z:number}[]=[];
 for(let z=66;z<=70;z++)for(let x=200;x<=204;x++){
  if(z<68&&(x<201||x>203))continue;
  if(input.getG(x,z)===T.WOOD&&!input.query.circleBlocked(tileToWorld(x),tileToWorld(z),6))cells.push({x,z});
 }
 return cells;
}
export function createLakeLifePainter(input:GroundQuery&{env?:EnvAssets|null}){
 const landing=new Set(lakeLandingCells(input).map(c=>c.z*NS+c.x));
 const plan=new Map(lakeLaneCells(input).map(c=>[c.z*NS+c.x,c]));
 return(c:CanvasRenderingContext2D,x:number,z:number,tile:number)=>{
  if(tile===T.WOOD&&x>=200&&x<=204&&z>=66&&z<=70&&landing.has(z*NS+x)){
   const env=input.env,art=env?.props['lake-landing-material-v1']?.[0]?.img;
   if(env?.hdScale===3&&art?.naturalWidth===240&&art.naturalHeight===240){
    c.save();c.imageSmoothingEnabled=false;
    c.drawImage(art,(x-200)*48,(z-66)*48,48,48,x*TILE,z*TILE,TILE,TILE);
    c.restore();
   }
   return; // original tile remains the exact missing or wrong-size fallback
  }
  if(x<218||x>235||z<68||z>77)return;
  const cell=plan.get(z*NS+x);if(!cell||cell.tile!==tile)return;
  const u=x*TILE,v=z*TILE;
  for(let i=0;i<3;i++){
   const dx=3+Math.floor(hash2(x*7+i,z*13)*9),dy=2+i*5;
   c.fillStyle='rgba(66,63,54,.19)';c.fillRect(u+dx,v+dy,2,3);
   c.fillStyle='rgba(161,141,103,.12)';c.fillRect(u+dx,v+dy+2,2,1);
  }
 };
}
/** The old landing's dry plank and the original boatless lake edge.
 * The foam only paints an already wet tile one row north of actual POI. */
export function lakeLandingDetails(env:EnvAssets|null,input:GroundQuery){
 const jobs:NonNullable<ReturnType<typeof lakeLifeGroundJob>>[]=[];
 if(input.getG(204,70)===T.WOOD&&!input.query.circleBlocked(tileToWorld(204),tileToWorld(70),6)){
  const repair=lakeLifeGroundJob(env,'plank-repair',tileToWorld(204),tileToWorld(70),.75);if(repair)jobs.push(repair);
 }
 const poi=POIS.find(p=>p.id==='fishing_lake'&&p.tx===202&&p.tz===66);
 if(poi){
  const t=input.getG(poi.tx,poi.tz-1);
  if(t===T.WATER||t===T.WATER_DEEP){
   const foam=lakeLifeGroundJob(env,'water-foam',tileToWorld(poi.tx),tileToWorld(poi.tz-1),.24);if(foam)jobs.push(foam);
  }
 }
 return jobs;
}
