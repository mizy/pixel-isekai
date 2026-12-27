import { wildZone, WILD, type WildKind, type Monster } from '../../data';
import { drawText } from '../../ui';

const prompt = Object.freeze({
  lantern_wisp:'光弹 · 侧移',
  thorn_vine:'破土 · 移开',reed_serpent:'直咬 · 侧闪',shell_beetle:'合甲 · 绕背',
  cave_bat:'俯冲 · 移开',bristle_boar:'冲锋 · 侧闪',marsh_crab:'夹击 · 绕背',spore_mushroom:'孢子 · 出圈'});
export function wildWarning(ctx:CanvasRenderingContext2D,kind:WildKind,m:Readonly<Monster>,camX:number,camY:number){
  if(m.dead)return;
  if(!m.castT && m.attackT<=0.1){
    // Leave the last 0.6s for input and the swing. Respawn protection also starts at 0.6s.
    if(!m.attackT && m.attackCd>0.6){
      const crash=kind==='bristle_boar' && m.attackCd>WILD.bristle_boar.rest;
      drawText(ctx,crash?'撞晕 · 反击':'反击',m.x-camX,m.y-camY+5,9,'#90ffcb','center',800);
    }
    return;
  }
  const zone=wildZone(kind,m);
  const {radius:r}=zone;
  const x=zone.x-camX,y=zone.y-camY;
  const remaining=m.castT>0?m.castT+0.3:m.attackT-0.1;
  ctx.save();
  ctx.translate(x,y);
  ctx.beginPath();
  if(zone.shape==='aim'){
    ctx.rotate(zone.angle);
    ctx.setLineDash([3,3]);
    ctx.moveTo(0,0);
    ctx.lineTo(zone.length,0);
    ctx.strokeStyle='#ffe390';
    ctx.lineWidth=1;
    ctx.stroke();
    ctx.restore();
    drawText(ctx,prompt[kind],x,y+14,9,'#fff3ce','center',700);
    return;
  }
  if(zone.shape==='lane'){
    ctx.rotate(zone.angle);
    ctx.rect(0,-r,zone.length,2*r);
  }else if(zone.shape==='fan'){
    ctx.moveTo(0,0);
    ctx.arc(0,0,r,zone.angle-zone.half,zone.angle+zone.half);
    ctx.closePath();
  }else ctx.arc(0,0,r,0,Math.PI*2);
  ctx.fillStyle='rgba(237,60,25,'+(0.45-0.3*remaining/(WILD[kind].windup+0.3))+')';
  ctx.strokeStyle='#ffdc82';
  ctx.lineWidth=1;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const lane=zone.shape==='lane';
  drawText(ctx,prompt[kind],lane?(x+m.targetX-camX)/2:x,
    (lane?Math.max(y,m.targetY-camY):y)+r+3,9,'#fff3ce','center',700);
}
