import { PLACES, TILE } from '../../data';
import { bloom, plazaLight } from '../../effects';
import * as UI from '../../ui';
import { NEXT_CANVAS_LINE } from './rules';
import type { PlayState } from './state';

export function createBattlePainting(
  session: Pick<
    PlayState,
    | 'projectiles'
    | 'time'
    | 'particles'
    | 'floaters'
    | 'nightFactor'
    | 'hours'
    | 'viewW'
    | 'viewH'
    | 'assets'
    | 'lowDetail'
    | 'anchorLights'
    | 'flags'
    | 'world'
    | 'player'
  >,
) {
  function renderProjectiles(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    overlay = false,
  ): void {
    for (const pr of session.projectiles) {
      const sx = pr.x - camX;
      const sy = pr.y - camY;
      bloom(ctx, sx, sy, 21, pr.owner === 'enemy' ? '#ad69ff' : '#ff8d28', 0.62);
      const angle = Math.atan2(pr.vy, pr.vx);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(angle);
      for (let i = 1; i <= 7; i++) {
        ctx.globalAlpha = 0.8 * (1 - i / 8);
        ctx.fillStyle = pr.owner === 'enemy' ? '#b287ff' : i > 3 ? '#ff6e35' : '#ffdb64';
        const w = 7 - i * 0.7;
        ctx.fillRect(-i * 3, Math.sin(session.time * 25 - i) * i * 0.34 - w / 2, 4, w);
      }
      ctx.restore();
      if (overlay && pr.owner !== 'enemy') continue;
      if (pr.owner === 'enemy') {
        ctx.fillStyle = 'rgba(181,140,255,0.25)';
        ctx.fillRect(sx - 6, sy - 6, 12, 12);
        ctx.fillStyle = '#6a3fc0';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = '#c9b8ff';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#ff7ad9';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      } else {
        ctx.fillStyle = 'rgba(127,231,255,0.25)';
        ctx.fillRect(sx - 7, sy - 7, 14, 14);
        ctx.fillStyle = '#ff9a4a';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = '#ffd27a';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#fff6d8';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
    }
  }

  function renderParticles(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    session.particles.visit((x, y, size, color, opacity) => {
      ctx.globalAlpha = opacity;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x - camX - size / 2), Math.round(y - camY - size / 2), size, size);
    });
    ctx.globalAlpha = 1;
  }

  function renderFloaters(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const f of session.floaters) {
      const a = Math.max(0, Math.min(1, f.life / 0.4));
      ctx.globalAlpha = a;
      const size = Math.round(10 * (f.scale ?? (f.crit ? 1.3 : 1)));
      UI.drawText(ctx, f.text, f.x - camX, f.y - camY, size, f.color, 'center', f.crit ? 800 : 700);
      if (f.crit) {
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(Math.round(f.x - camX) - 14, Math.round(f.y - camY) + 2, 3, 2);
        ctx.fillRect(Math.round(f.x - camX) + 12, Math.round(f.y - camY) + 1, 2, 3);
      }
      ctx.globalAlpha = 1;
    }
  }

  function renderNight(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const night = session.nightFactor();
    const dusk = Math.max(0, 1 - Math.abs(session.hours - 18.5) / 3);
    const dawn = Math.max(0, 1 - Math.abs(session.hours - 6.5) / 2.5);
    if (dusk || dawn) {
      const warmth = ctx.createLinearGradient(0, 0, session.viewW, session.viewH);
      warmth.addColorStop(0, `rgba(255,198,112,${0.19 * dawn + 0.06 * dusk})`);
      warmth.addColorStop(1, `rgba(255,112,73,${0.06 * dawn + 0.22 * dusk})`);
      ctx.fillStyle = warmth;
      ctx.fillRect(0, 0, session.viewW, session.viewH);
    }
    if (night > 0) {
      ctx.fillStyle = `rgba(12,19,65,${night * 0.42})`;
      ctx.fillRect(0, 0, session.viewW, session.viewH);
    }
    const fx = PLACES.fountain.tx * TILE + TILE / 2 - camX;
    const fy = PLACES.fountain.tz * TILE + TILE / 2 - camY;
    if (
      session.assets.decor &&
      fx > -320 &&
      fx < session.viewW + 220 &&
      fy > -290 &&
      fy < session.viewH + 230
    )
      plazaLight(ctx, fx, fy, session.time, night, session.lowDetail);
    // 加色光晕
    ctx.globalCompositeOperation = 'lighter';
    session.anchorLights(ctx, camX, camY);
    const omen = session.flags.firstPageFinalized ? 0.12 : 0;
    for (const l of session.world.lamps) {
      const lx = l.x - camX;
      const ly = l.y - camY - (l.lightHeight ?? (l.kind === 'lamp' ? 22 : 0));
      if (lx < -l.r || ly < -l.r || lx > session.viewW + l.r || ly > session.viewH + l.r) continue;
      const base = l.kind === 'magic' || l.kind === 'torch' ? 0.42 : night;
      const strength =
        Math.max(night, base + omen) * l.intensity * (0.92 + 0.08 * Math.sin(session.time * 3 + l.x * 0.05));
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
      const px = Math.round(session.player.x - camX);
      const py = Math.round(session.player.y - camY - 12);
      const g = ctx.createRadialGradient(px, py, 1, px, py, 28);
      g.addColorStop(0, `rgba(110,225,255,${(0.26 * night).toFixed(3)})`);
      g.addColorStop(1, 'rgba(80,180,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 28, py - 28, 56, 56);
    }
    // 传送门旋涡
    {
      const px = session.world.portal.x - camX;
      const py = session.world.portal.y - camY - 10;
      if (px > -60 && py > -60 && px < session.viewW + 60 && py < session.viewH + 60) {
        const pulse = 0.65 + 0.35 * Math.sin(session.time * 2.6);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + session.time * 1.6;
          const x = Math.round(px + Math.cos(a) * 17);
          const y = Math.round(py + Math.sin(a) * 11);
          ctx.fillStyle =
            i % 2 === 0
              ? `rgba(127,231,255,${(0.85 * pulse).toFixed(2)})`
              : `rgba(255,122,217,${(0.85 * pulse).toFixed(2)})`;
          ctx.fillRect(x - 1, y - 1, 3, 3);
        }
        for (let i = 0; i < 8; i++) {
          const a = -(i / 8) * Math.PI * 2 - session.time * 2.2;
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
    // 星界传送门上的 NEXT CANVAS 预告（终章后）
    if (session.flags.endingSeen || session.flags.epilogue) {
      const px = session.world.portal.x - camX;
      const py = session.world.portal.y - camY - 52;
      if (px > -120 && py > -20 && px < session.viewW + 120 && py < session.viewH + 20) {
        UI.drawText(ctx, NEXT_CANVAS_LINE, px, py, 10, '#9be6ff', 'center', 700);
      }
    }
    // 萤火虫（夜里从森林/草地飘出）
    if (night > 0.12) {
      const count = session.flags.firstPageFinalized ? 44 : 34;
      for (let i = 0; i < count; i++) {
        const sp = 0.3 + (i % 5) * 0.09;
        const fx = (Math.sin(i * 17.3 + session.time * sp) * 0.5 + 0.5) * session.viewW;
        const fy = (Math.cos(i * 9.7 + session.time * sp * 0.8) * 0.5 + 0.5) * session.viewH;
        const a = night * (0.3 + 0.45 * Math.abs(Math.sin(session.time * 2 + i * 1.7)));
        ctx.fillStyle =
          i % 3 === 0 ? `rgba(255,240,160,${a.toFixed(2)})` : `rgba(150,245,215,${a.toFixed(2)})`;
        ctx.fillRect(Math.round(fx), Math.round(fy), i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  return { renderProjectiles, renderParticles, renderFloaters, renderNight };
}
