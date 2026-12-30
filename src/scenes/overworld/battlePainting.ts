import {
  fireflyCount,
  type NightEnvironmentView,
  paintNightAmbient,
  paintNightFireflies,
  paintNightGlow,
  paintPhysicalBodies,
  paintProjectiles,
} from '../../effects';
import type { OverlayDraw } from '../../graphics';
import * as UI from '../../ui';
import { NEXT_CANVAS_LINE } from '../../data';
import type { Presentation } from '../overworld/presentation';

// The overlay callback receives only a 2D context. Scope the optional draw
// command to this synchronous paint, including nested paints and exceptions.
const battleDrawn = Symbol('battleDrawn');
const nightDraw = Symbol('nightDraw');
type NightContext = CanvasRenderingContext2D & { [nightDraw]?: OverlayDraw; [battleDrawn]?: boolean };

export function paintGpuOverlay(
  ctx: NightContext,
  paint: (ctx: CanvasRenderingContext2D) => void,
  draw: OverlayDraw,
  battleParticlesDrawn = false,
) {
  const previous = ctx[nightDraw];
  const previousBattle = ctx[battleDrawn];
  ctx[battleDrawn] = battleParticlesDrawn;
  ctx[nightDraw] = draw;
  try {
    paint(ctx);
  } finally {
    if (previousBattle === undefined) delete ctx[battleDrawn];
    else ctx[battleDrawn] = previousBattle;
    if (previous) ctx[nightDraw] = previous;
    else delete ctx[nightDraw];
  }
}

function paintFireflies(ctx: NightContext, view: NightEnvironmentView, gpuOnly = false, rain = false) {
  const count = rain ? 256 : fireflyCount(view);
  if (!count) return;
  const draw = ctx[nightDraw];
  if (draw && !view.lowDetail && ctx.globalAlpha === 1) {
    const { a, b, c, d, e, f } = ctx.getTransform();
    const { width, height } = ctx.canvas;
    if (
      !b && !c && width && height &&
      draw({
        time: view.time,
        night: view.night,
        count, ...(rain && { rain }),
        viewW: view.viewW,
        viewH: view.viewH,
        scaleX: 2 * a / width,
        scaleY: -2 * d / height,
        offsetX: 2 * e / width - 1,
        offsetY: 1 - 2 * f / height,
      })
    ) return;
  }
  if (!gpuOnly) paintNightFireflies(ctx, view);
}

export function createBattlePainting(
  session: Pick<
    Presentation,
    | 'props'
    | 'projectiles'
    | 'time'
    | 'suppressImpacts'
    | 'particles'
    | 'floaters'
    | 'nightFactor'
    | 'tide'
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
    ctx: NightContext,
    camX: number,
    camY: number,
    overlay = false,
  ): void {
    if (ctx.canvas?.isConnected) return;
    const lit = overlay && ctx[nightDraw]?.hasLighting?.(session.time);
    if(session.props)paintPhysicalBodies(ctx,session.props,camX,camY,session.time);
    paintProjectiles(ctx, session.projectiles, session.time, camX, camY, overlay, lit);
  }

  function renderParticles(ctx: NightContext, camX: number, camY: number): void {
    if (ctx.canvas?.isConnected || session.suppressImpacts || ctx[battleDrawn]) {
      ctx.globalAlpha = 1;
      return;
    }
    session.particles.visit((x, y, size, color, opacity) => {
      ctx.globalAlpha = opacity;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x - camX - size / 2), Math.round(y - camY - size / 2), size, size);
    });
    ctx.globalAlpha = 1;
  }

  function renderFloaters(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    if (session.suppressImpacts) return;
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

  function renderNight(ctx: NightContext, camX: number, camY: number, gpuOnly = false): void {
    const view = {
      time: session.time,
      hours: session.hours,
      night: session.nightFactor(),
      camX,
      camY,
      viewW: session.viewW,
      viewH: session.viewH,
      lowDetail: session.lowDetail,
      decor: Boolean(session.assets.decor),
      firstPageFinalized: session.flags.firstPageFinalized,
      player: session.player,
      portal: session.world.portal,
      lamps: session.world.lamps,
    };
    if (gpuOnly || ctx.canvas?.isConnected) {
      paintFireflies(ctx, view, true, session.tide?.active);
      if (session.flags.endingSeen || session.flags.epilogue) {
        UI.drawText(ctx, NEXT_CANVAS_LINE, session.world.portal.x - camX, session.world.portal.y - camY - 52,
          10, '#9be6ff', 'center', 700);
      }
      return;
    }
    const lit = ctx[nightDraw]?.hasLighting?.(session.time);
    paintNightAmbient(ctx, lit ? { ...view, night: 0 } : view);
    // 加色光晕：锚点灯光仍由会话在环境光与场景灯之间绘制
    ctx.globalCompositeOperation = 'lighter';
    session.anchorLights(ctx, camX, camY);
    paintNightGlow(ctx, lit ? { ...view, lamps: [] } : view);
    // 星界传送门上的 NEXT CANVAS 预告（终章后）
    if (session.flags.endingSeen || session.flags.epilogue) {
      const px = session.world.portal.x - camX;
      const py = session.world.portal.y - camY - 52;
      if (px > -120 && py > -20 && px < session.viewW + 120 && py < session.viewH + 20) {
        UI.drawText(ctx, session.flags.epilogue ? '第二页 · 失色河谷' : NEXT_CANVAS_LINE, px, py, 10, '#9be6ff', 'center', 700);
      }
    }
    // 萤火虫（夜里从森林/草地飘出）
    paintFireflies(ctx, view);
    ctx.globalCompositeOperation = 'source-over';
  }
  return { renderProjectiles, renderParticles, renderFloaters, renderNight };
}
