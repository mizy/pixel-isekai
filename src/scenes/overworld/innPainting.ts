import { drawActor } from '../../animation';
import { residentCell } from '../../assets';
import { INTERIOR_ART_LAYOUTS, interiorTargetAt, paintInteriorArt, type InteriorArtActor } from '../../world';
import type { InteriorId } from '../../data';
import { drawText } from '../../ui';
import { WORLD_ACTOR_SCALE } from './scene';
import type { Presentation } from './presentation';

export function paintInn(ctx:CanvasRenderingContext2D,s:Pick<Presentation,
  'assets'|'viewW'|'viewH'|'player'|'drawHeroSprite'|'npcs'|'time'|'mode'>,camX:number,camY:number,id:InteriorId){
  const art=s.assets.roomArt?.[id]??(id==='moon-deer-tavern'?s.assets.innArt:undefined);
  const room=INTERIOR_ART_LAYOUTS[id];
  if(!art)return;
  const focus=s.mode==='play'?interiorTargetAt(id,s.player):null;
  ctx.save();
  ctx.fillStyle='#100e18';
  ctx.fillRect(0,0,s.viewW,s.viewH);
  ctx.translate(-camX,-camY);
  const actors:InteriorArtActor[]=[{x:s.player.x,y:s.player.y,paint:c=>s.drawHeroSprite(c,0,0)}];
  for(const [actorId,[x,y]] of Object.entries(room.actors)){
    const npc=s.npcs.find(n=>n.id===actorId);
    if(!npc)continue;
    actors.push({x,y,paint:c=>{
      // Pip and the smith's conversation target are real people rather than
      // useable furniture. A narrow silhouette follows their original sprite.
      const outline=focus===actorId&&(actorId==='pip'||actorId==='geln');
      if(outline){c.save();c.shadowColor='#fce1a0';c.shadowBlur=1.4;c.shadowOffsetX=0;c.shadowOffsetY=0;}
      drawActor(c,residentCell(s.assets.actors,npc),x,y,{
        sheets:s.assets.actors,dir:actorId==='pip'?'left':'down',time:s.time,phase:npc.phase,stride:0,moving:false,
      },WORLD_ACTOR_SCALE);
      if(outline)c.restore();
    }});
  }
  // Exactly the same pure foot query used by the actual interact action.
  // Only visual state is derived; there is no persistent selected-room state.
  paintInteriorArt(ctx,art,room,actors,{time:s.time,receptionNear:focus==='mira',forgeNear:focus==='anvil',focus},s.assets.guild);
  if(room.id==='moon-deer-tavern'){const [rx,ry]=room.actors.rosa;drawText(ctx,'罗莎 · 热汤',rx,ry-42,9,'#ffedbf','center',700);}
  else if(room.id==='morningstar-guild'){const [mx,my]=room.actors.mira;drawText(ctx,'米拉 · 接待',mx,my-42,9,'#ffedbf','center',700);}
  else if(room.id==='morningstar-smithy'){const [gx,gy]=room.actors.geln;drawText(ctx,'格伦 · 铁匠',gx,gy-42,9,'#ffedbf','center',700);}
  else {const [lx,ly]=room.actors.luna;drawText(ctx,'露娜 · 魔法教学',lx,ly-42,9,'#ffedbf','center',700);}
  drawText(ctx,'▼ 回镇',room.door.at[0],room.door.at[1]+7,9,'#ffedbf','center',700);
  ctx.restore();
}
