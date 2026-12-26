import { PLACES, TILE } from '../../data';
import { plazaLight } from '../magic/radiance';

export interface NightPointView {
  readonly x: number;
  readonly y: number;
}

export interface NightLampView {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly color: readonly [number, number, number];
  readonly intensity: number;
  readonly kind: 'lamp' | 'portal' | 'torch' | 'magic';
  readonly lightHeight?: number;
}

export interface NightEnvironmentView {
  readonly time: number;
  readonly hours: number;
  readonly night: number;
  readonly camX: number;
  readonly camY: number;
  readonly viewW: number;
  readonly viewH: number;
  readonly lowDetail: boolean;
  readonly decor: boolean;
  readonly firstPageFinalized: boolean;
  readonly player: NightPointView;
  readonly portal: NightPointView;
  readonly lamps: readonly NightLampView[];
}

// 晨昏暖色、夜色压暗与喷泉环境光；只读取视口快照，不持有会话。
export function paintNightAmbient(ctx: CanvasRenderingContext2D, view: NightEnvironmentView): void {
  ctx.save();
  try {
    const { night, hours, viewW, viewH } = view;
    const dusk = Math.max(0, 1 - Math.abs(hours - 18.5) / 3);
    const dawn = Math.max(0, 1 - Math.abs(hours - 6.5) / 2.5);
    if (dusk || dawn) {
      const warmth = ctx.createLinearGradient(0, 0, viewW, viewH);
      warmth.addColorStop(0, `rgba(255,198,112,${0.19 * dawn + 0.06 * dusk})`);
      warmth.addColorStop(1, `rgba(255,112,73,${0.06 * dawn + 0.22 * dusk})`);
      ctx.fillStyle = warmth;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    if (night > 0) {
      ctx.fillStyle = `rgba(12,19,65,${night * 0.42})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    const fx = PLACES.fountain.tx * TILE + TILE / 2 - view.camX;
    const fy = PLACES.fountain.tz * TILE + TILE / 2 - view.camY;
    if (view.decor && fx > -320 && fx < viewW + 220 && fy > -290 && fy < viewH + 230)
      plazaLight(ctx, fx, fy, view.time, night, view.lowDetail);
  } finally {
    ctx.restore();
  }
}

// 加色光晕层：场景灯、玩家魔法微光与传送门旋涡。锚点灯光由调用方在两者之间绘制。
export function paintNightGlow(ctx: CanvasRenderingContext2D, view: NightEnvironmentView): void {
  ctx.save();
  try {
    ctx.globalCompositeOperation = 'lighter';
    const { night, time, camX, camY, viewW, viewH } = view;
    const omen = view.firstPageFinalized ? 0.12 : 0;
    for (const l of view.lamps) {
      const lx = l.x - camX;
      const ly = l.y - camY - (l.lightHeight ?? (l.kind === 'lamp' ? 22 : 0));
      if (lx < -l.r || ly < -l.r || lx > viewW + l.r || ly > viewH + l.r) continue;
      const base = l.kind === 'magic' || l.kind === 'torch' ? 0.42 : night;
      const strength =
        Math.max(night, base + omen) * l.intensity * (0.92 + 0.08 * Math.sin(time * 3 + l.x * 0.05));
      if (strength <= 0.03) continue;
      const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, l.r);
      const [cr, cg, cb] = l.color;
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${(0.45 * strength).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(${cr},${cg},${cb},${(0.16 * strength).toFixed(3)})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(lx - l.r, ly - l.r, l.r * 2, l.r * 2);
    }
    // 玩家魔法微光
    if (night > 0.08) {
      const px = Math.round(view.player.x - camX);
      const py = Math.round(view.player.y - camY - 12);
      const g = ctx.createRadialGradient(px, py, 1, px, py, 28);
      g.addColorStop(0, `rgba(110,225,255,${(0.06 * night).toFixed(3)})`);
      g.addColorStop(1, 'rgba(80,180,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 28, py - 28, 56, 56);
    }
    // 传送门旋涡
    {
      const px = view.portal.x - camX;
      const py = view.portal.y - camY - 10;
      if (px > -60 && py > -60 && px < viewW + 60 && py < viewH + 60) {
        const pulse = 0.65 + 0.35 * Math.sin(time * 2.6);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + time * 1.6;
          const x = Math.round(px + Math.cos(a) * 17);
          const y = Math.round(py + Math.sin(a) * 11);
          ctx.fillStyle =
            i % 2 === 0
              ? `rgba(127,231,255,${(0.85 * pulse).toFixed(2)})`
              : `rgba(255,122,217,${(0.85 * pulse).toFixed(2)})`;
          ctx.fillRect(x - 1, y - 1, 3, 3);
        }
        for (let i = 0; i < 8; i++) {
          const a = -(i / 8) * Math.PI * 2 - time * 2.2;
          const x = Math.round(px + Math.cos(a) * 9);
          const y = Math.round(py + Math.sin(a) * 6);
          ctx.fillStyle = `rgba(232,253,255,${(0.75 * pulse).toFixed(2)})`;
          ctx.fillRect(x, y, 2, 2);
        }
        const g = ctx.createRadialGradient(px, py, 2, px, py, 40);
        g.addColorStop(0, `rgba(127,231,255,${(0.3 * pulse).toFixed(3)})`);
        g.addColorStop(1, 'rgba(127,231,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(px - 40, py - 40, 80, 80);
      }
    }
  } finally {
    ctx.restore();
  }
}
