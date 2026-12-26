import { H, W, WORLD } from '../../data';
import { formatPlayTime } from '../../saves';
import { drawModernInset } from '../../scenes';
import type { EndingView, PauseView, ShopView } from '../../ui';
import * as UI from '../../ui';
import { drawAnchorPanel, drawEndingScreen, drawSlotsPanel } from '../../ui';
import type { PlayState } from './state';

export function createScenePainting(
  session: Pick<
    PlayState,
    | 'renderScale'
    | 'portrait'
    | 'hudTop'
    | 'screenH'
    | 'ctx'
    | 'input'
    | 'shakeOffset'
    | 'viewW'
    | 'viewH'
    | 'viewX'
    | 'cam'
    | 'player'
    | 'viewY'
    | 'drawFrame'
    | 'saveFailed'
    | 'mode'
    | 'panelTransform'
    | 'assets'
    | 'time'
    | 'titleView'
    | 'slotsView'
    | 'prologue'
    | 'fadeIn'
    | 'capturedStrongholds'
    | 'quest'
    | 'flags'
    | 'playTime'
    | 'endingSel'
    | 'inDungeon'
    | 'renderDungeon'
    | 'worldTransform'
    | 'world'
    | 'lowDetail'
    | 'renderHerbMarkers'
    | 'renderDepthEntities'
    | 'renderSlash'
    | 'renderLockOn'
    | 'renderRespawnFx'
    | 'renderPickups'
    | 'renderProjectiles'
    | 'renderParticles'
    | 'renderNight'
    | 'renderFinaleOmen'
    | 'renderFloaters'
    | 'buildHud'
    | 'renderThought'
    | 'renderLandmarks'
    | 'reviveFxT'
    | 'renderReviveFx'
    | 'bannerT'
    | 'hudTransform'
    | 'bannerTitle'
    | 'bannerSub'
    | 'glitchT'
    | 'toasts'
    | 'dialogue'
    | 'cutsceneFlash'
    | 'buildInventory'
    | 'forgeView'
    | 'buildShopView'
    | 'anchorView'
    | 'renderPause'
    | 'deathT'
    | 'pauseSel'
    | 'clockLabel'
    | 'regionName'
    | 'audio'
    | 'pauseConfirm'
    | 'shopNpc'
    | 'items'
    | 'shopMsg'
  >,
) {
  function setRenderScale(scale: number, portrait = false, top = 0): void {
    session.renderScale = scale;
    session.portrait = portrait;
    session.hudTop = top;
    session.screenH = portrait ? session.ctx.canvas.height / scale : H;
    session.input.setPanelOffset((session.screenH - H) / 2);
  }

  function panelTransform(): void {
    const k = session.renderScale;
    session.ctx.setTransform(k, 0, 0, k, 0, session.input.panelOffset * k);
  }

  function worldTransform(width = WORLD, height = WORLD): void {
    const shake = session.shakeOffset();
    const k = session.renderScale;
    session.viewW = session.portrait ? Math.max(240, Math.min(360, (570 * W) / session.screenH)) : W;
    session.viewH = (session.viewW * session.screenH) / W;
    const zoom = (k * W) / session.viewW;
    const axis = (
      base: number,
      player: number,
      span: number,
      original: number,
      bound: number,
      offset: number,
    ) => {
      if (!session.portrait) return Math.round((base + offset) * k) / k;
      // 保留跟随镜头的缓动，靠近边界时根据实际视野重新限位。
      const follow = player - original / 2;
      const focus = follow <= 0 || follow >= bound - original ? player : base + original / 2;
      const edge = bound - span;
      const origin = edge < 0 ? edge / 2 : Math.min(edge, Math.max(0, focus - span / 2 + offset));
      return Math.round(origin * zoom) / zoom;
    };
    session.viewX = axis(session.cam.x, session.player.x, session.viewW, W, width, shake.x);
    session.viewY = axis(session.cam.y, session.player.y, session.viewH, H, height, shake.y);
    session.ctx.setTransform(zoom, 0, 0, zoom, 0, 0);
  }

  function hudTransform(): void {
    const k = session.renderScale;
    session.ctx.setTransform(k, 0, 0, k, 0, session.hudTop * k);
  }

  // ---------- 渲染 ----------
  function renderOverlay(context: CanvasRenderingContext2D) {
    const previous = session.ctx;
    try {
      session.ctx = context;
      render(true);
    } finally {
      session.ctx = previous;
    }
  }
  function render(overlay = false): void {
    session.drawFrame(overlay);
    if (session.saveFailed) {
      session.ctx.fillStyle = '#521c36';
      session.ctx.fillRect(116, 0, 248, 20);
      UI.drawText(
        session.ctx,
        '保存失败 · 请检查存储空间，再离开游戏',
        W / 2,
        4,
        11,
        '#fff2ce',
        'center',
        700,
      );
    }
  }

  function drawFrame(overlay = false): void {
    const ctx = session.ctx;
    if (session.portrait && ['slots', 'ending', 'title', 'prologue'].includes(session.mode)) {
      ctx.resetTransform();
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    session.panelTransform();
    ctx.imageSmoothingEnabled = false;
    if (session.mode === 'title') {
      UI.drawTitleScreen(ctx, session.assets, session.time, session.input.touchMode, session.titleView());
      return;
    }
    if (session.mode === 'slots') {
      if (!session.portrait)
        UI.drawTitleScreen(ctx, session.assets, session.time, session.input.touchMode, session.titleView());
      drawSlotsPanel(ctx, session.assets, session.slotsView(), session.time);
      return;
    }
    if (session.mode === 'prologue') {
      if (session.prologue)
        session.prologue.render(ctx, session.assets, session.input.touchMode, session.screenH);
      if (session.fadeIn > 0) UI.drawFade(ctx, Math.min(1, session.fadeIn));
      return;
    }
    if (session.mode === 'ending') {
      const view: EndingView = {
        level: session.player.level,
        captured: session.capturedStrongholds().length,
        totalKills: session.quest.totalKills,
        tidesDefended: session.flags.tidesDefended,
        tidesFailed: session.flags.tidesFailed,
        playTime: formatPlayTime(session.playTime),
        sel: session.endingSel,
        touch: session.input.touchMode,
      };
      drawEndingScreen(ctx, session.assets, view, session.time);
      return;
    }
    if (session.inDungeon) {
      session.renderDungeon(ctx, overlay);
      return;
    }
    session.worldTransform();
    const camX = session.viewX,
      camY = session.viewY;

    // 静态世界（3× HD 分块预渲染，按需绘制可见块）
    if (!overlay) session.world.drawStatic(ctx, camX, camY, session.viewW, session.viewH);
    session.world.drawMotion(ctx, camX, camY, session.time, session.lowDetail, session.viewW, session.viewH);
    session.renderHerbMarkers(ctx, camX, camY);
    session.renderDepthEntities(ctx, camX, camY, overlay);
    session.renderSlash(ctx, camX, camY);
    session.renderLockOn(ctx, camX, camY);
    session.renderRespawnFx(ctx, camX, camY);
    session.renderPickups(ctx, camX, camY);
    session.renderProjectiles(ctx, camX, camY, overlay);
    session.renderParticles(ctx, camX, camY);
    session.renderNight(ctx, camX, camY);
    session.renderFinaleOmen(ctx, camX, camY);
    session.renderFloaters(ctx, camX, camY);
    const hud = session.buildHud();
    if (!hud.defending) {
      session.renderThought(ctx, camX, camY);
      session.renderLandmarks(ctx, camX, camY);
    }
    if (session.reviveFxT > 0) session.renderReviveFx(ctx, camX, camY);
    if (hud.guide && session.portrait)
      UI.drawQuestGuide(ctx, hud.guide, session.time, session.viewW, session.viewH);
    session.panelTransform();
    if (!hud.defending && session.bannerT > 0 && session.mode === 'play') {
      if (session.portrait) {
        session.hudTransform();
        ctx.translate(0, Math.max(42, session.screenH * 0.23 - session.hudTop - 74));
      }
      UI.drawBanner(ctx, session.assets, {
        title: session.bannerTitle,
        sub: session.bannerSub,
        alpha: Math.min(1, session.bannerT * 2),
      });
    }
    session.panelTransform();
    if (session.glitchT > 0) UI.drawGlitch(ctx, Math.min(1, session.glitchT) * 0.9, session.time);

    // UI
    if (hud.guide && !session.portrait) UI.drawQuestGuide(ctx, hud.guide, session.time);
    session.hudTransform();
    UI.drawHud(
      ctx,
      session.assets,
      hud,
      session.time,
      session.portrait ? session.screenH * 0.6 - session.hudTop : undefined,
    );
    if (session.portrait) ctx.translate(0, session.screenH * 0.73 - session.hudTop - 218);
    UI.drawToasts(ctx, session.toasts, session.portrait || hud.defending);
    session.panelTransform();
    if (session.mode === 'dialogue' && session.dialogue) {
      if (session.cutsceneFlash) {
        drawModernInset(ctx, 100, 54, 280, 128, session.time);
        UI.drawGlitch(ctx, 0.45, session.time * 2);
      }
      UI.drawDialogue(ctx, session.assets, session.dialogue, session.time, session.input.touchMode);
    }
    if (session.mode === 'panel')
      UI.drawInventoryPanel(ctx, session.assets, session.buildInventory(), session.time);
    if (session.mode === 'forge') UI.drawForge(ctx, session.assets, session.forgeView());
    if (session.mode === 'shop') UI.drawShopPanel(ctx, session.assets, session.buildShopView(), session.time);
    if (session.mode === 'anchor') drawAnchorPanel(ctx, session.assets, session.anchorView(), session.time);
    if (session.mode === 'pause') session.renderPause(ctx);
    if (session.mode === 'help') UI.drawHelpOverlay(ctx, session.assets, session.input.touchMode);
    if (session.mode === 'dead') UI.drawDeadOverlay(ctx, session.assets, session.deathT);
    if (session.fadeIn > 0) UI.drawFade(ctx, Math.min(1, session.fadeIn));
  }

  function renderPause(ctx: CanvasRenderingContext2D): void {
    const pause: PauseView = {
      sel: session.pauseSel,
      clockLabel: session.clockLabel(),
      regionName: session.inDungeon ? '腐朽地牢' : session.regionName(),
      audioOn: session.audio.isEnabled,
      confirm: session.pauseConfirm,
      saveFailed: session.saveFailed,
      touch: session.input.touchMode,
    };
    UI.drawPauseMenu(ctx, session.assets, pause, session.time);
  }

  function buildShopView(): ShopView {
    const lines: Record<string, string> = {
      balo: '「用金币来换，童叟无欺！」',
      lily: '「药水管够，素材按个儿收！」',
    };
    const names: Record<string, string> = { balo: '行商·巴洛', lily: '杂货商·莉莉' };
    return {
      npcName: names[session.shopNpc] ?? '行商',
      line: lines[session.shopNpc] ?? '「来看看有什么需要的吧。」',
      coin: session.items.coin,
      potion: session.items.potion,
      gel: session.items.gel,
      ear: session.items.ear,
      herb: session.items.herb,
      msg: session.shopMsg,
      touch: session.input.touchMode,
    };
  }
  return {
    renderOverlay,
    setRenderScale,
    panelTransform,
    worldTransform,
    hudTransform,
    render,
    drawFrame,
    renderPause,
    buildShopView,
  };
}
