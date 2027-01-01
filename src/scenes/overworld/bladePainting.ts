import { bloom, impact, sigil } from '../../effects';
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
  if(['bolt','return','orbit','crystal','meteor','dial','hive','flame','needle'].includes(a.kind)){
    ctx.save();
    ctx.translate(Math.round(cx),Math.round(cy));
    ctx.rotate(a.angle);
    ctx.fillStyle=a.color;
    const lane=a.kind==='return'||a.kind==='needle';
    const circle=!lane&&a.kind!=='bolt';
    if(circle&&!lowDetail){
      const n=a.kind==='dial'?1:a.kind==='crystal'?8:a.kind==='hive'?6:12;
      for(let i=0;i<n;i++){
        const angle=6.28*(i/n+(a.kind==='dial'?-prog:prog*.1));
        const r=a.radius*(a.kind==='meteor'?1-prog:prog);
        const x=Math.round(Math.cos(angle)*r),y=Math.round(Math.sin(angle)*r);
        if(a.kind==='dial'){
          for(let j=1;j<=24;j++)ctx.fillRect(Math.round(x*j/24),Math.round(y*j/24),2,2);
        }else if(a.kind==='crystal'||a.kind==='hive'){
          ctx.fillRect(x-3,y,7,1);
          ctx.fillRect(x,y-3,1,7);
        }else ctx.fillRect(x,y,2,a.kind==='flame'?-6:3);
      }
    }
    const steps=Math.ceil(a.radius*(circle?6.28:1)/(lowDetail?5:2));
    for(let i=0;i<=steps;i++){
      const u=i/Math.max(steps,1), t=u*6.28;
      const x=circle?Math.cos(t)*a.radius:u*a.radius;
      const y=circle?Math.sin(t)*a.radius:a.kind==='return'?Math.sin(t)*6:Math.sin(t*3)*3;
      ctx.fillRect(Math.round(x),Math.round(y),2,2);
      if(lane&&i%3===0)for(const edge of [-10,10])ctx.fillRect(Math.round(x),edge,2,1);
    }
    ctx.fillStyle=a.accent;
    const r=a.radius*(a.kind==='return'?1-Math.abs(2*prog-1):prog);
    if(!circle)ctx.fillRect(Math.round(r)-2,-2,4,4);
    ctx.restore();
  } else if (a.kind === 'hit') {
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
