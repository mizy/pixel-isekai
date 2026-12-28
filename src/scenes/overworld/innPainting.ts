import { drawActor } from '../../animation';
import { residentCell } from '../../assets';
import { MOON_DEER_ART_LAYOUT as room, paintMoonDeerInnArt, type InteriorArtActor } from '../../world';
import { drawText } from '../../ui';
import { WORLD_ACTOR_SCALE } from './scene';
import type { Presentation } from './presentation';

export function paintInn(ctx:CanvasRenderingContext2D,s:Pick<Presentation,
  'assets'|'viewW'|'viewH'|'player'|'drawHeroSprite'|'npcs'|'time'>,camX:number,camY:number){
  const art=s.assets.innArt;
  if(!art)return;
  ctx.save();
  ctx.fillStyle='#100e18';
  ctx.fillRect(0,0,s.viewW,s.viewH);
  ctx.translate(-camX,-camY);
  const actors:InteriorArtActor[]=[{x:s.player.x,y:s.player.y,paint:c=>s.drawHeroSprite(c,0,0)}];
  for(const id of ['rosa','pip'] as const){
    const npc=s.npcs.find(n=>n.id===id);
    if(!npc)continue;
    const [x,y]=room.actors[id];
    actors.push({x,y,paint:c=>drawActor(c,residentCell(s.assets.actors,npc),x,y,{
      sheets:s.assets.actors,dir:id==='rosa'?'down':'left',time:s.time,phase:npc.phase,stride:0,moving:false,
    },WORLD_ACTOR_SCALE)});
  }
  paintMoonDeerInnArt(ctx,art,actors);
  const [rx,ry]=room.actors.rosa;
  drawText(ctx,'罗莎 · 热汤',rx,ry-42,9,'#ffedbf','center',700);
  drawText(ctx,'▼ 回镇',room.door.at[0],room.door.at[1]+7,9,'#ffedbf','center',700);
  ctx.restore();
}
