import { isSkillMotif, paintSkillCue, bloom, impact, sigil } from '../../effects';
import { arrowRain,crescent,sampleActorRig, paintBladeTrail, type FramePose } from '../../animation';
import { WORLD_ACTOR_SCALE } from './scene';
import type { Presentation } from './presentation';

export function createBladePainting(
  session: Pick<Presentation, 'arcFx' | 'assets' | 'player' | 'heroCell' | 'suppressImpacts' | 'lowDetail'>,
  heroPose: () => FramePose,
) {
  /** 普攻/技能斩击弧光、落地环与星辉环（像素块采样，不依赖图片） */
  function renderSlash(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    only?: Presentation['arcFx'][number],
  ): void {
    if (session.suppressImpacts) return;
    for (const a of only ? [only] : session.arcFx) {
      if (a.kind === 'blade' && session.assets.actors) {
        const p = session.player;
        const rig = sampleActorRig(
          session.assets.actors,
          session.heroCell(),
          heroPose(),
          { x: p.x - camX, y: p.y - camY },
          WORLD_ACTOR_SCALE,
        );
        if (rig?.live) {
          paintBladeTrail(ctx, rig.live, p.attackStage === 2 ? '#ffc364' : a.accent);
          continue;
        }
      }
      paintBattleArc(ctx, a, camX, camY, session.lowDetail);
    }
  }

  return renderSlash;
}

export function paintBattleArc(
  ctx: CanvasRenderingContext2D,
  a: Presentation['arcFx'][number],
  camX = 0,
  camY = 0,
  lowDetail = false,
) {
  if(isSkillMotif(a.kind))
    return paintSkillCue(ctx,a,camX,camY,lowDetail);
  const prog = Math.max(0, Math.min(1, 1 - a.t / a.maxT));
  const alpha = 1 - prog * prog;
  const cx = a.x - camX;
  const cy = a.y - camY;
  if(a.kind==='volley')return arrowRain(ctx,cx,cy,a.radius,a.maxT-a.t,a.angle,a.accent,lowDetail);
  if(a.kind==='wave')return crescent(ctx,{x:cx,y:cy},a.angle,a.radius,prog,a.color);
  if(a.kind==='pierce'||a.kind==='rain'){
    ctx.save();ctx.translate(cx,cy);ctx.globalCompositeOperation='lighter';ctx.globalAlpha=alpha;
    if(a.kind==='pierce'){
      ctx.rotate(a.angle);
      const length=a.radius*Math.min(1,prog*5);
      ctx.fillStyle=a.accent;ctx.fillRect(0,-1.4,length,2.8);
      for(const side of [-1,1]){
        ctx.beginPath();ctx.strokeStyle=a.color;
        for(let i=0;i<=48;i++)ctx.lineTo(length*i/48,side*a.sweep*.5*Math.sin(i*.52-prog*14)*Math.sin(i*Math.PI/48));
        ctx.stroke();
      }
    }else{
      const age=a.maxT-a.t;
      for(let i=0;i<15;i++){
        const f=Math.min(1,Math.max(0,(age-i*.004)/(a.sweep-i*.002)));
        const d=a.radius*Math.sqrt(i/15),x=Math.cos(i*2.4)*d,y=Math.sin(i*2.4)*d*.68-(1-f)*54;
        ctx.strokeStyle=a.accent;ctx.beginPath();ctx.moveTo(x-5,y-17);ctx.lineTo(x,y);ctx.stroke();
        ctx.fillStyle=a.color;ctx.fillRect(x-1,y-2,3,3);
      }
    }
    ctx.restore();return;
  }
  ctx.globalAlpha = alpha;
  if (a.kind === 'hit') {
    impact(ctx, cx, cy, a.radius, prog, a.color);
  } else if (a.kind === 'ring' || a.kind === 'burst') {
    const rr = a.radius * (0.45 + 0.55 * Math.min(1, prog * 2.4));
    sigil(ctx, cx, cy, rr, prog, a.color);
    ctx.strokeStyle = a.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rr, rr * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = a.accent;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(2, rr - 4), Math.max(2, (rr - 4) * 0.78), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const arc = a.reverse ? -a.sweep : a.sweep;
    const tip = 1 - (1 - prog) ** 3;
    const end = a.angle + arc * (tip - 0.5);
    const length = arc * Math.min(0.85, 0.32 + tip) * (1 - prog * 0.65);
    const tx = cx + Math.cos(end) * a.radius,
      ty = cy + Math.sin(end) * a.radius * 0.8;
    bloom(ctx, tx, ty, 18, a.color, 0.57);
    if (!lowDetail) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, 0.8);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = a.color;
      ctx.globalAlpha = alpha * 0.24;
      ctx.beginPath();
      ctx.arc(0, 0, a.radius, end - length, end, a.reverse);
      ctx.arc(0, 0, a.radius * 0.48, end, end - length, !a.reverse);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.85;
      for (let i = 0; i < 9; i++) {
        const angle = end - (length * i) / 9,
          dist = a.radius + Math.sin(i * 4 + prog * 6) * 6;
        ctx.fillRect(Math.cos(angle) * dist, Math.sin(angle) * dist, 1.6, 1.6);
      }
      ctx.restore();
    }
    // 锥形拖尾，内侧剑锋和外侧亮边随挥动方向共同扫过目标。
    for (let i = 0; i < 28; i++) {
      const u = i / 28;
      const theta = end - length * (1 - u),
        next = theta + length / 28;
      ctx.globalAlpha = alpha * u;
      ctx.lineWidth = 1 + 5 * u;
      ctx.strokeStyle = a.color;
      ctx.beginPath();
      ctx.ellipse(cx, cy, a.radius, a.radius * 0.8, 0, theta, next, a.reverse);
      ctx.stroke();
      ctx.strokeStyle = a.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy, a.radius + 1, a.radius * 0.8 + 1, 0, theta, next, a.reverse);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
