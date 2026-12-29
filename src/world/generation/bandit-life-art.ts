import type { EnvAssets } from '../../assets';
import { T,tileToWorld } from './tiles';
import { banditCampCells } from './bandit-camp-ground';
type GroundQuery={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
const dry=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FOREST||t===T.DIRT||t===T.DIRT_DARK;

export function banditLifeGroundJob(env:EnvAssets|null,id:string,x:number,y:number,opacity=1){
 const s=env?.props['bandit-life-'+id]?.[0];if(!env||!s)return null;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;if(!w||!h)return null;
 const left=x+s.ox,top=y+s.oy;
 return {x0:left,x1:left+w,y0:top,y1:top+h,y,radius:0,ground:true as const,
  draw(c:CanvasRenderingContext2D){c.save();c.globalAlpha=opacity;c.imageSmoothingEnabled=false;c.drawImage(s.img,left,top,w,h);c.restore();}};
}

/** Only replace the existing continuous two-tile fallen tent when both cells
 * and the authored asset really exist; otherwise retain the old painter. */
export function banditCollapsedArt(env:EnvAssets|null,input:GroundQuery){
 const cells=banditCampCells(input);
 if(!cells.some(x=>x.mark==='cloth-left')||!cells.some(x=>x.mark==='cloth-right'))return null;
 return banditLifeGroundJob(env,'collapsed-tent',tileToWorld(302.5),tileToWorld(174),.85);
}

function isWolfReviewCell(tx:number,tz:number){
 return tx>=289&&tx<=296&&tz>=160&&tz<=167;
}
/** Reduce tiny flower/leaf noise in the original king's clearing, not the
 * terrain/collision, monster position, telegraph or an invented road. */
export function wolfKingGroundQuiet(tx:number,tz:number){return isWolfReviewCell(tx,tz);}

export function banditLifeDetails(env:EnvAssets|null,input:GroundQuery){
 const jobs:NonNullable<ReturnType<typeof banditLifeGroundJob>>[]=[];
 const collapsed=banditCollapsedArt(env,input);if(collapsed)jobs.push(collapsed);
 const place=(id:string,tx:number,tz:number,opacity:number)=>{
  const x=tileToWorld(tx),y=tileToWorld(tz);
  if(!dry(input.getG(Math.floor(tx),Math.floor(tz)))||input.query.circleBlocked(x,y,6))return;
  // Don't paint over original POI, bandit head or thorn-vine combat anchors.
  if([[300,176],[300,180],[306,178]].some(([a,b])=>Math.hypot(x-tileToWorld(a),y-tileToWorld(b))<15))return;
  const j=banditLifeGroundJob(env,id,x,y,opacity);if(j)jobs.push(j);
 };
 // Ground traces on existing west approach/planned dry bandit corridor.
 place('broken-twigs',297,174,.5);place('broken-twigs',303,177,.45);
 place('wagon-ruts',300,170,.39);place('wagon-ruts',301,172,.4);
 // Wolf land: restrained locations around the existing clearing, no bright
 // red/orange, circles, energy-looking marks, barriers or new foliage.
 place('sparse-leaves',289,163,.28);
 if(input.query.circleBlocked(tileToWorld(293),tileToWorld(168),6))place('root-shadows',292,168,.35);
 place('wagon-ruts',296,161,.22);
 return jobs;
}
