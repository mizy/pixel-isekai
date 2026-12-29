import { drawActor } from '../../animation';
import { residentCell } from '../../assets';
import { INTERIOR_ART_LAYOUTS, paintInteriorArt, type InteriorArtActor } from '../../world';
import type { InteriorId } from '../../data';
import { drawText } from '../../ui';
import { WORLD_ACTOR_SCALE } from './scene';
import type { Presentation } from './presentation';

export function paintInn(ctx:CanvasRenderingContext2D,s:Pick<Presentation,
  'assets'|'viewW'|'viewH'|'player'|'drawHeroSprite'|'npcs'|'time'>,camX:number,camY:number,id:InteriorId){
  const art=s.assets.roomArt?.[id]??(id==='moon-deer-tavern'?s.assets.innArt:undefined);
  const room=INTERIOR_ART_LAYOUTS[id];
  if(!art)return;
  ctx.save();
  ctx.fillStyle='#100e18';
  ctx.fillRect(0,0,s.viewW,s.viewH);
  ctx.translate(-camX,-camY);
  const actors:InteriorArtActor[]=[{x:s.player.x,y:s.player.y,paint:c=>s.drawHeroSprite(c,0,0)}];
  for(const [actorId,[x,y]] of Object.entries(room.actors)){
    const npc=s.npcs.find(n=>n.id===actorId);
    if(!npc)continue;
    actors.push({x,y,paint:c=>drawActor(c,residentCell(s.assets.actors,npc),x,y,{
      sheets:s.assets.actors,dir:actorId==='pip'?'left':'down',time:s.time,phase:npc.phase,stride:0,moving:false,
    },WORLD_ACTOR_SCALE)});
  }
  const [sx,sy]=room.service;
  // Mirrors the real reception approach; a cosmetic bell reacts to nearby
  // player feet without introducing a second service or gameplay state.
  const receptionNear=room.id==='morningstar-guild'&&s.player.y>=sy-13&&Math.hypot(s.player.x-sx,s.player.y-sy)<=27;
  const forgeNear=room.id==='morningstar-smithy'&&Math.hypot(s.player.x-room.forge[0],s.player.y-room.forge[1])<=23;
  paintInteriorArt(ctx,art,room,actors,{time:s.time,receptionNear,forgeNear},s.assets.guild);
  if(room.id==='moon-deer-tavern'){const [rx,ry]=room.actors.rosa;drawText(ctx,'罗莎 · 热汤',rx,ry-42,9,'#ffedbf','center',700);}
  else if(room.id==='morningstar-guild'){const [mx,my]=room.actors.mira;drawText(ctx,'米拉 · 接待',mx,my-42,9,'#ffedbf','center',700);}
  else if(room.id==='morningstar-smithy'){const [gx,gy]=room.actors.geln;drawText(ctx,'格伦 · 铁匠',gx,gy-42,9,'#ffedbf','center',700);}
  else {const [lx,ly]=room.actors.luna;drawText(ctx,'露娜 · 魔法教学',lx,ly-42,9,'#ffedbf','center',700);}
  drawText(ctx,'▼ 回镇',room.door.at[0],room.door.at[1]+7,9,'#ffedbf','center',700);
  ctx.restore();
}
