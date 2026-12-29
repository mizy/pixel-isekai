import { WOLF_POUNCE, FIELD_BOSSES, knightThrust, fieldZones, type Monster } from '../../data';
import { paintKnightThrust } from '../../animation';
import { drawText, textWidth } from '../../ui';
import { fieldWarningTexture } from './fieldWarningTexture';

export function fieldWarning(ctx:CanvasRenderingContext2D,m:Readonly<Monster>,camX:number,camY:number) {
  if (!m.fieldBoss || m.dead) return;
  const x = m.x-camX, y = m.y-camY;
  if(m.fieldBoss==='broken_thread_knight'){
    if(m.castT||m.attackT){
      paintKnightThrust(ctx,m,x,y);
      if(m.castT)drawText(ctx,'架剑 · 侧移',x,y-55,10,'#fff1c0','center',800);
    } else if(m.attackCd>0)drawText(ctx,'反击',x+28,y-9,10,'#90ffcb','center',800);
    return;
  }
  if (!m.castT && m.attackT <= 0.1) {
    if (!m.attackT && m.attackCd > 0)
      drawText(ctx,'反击',x+28,y-9,10,'#90ffcb','center',800);
    return;
  }
  const zones = fieldZones(m.fieldBoss,m);
  const windup = FIELD_BOSSES[m.fieldBoss].windup;
  const left = m.castT > 0 ? m.castT + 0.3 : m.attackT - 0.1;
  const progress = 1 - left / (windup+0.3);
  for (const zone of zones) {
    const {inner,outer} = zone;
    const x=zone.x-camX,y=zone.y-camY;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x,y,outer,0,2*Math.PI);
    if (inner) {
      ctx.moveTo(x+inner,y);
      ctx.arc(x,y,inner,0,2*Math.PI);
    }
    ctx.fillStyle='rgba(230,54,39,.29)';
    ctx.fill('evenodd');
    ctx.lineWidth=1;
    ctx.strokeStyle='#ffdb93';
    ctx.stroke();
    fieldWarningTexture(ctx,m.fieldBoss,x,y,inner,outer,progress);
    ctx.beginPath();
    ctx.arc(x,y,outer-2,-Math.PI/2,Math.PI*(2*progress-0.5));
    ctx.strokeStyle='#ff6136';
    ctx.lineWidth=3;
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  const primary=zones[0]!;
  drawText(ctx,primary.label,primary.x-camX,Math.max(...zones.map(z=>z.y+z.outer))-camY+2,10,'#fff1c0','center',800);
  ctx.restore();
}

// All boxes here are in world pixels. Interactive points never move.
export function warningBounds(m:Readonly<Monster>) {
  if (m.dead || (!m.castT && m.attackT <= 0.1)) return null;
  if (m.fieldBoss) {
    if(m.fieldBoss==='broken_thread_knight'){
      const {length,angle}=knightThrust(m);
      const dx=length*Math.cos(angle),dy=length*Math.sin(angle);
      return {x:m.x+Math.min(0,dx)-36,y:m.y+Math.min(0,dy)-56,w:Math.abs(dx)+72,h:Math.abs(dy)+72};
    }
    const zones=fieldZones(m.fieldBoss,m);
    const r=Math.max(zones[0]!.outer,48);
    const x=Math.min(...zones.map(z=>z.x))-r, y=Math.min(...zones.map(z=>z.y-z.outer));
    return {x,y,w:Math.max(...zones.map(z=>z.x))+r-x,h:Math.max(...zones.map(z=>z.y+z.outer))+16-y};
  }
  if (m.kind !== 'forest_wolf') return null;
  const r = WOLF_POUNCE.radius;
  return {x:m.targetX-32,y:m.targetY-r,w:64,h:2*r+16};
}

export function drawDiscoveryName(ctx:CanvasRenderingContext2D,name:string,x:number,y:number,
  monsters:readonly Readonly<Monster>[],camX:number,camY:number) {
  const half = textWidth(ctx,name,10,700)/2;
  const obscures = monsters.some(m=>{
    const box=warningBounds(m);
    return box && x+half>box.x && x-half<box.x+box.w && y+12>box.y && y<box.y+box.h;
  });
  ctx.save();
  if (obscures) ctx.globalAlpha *= 0.12;
  drawText(ctx,name,Math.round(x-camX),Math.round(y-camY),10,'#fff2c0','center',700,false);
  ctx.restore();
}
