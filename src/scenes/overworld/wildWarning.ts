import { wildZone, WILD, type WildKind, type Monster } from '../../data';
import { drawText } from '../../ui';

const prompt = Object.freeze({cave_bat:'俯冲 · 移开',bristle_boar:'冲锋 · 侧闪',marsh_crab:'夹击 · 绕背',spore_mushroom:'孢子 · 出圈'});
export function wildWarning(ctx:CanvasRenderingContext2D,kind:WildKind,m:Readonly<Monster>,camX:number,camY:number){
  if(m.dead || (!m.castT && m.attackT<=0.1))return;
  const zone=wildZone(kind,m);
  const {radius:r}=zone;
  const x=zone.x-camX,y=zone.y-camY;
  const remaining=m.castT>0?m.castT+0.3:m.attackT-0.1;
  ctx.save();
  ctx.translate(x,y);
  ctx.beginPath();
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
