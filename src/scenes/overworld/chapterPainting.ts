import {paintChapter} from '../../animation';
import {PLACES,POIS,TILE} from '../../data';
import type {Presentation} from './presentation';
import sites from './chapter-sites.json';

type View=Pick<Presentation,'assets'|'time'|'viewW'|'viewH'>;
export function chapterScenery(ctx:CanvasRenderingContext2D,s:View,left:number,top:number){
  const sheets=s.assets.actors;
  if(!sheets?.chapter)return;
  function draw(id:string,action:string,x:number,y:number,scale:number,r=90){
    const u=x-left,v=y-top;
    if(u < -r||v < -r||u>s.viewW+r||v>s.viewH+r)return;
    paintChapter(ctx,sheets,id,'down',action,s.time,u,v,scale);
  }
  const {fountain,guild}=PLACES;
  draw('town_fountain_water','water_flow',(fountain.tx+.5)*TILE,(fountain.tz+.5)*TILE+13,43/160);
  draw('town_banner','wind_breeze',(guild.tx+guild.tw/2)*TILE,(guild.tz+guild.th)*TILE,1/3,150);
  draw('town_floral_petals','market_day_petals',157*TILE,179.4*TILE+50,1/3);
  for(const [x,z,width,variant] of sites.wheat){
    const u=x*TILE-left,v=z*TILE-top;
    if(u< -width*TILE||u>s.viewW||v< -TILE||v>s.viewH)continue;
    ctx.save();
    ctx.translate(u,v);ctx.scale(width*TILE/576,TILE/48);
    paintChapter(ctx,sheets,'farm_wheat_wind','down','wheat_breeze'+variant,s.time,0,0);
    ctx.restore();
  }
  for(const [x,z] of sites.grass)draw('farm_grass_wind','grass_breeze',(x+.5)*TILE,(z+1)*TILE,.18);
  for(const [x,y] of sites.trees)draw('forest_canopy_leaves','forest_leaf_drift',x,y,1/3);
  draw('lake_river_surface','water_hush_lake',202.5*TILE,66.5*TILE,1/3);
  draw('lake_river_surface','water_hush_river',146.5*TILE,312.5*TILE,1/3);
  for(const p of POIS)if(p.kind==='camp')
    draw('wilderness_camp_material','camp_warm_'+p.id,(p.tx+.5)*TILE,(p.tz+.5)*TILE+8,1/3);
  draw('northwest_ruins','ruin_idle',1280,1248,.5,360);
  draw('dungeon_gate','gate_refined',5104,2608,.5,240);
}

// Only the active cast drives these layers. Projectiles and hit effects remain owned by combat.
type CastView=Pick<Presentation,'assets'|'player'|'defense'|'jump'|'pendingSkill'|'dash'|'suppressImpacts'>;
export function chapterCast(ctx:CanvasRenderingContext2D,s:CastView,left:number,top:number){
  const {player:p,defense,jump,pendingSkill:cast}=s;
  if(s.suppressImpacts||!s.assets.actors?.chapter||p.hp<=0)return;
  const id=defense?(defense.kind==='guard'?'parry':'dodge'):jump?.attack?'jump_slash':cast?.id;
  if(!id)return;
  const target=cast?.target;
  const dx=s.dash?.vx??(target?target.x-p.x:0),dy=s.dash?.vy??(target?target.y-p.y:0);
  const view=dx||dy?['right','se','down','sw','left','nw','up','ne'][(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8]:p.dir;
  const progress=defense?.progress??(jump?1-jump.t/jump.total:cast?1-cast.t/Math.max(.001,cast.windup):0);
  const action=id==='rewrite'?'rewrite_ready':id==='dodge'?'dodge_clear':id+'_hit';
  const phase=id==='fire'?progress*.07:id==='stone'?progress*.2:progress;
  paintChapter(ctx,s.assets.actors,id,view,action,0,p.x-left,p.y-top,.34,phase);
}
