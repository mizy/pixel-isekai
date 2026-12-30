import { creatureSkin, drawEntitySprite } from '../../assets';
import { paintCreature, paintMonsterAction } from '../../animation';
import { STUDIO, ENDINGS, studioChallenge } from '../../data';
import { drawText } from '../../ui';
import { paintAtelierRoom } from '../../world';
import { fieldWarning } from './fieldWarning';
import type { Presentation } from './presentation';

type View=Pick<Presentation,'studio'|'monsters'|'player'|'renderSlash'|'renderProjectiles'|'renderParticles'|'renderFloaters'|'drawHeroSprite'|'time'|'assets'>;
export function paintStudio(ctx:CanvasRenderingContext2D,s:View){
  const studio=s.studio;
  if(!studio)return;
  const {room,art,progress,paperExit}=studio;
  const key=room.key,p=s.player;
  const live=s.monsters.filter(m=>!m.dead);
  const boss=live.find(m=>m.fieldBoss);
  const actors=[{x:p.x,y:p.y,paint:(c:CanvasRenderingContext2D)=>s.drawHeroSprite(c,0,0)},
    ...live.map(m=>({x:m.x,y:m.y,paint:(c:CanvasRenderingContext2D)=>{
      paintMonsterAction(c,s.assets.sprites,m,{width:room.width,height:room.height,time:s.time,camX:0,camY:0,night:0});
    }}))];
  if (paperExit) {
    const {x,y,dir,clip,frame,alpha}=paperExit;
    actors.push({x,y,paint(c){
      const sprites=s.assets.sprites;
      const skin=creatureSkin(sprites,'faceless_puppet');
      c.save();
      c.globalAlpha *= alpha;
      if (skin?.rig.clips.some(a=>a.id===clip && !a.loop)) paintCreature(c,skin,{clip,frame,dir},x,y);
      else drawEntitySprite(c,sprites.faceless_puppet ?? sprites.goblin,
        {x,y,dir,moving:false,animT:0,attackT:0,castT:0,hurtT:0,flashT:0,phase:0},
        {time:s.time,camX:0,camY:0,shadow:false});
      c.restore();
    }});
  }
  paintAtelierRoom(ctx,room,art,actors,{time:s.time,restored:boss?!!boss.stunT:progress.color});
  const label=(text:string,x:number,y:number,color='#ffe3ae')=>drawText(ctx,text,x,y,9,color,'center',700);
  for(const d of room.layout.doors){
    if(d.to==='deep'&&!progress.puppet||d.to==='finale'&&!progress.color)continue;
    const title=d.to==='valley'?'河谷':STUDIO[d.to].title;
    label((d.side==='east'?'▶ ':d.side==='north'?'▲ ':'▼ ')+title,d.at[0]-(d.side==='east'?15:0),d.at[1]+(d.side==='north'?-18:2));
  }
  if(boss){
    fieldWarning(ctx,boss,0,0);
    label(boss.name+' '+boss.hp,boss.x,boss.y-49);
    if(boss.fieldBoss==='faceless_puppet')label('◆',boss.x,boss.y-39);
    if(boss.fieldBoss==='chroma_devourer'&&boss.stunT)label('补绘 · 反击',boss.x,boss.y-62,'#a4ffd6');
  }else if(key!=='foyer'){
    const cleared=key==='gallery'?progress.puppet:key==='deep'?progress.color:progress.cleared;
    // Only the first challenge needs a signpost. Cleared visits can reload without the defeated boss.
    if(!cleared&&!s.monsters.length){
      const {x,y,radius}=studioChallenge(key);
      if(Math.hypot(p.x-x,p.y-y)>=radius)label('◆ 挑战',x,y-18);
    }
    if(key==='finale'&&progress.cleared)
      for(const e of ENDINGS)if(!progress.ending||progress.ending.id===e.id)label(e.name,e.x,e.y-9);
  }
  s.renderSlash(ctx,0,0);
  s.renderProjectiles(ctx,0,0);
  s.renderParticles(ctx,0,0);
  s.renderFloaters(ctx,0,0);
}
