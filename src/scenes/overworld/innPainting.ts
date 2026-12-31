import { drawActor } from '../../animation';
import { drawSpriteFrame, residentCell } from '../../assets';
import { INTERIOR_ART_LAYOUTS, interiorTargetAt, interiorFocusBounds, interiorPlayerHead, interiorLabelPoint, paintInteriorArt, type InteriorArtActor } from '../../world';
import type { InteriorId } from '../../data';
import { drawText } from '../../ui';
import { WORLD_ACTOR_SCALE } from './scene';
import type { Presentation } from './presentation';

export function paintInn(ctx:CanvasRenderingContext2D,s:Pick<Presentation,
  'district'|'assets'|'viewW'|'viewH'|'player'|'drawHeroSprite'|'npcs'|'time'|'mode'|'lowDetail'>,camX:number,camY:number,id:InteriorId){
  const district=s.district;
  if(district){
    const img=s.assets.districtArt?.[district.id];
    if(!img)return;
    const width=camX*2+s.viewW,height=camY*2+s.viewH;
    const camera=(size:number,span:number,p:number)=>size<span?(size-span)/2:Math.round(Math.max(0,Math.min(size-span,p-span/2)));
    ctx.save();
    ctx.fillStyle='#100e18';
    ctx.fillRect(0,0,s.viewW,s.viewH);
    ctx.translate(-camera(width,s.viewW,s.player.x),-camera(height,s.viewH,s.player.y));
    ctx.drawImage(img,0,0,width,height);
    const label=(name:string,x:number,y:number)=>drawText(ctx,name,x,y,8,'#ffedbf','center',700);
    for(const d of district.doors)label(d.name+' ▼',d.x,d.y-23);
    if(district.id==='street')label('◀ 公会',25,438);
    else label('▼ 回街',width/2,height-8);
    const enemy=district.enemy;
    if(enemy){
      drawSpriteFrame(ctx,s.assets.sprites.slime,Math.floor(s.time*6)%6,0,enemy.x-11,enemy.y-28,22,32);
      ctx.fillStyle='#ff6961';ctx.fillRect(enemy.x-10,enemy.y-24,Number(enemy.traits.hp)*2/3,2);
    }
    for(const n of district.people){
      const guard=n.id==='watch',vendor=n.traits.identity==='vendor';
      const dx=Number(n.traits.faceX),dy=Number(n.traits.faceY);
      const moving=['evade','cover','commute','return'].includes(String(n.traits.activity));
      drawActor(ctx,guard?15:vendor?5:10,n.x,n.y,{sheets:s.assets.actors,
        dir:Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy<0?'up':'down',time:s.time,phase:0,
        stride:s.time*8,moving},WORLD_ACTOR_SCALE);
      if(guard&&enemy){
        ctx.save();ctx.translate(n.x,n.y-9);ctx.rotate(Math.atan2(enemy.y-n.y,enemy.x-n.x));
        const length=district.attack?Math.hypot(enemy.x-n.x,enemy.y-n.y):22;
        ctx.fillStyle='#a97642';ctx.fillRect(-8,-1,length+8,2);
        ctx.fillStyle='#e4ebff';ctx.fillRect(length-3,-2,6,4);ctx.restore();
      }
      label(guard?'巡卫':vendor?'商贩':'书记员',n.x,n.y-35);
    }
    s.drawHeroSprite(ctx,0,0);
    ctx.restore();
    return;
  }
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
  else if(room.id==='morningstar-guild'){const [mx,my]=room.actors.mira;label('米拉 · 接待',mx,my-42);if(s.assets.districtArt?.street)label('山麓街 ▶',238,204);}
  else if(room.id==='morningstar-smithy'){const [gx,gy]=room.actors.geln;label('格伦 · 铁匠',gx,gy-42);}
  else {const [lx,ly]=room.actors.luna;label('露娜 · 魔法教学',lx,ly-42);}
  label('▼ 回镇',room.door.at[0],room.door.at[1]+7);
  ctx.restore();
}
