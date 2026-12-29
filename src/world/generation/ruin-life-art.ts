import type { EnvAssets } from '../../assets';
import type { Building } from '../../data';
import { TILE } from '../../data';
import { T,tileToWorld } from './tiles';
import { ruinsGroundCells } from './ruins-ground-art';
import { dungeonForecourtCells } from './dungeon-forecourt-ground';
type GroundQuery={getG(x:number,z:number):number;query:{circleBlocked(x:number,y:number,r:number):boolean}};
const dry=(t:number)=>t===T.GRASS||t===T.GRASS_TUFT||t===T.GRASS_FLOWER||t===T.FOREST||t===T.DIRT||t===T.DIRT_DARK||t===T.RUIN_FLOOR;
export function ruinLifeGroundJob(env:EnvAssets|null,id:string,x:number,y:number,opacity=1){
 const s=env?.props['ruin-life-'+id]?.[0];if(!env||!s)return null;
 const w=s.img.naturalWidth/env.hdScale,h=s.img.naturalHeight/env.hdScale;if(!w||!h)return null;
 const left=x+s.ox,top=y+s.oy;
 return {x0:left,x1:left+w,y0:top,y1:top+h,y,radius:0,ground:true as const,
  draw(c:CanvasRenderingContext2D){c.save();c.globalAlpha=opacity;c.imageSmoothingEnabled=false;c.drawImage(s.img,left,top,w,h);c.restore();}};
}

/** Flat new authored details on exact existing ruins and forecourt marks:
 * sparse near the guardian ring, no circles, new rifts or raised geometry. */
export function ruinLifeDetails(env:EnvAssets|null,input:GroundQuery){
 const jobs:NonNullable<ReturnType<typeof ruinLifeGroundJob>>[]=[];
 const ruins=new Set(ruinsGroundCells(input).map(m=>m.x+':'+m.z)),forecourt=new Set(dungeonForecourtCells(input).map(m=>m.x+':'+m.z));
 const place=(id:string,tx:number,tz:number,alpha:number,scope:'ruins'|'forecourt'|'edge')=>{
  const x=tileToWorld(tx),y=tileToWorld(tz),key=tx+':'+tz;
  if(scope==='ruins'&&!ruins.has(key)||scope==='forecourt'&&!forecourt.has(key))return;
  if(!dry(input.getG(tx,tz))||input.query.circleBlocked(x,y,6))return;
  const j=ruinLifeGroundJob(env,id,x,y,alpha);if(j)jobs.push(j);
 };
 place('broken-step',89,70,.63,'ruins');
 place('broken-step',86,71,.5,'ruins');
 place('fractured-mosaic',81,67,.61,'ruins');
 place('fractured-mosaic',82,73,.48,'ruins');
 place('inscription-shard',66,67,.58,'ruins');
 place('inscription-shard',67,69,.54,'ruins');
 // Leave the guardian's actual center and the close safe-hole floor clear.
 place('slate-chips',66,63,.31,'ruins');
 place('stone-moss',68,65,.38,'edge');
 place('paving-transition',316,159,.57,'forecourt');
 place('paving-transition',320,159,.55,'forecourt');
 place('arch-foot-shadow',316,157,.46,'forecourt');
 place('arch-foot-shadow',320,157,.46,'forecourt');
 place('short-curb',321,158,.46,'forecourt');
 place('short-curb',322,159,.33,'edge');
 place('stone-moss',323,160,.29,'edge');
 return jobs;
}

/** Low two torch foot shoes on the existing authored 336×324 arch image,
 * below torch flames and rune. No new source of light; original image and
 * procedural fallback remain untouched. */
export function paintDungeonFootTrim(ctx:CanvasRenderingContext2D,b:Readonly<Building>,env:EnvAssets|null){
 if(b.kind!=='dungeon'||b.tx!==315||b.tz!==151||b.tw!==7||b.th!==6||!env||env.hdScale!==3)return;
 const arch=env.buildings.dungeon;
 if(!arch||arch.img.naturalWidth!==336||arch.img.naturalHeight!==324)return;
 const s=env.props['ruin-life-torch-foot']?.[0];if(!s||!s.img.naturalWidth)return;
 const x=b.tx*TILE+arch.ox,y=b.tz*TILE+arch.oy,w=s.img.naturalWidth/3,h=s.img.naturalHeight/3;
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalAlpha=.76;
 for(const px of [110/3,226/3])ctx.drawImage(s.img,x+px+s.ox,y+266/3+s.oy,w,h);
 ctx.restore();
}
