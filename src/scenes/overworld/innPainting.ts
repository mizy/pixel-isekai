import { drawActor } from '../../animation';
import { residentCell } from '../../assets';
import { INTERIOR_ART_LAYOUTS, interiorTargetAt, interiorFocusBounds, interiorPlayerHead, interiorLabelPoint, paintInteriorArt, type InteriorArtActor } from '../../world';
import type { InteriorId } from '../../data';
import { drawText } from '../../ui';
import { WORLD_ACTOR_SCALE } from './scene';
import type { Presentation } from './presentation';

export function paintInn(ctx:CanvasRenderingContext2D,s:Pick<Presentation,
  'assets'|'viewW'|'viewH'|'player'|'drawHeroSprite'|'npcs'|'time'|'mode'|'lowDetail'>,camX:number,camY:number,id:InteriorId){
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
  paintInteriorArt(ctx,art,room,actors,{time:s.time,receptionNear:focus==='mira',focus,player:s.player,animate:!s.lowDetail},s.assets.guild);
  const visible={x:camX,y:camY,w:s.viewW,h:s.viewH};
  const avoid=[interiorPlayerHead(s.player),...interiorFocusBounds(room,focus)];
  const label=(text:string,x:number,y:number)=>{
    const width=text.length*9+4,point=interiorLabelPoint({x,y},width,12,avoid,visible);
    if(!point)return;
    drawText(ctx,text,point.x,point.y,9,'#ffedbf','center',700);
    avoid.push({x:point.x-width/2,y:point.y,w:width,h:12});
  };
  if(room.id==='moon-deer-tavern'){const [rx,ry]=room.actors.rosa;label('罗莎 · 热汤',rx,ry-42);}
  else if(room.id==='morningstar-guild'){const [mx,my]=room.actors.mira;label('米拉 · 接待',mx,my-42);}
  else if(room.id==='morningstar-smithy'){const [gx,gy]=room.actors.geln;label('格伦 · 铁匠',gx,gy-42);}
  else {const [lx,ly]=room.actors.luna;label('露娜 · 魔法教学',lx,ly-42);}
  label('▼ 回镇',room.door.at[0],room.door.at[1]+7);
  ctx.restore();
}
