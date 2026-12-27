import { createMonsterFrameCache, type MonsterFrameSelection } from '../../animation';
import { coversHero, homeWindow, paintRelics, paintPages } from './pagePainting';
import { street } from './town';
import { paintValleyStory } from './valleyPainting';
import { H, W, WORLD } from '../../data';
import { drawModernInset } from '../prologue/inset';
import { sceneCamera } from '../dungeon/camera';
import type { EndingView, PauseView, ShopView } from '../../ui';
import * as UI from '../../ui';
import { drawAnchorPanel, drawEndingScreen, drawSlotsPanel } from '../../ui';
import type { Presentation } from '../overworld/presentation';

export function createScenePainting(
  session: Pick<
    Presentation,
    | 'renderScale'
    | 'portrait'
    | 'hudTop'
    | 'screenH'
    | 'ctx'
    | 'input'
    | 'suppressImpacts'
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
    | 'day'
    | 'drawn'
    | 'hours'
    | 'time'
    | 'uiTime'
    | 'titleView'
    | 'slotsView'
    | 'prologue'
    | 'fadeIn'
    | 'capturedStrongholds'
    | 'quest'
    | 'flags'
    | 'playTimeLabel'
    | 'endingSel'
    | 'areaId'
    | 'areaBounds'
    | 'valleyExit'
    | 'valleyBridgeRestored'
    | 'inDungeon'
    | 'renderDungeon'
    | 'worldTransform'
    | 'world'
    | 'lowDetail'
    | 'renderHerbMarkers'
    | 'drawHeroSprite'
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
    | 'thought'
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
    | 'fishingView'
    | 'travelerChoiceView'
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
  // 每个会话独占一组按需烘焙的程序化怪物小帧（LRU 上限 96），供 WebGPU 深度精灵复用。
  const monsterFrames = createMonsterFrameCache({ sprites: session.assets.sprites });
  function monsterFrame(selection: MonsterFrameSelection): HTMLCanvasElement | null {
    return monsterFrames.resolve(selection);
  }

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
    const { viewW, viewH, viewX, viewY, zoom } = sceneCamera({
      shake: session.suppressImpacts ? { x: 0, y: 0 } : session.shakeOffset(), cam: session.cam, player: session.player,
      width, height, portrait: session.portrait, screenH: session.screenH, renderScale: session.renderScale,
    });
    session.viewW = viewW;
    session.viewH = viewH;
    session.viewX = viewX;
    session.viewY = viewY;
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
      render();
    } finally {
      session.ctx = previous;
    }
  }
  function render(): void {
    session.drawFrame(true);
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

  function drawFrame(overlay: true): void {
    const ctx = session.ctx;
    if (session.portrait && ['slots', 'ending', 'title', 'prologue'].includes(session.mode)) {
      ctx.resetTransform();
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    session.panelTransform();
    ctx.imageSmoothingEnabled = false;
    if (session.mode === 'title') {
      UI.drawTitleScreen(ctx, session.assets, session.uiTime, session.input.touchMode, session.titleView());
      return;
    }
    if (session.mode === 'slots') {
      if (!session.portrait)
        UI.drawTitleBackdrop(ctx, session.assets, session.uiTime);
      drawSlotsPanel(ctx, session.assets, session.slotsView(), session.uiTime);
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
        playTime: session.playTimeLabel(),
        sel: session.endingSel,
        touch: session.input.touchMode,
      };
      drawEndingScreen(ctx, session.assets, view, session.uiTime);
      return;
    }
    if (session.inDungeon) {
      session.renderDungeon(ctx, overlay);
      return;
    }
    const valley=session.areaId==='faded-valley';
    session.worldTransform(session.areaBounds?.width,session.areaBounds?.height);
    const camX = session.viewX,
      camY = session.viewY;

    // 静态世界（3× HD 分块预渲染，按需绘制可见块）
    session.world.drawMotion(ctx, camX, camY, session.time, session.lowDetail, session.viewW, session.viewH);
    if (!valley) {
      session.renderHerbMarkers(ctx, camX, camY);
      paintPages(ctx,camX,camY,session.drawn,session.day,session.hours,session.assets,session.time);
      if(overlay&&coversHero(session.player))session.drawHeroSprite(ctx,camX,camY);
    } else if (session.valleyExit) {
      const x=session.valleyExit.x-camX,y=session.valleyExit.y-camY;
      ctx.save();
      ctx.strokeStyle='#91e5df';ctx.fillStyle='#21384b';ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(x,y,13,8,0,0,Math.PI*2);ctx.fill();ctx.stroke();
      UI.drawText(ctx,'返回晨星镇',x,y-25,9,'#eaf9fa','center',700);
      ctx.restore();
    }
    if(valley)paintValleyStory(ctx,{x:camX,y:camY},{x:session.viewW,y:session.viewH},session.quest.valleyChoice,session.time,session.valleyBridgeRestored);
    session.renderDepthEntities(ctx, camX, camY, overlay);
    session.renderSlash(ctx, camX, camY);
    session.renderLockOn(ctx, camX, camY);
    session.renderRespawnFx(ctx, camX, camY);
    session.renderPickups(ctx, camX, camY);
    session.renderProjectiles(ctx, camX, camY, overlay);
    session.renderParticles(ctx, camX, camY);
    if(!valley){
      street(ctx,camX,camY,session.hours,session.time,session.viewW,session.viewH,session.assets);
      session.renderNight(ctx, camX, camY);
    }
    paintRelics(ctx,session.player.x-camX,session.player.y-camY,session.drawn,session.hours,session.time);
    if(!valley)session.renderFinaleOmen(ctx, camX, camY);
    session.renderFloaters(ctx, camX, camY);
    const hud = session.buildHud();
    if (!valley && !hud.defending) session.renderLandmarks(ctx, camX, camY);
    if (session.reviveFxT > 0) session.renderReviveFx(ctx, camX, camY);
    if (hud.guide && session.portrait)
      UI.drawQuestGuide(ctx, hud.guide, session.time, session.viewW, session.viewH);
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
    UI.drawHudNotices(ctx, session.assets, {
      scene: 'map', touch: !!hud.touch, prompt: hud.prompt, time: session.time,
      portrait: session.portrait ? { height: session.screenH, hudTop: session.hudTop } : undefined,
      hero: {
        x: (session.player.x - camX) * W / session.viewW,
        y: (session.player.y - camY) * session.screenH / session.viewH - session.hudTop,
      },
      banner: !hud.defending && session.bannerT > 0 && session.mode === 'play' ? {
        title: session.bannerTitle, sub: session.bannerSub, alpha: Math.min(1, session.bannerT * 2),
      } : null,
      thought: hud.defending ? null : session.thought,
      visibleText: hud.touch
        ? (hud.tideAlert ? [hud.tideLine, hud.strongholdLine] : [])
        : [hud.tideLine, hud.strongholdLine, hud.discoveryLine, hud.territoryLine],
      toasts: session.thought ? [] : session.toasts.slice(0, 1),
    });
    session.panelTransform();
    if (session.mode === 'dialogue' && session.dialogue) {
      if (session.cutsceneFlash) {
        drawModernInset(ctx, 100, 54, 280, 128, session.time);
        UI.drawGlitch(ctx, 0.45, session.time * 2);
      }
      if(session.dialogue.lines[0]?.speaker==='窗台上的小满')
        homeWindow(ctx,session.hours,session.uiTime,session.drawn('tail'));
      UI.drawDialogue(ctx, session.assets, session.dialogue, session.uiTime, session.input.touchMode);
    }
    if (session.mode === 'fishing') {
      const fishing = session.fishingView();
      if (fishing) UI.drawFishing(ctx, session.assets, fishing, session.input.touchMode);
    }
    if (session.mode === 'valley_gate') UI.drawValleyGate(ctx,session.assets,session.input.touchMode);
    if (session.mode === 'valley_choice') UI.drawValleyChoice(ctx,session.assets,session.input.touchMode,session.saveFailed);
    if (session.mode === 'traveler_choice') {
      const choice = session.travelerChoiceView();
      if (choice) UI.drawTravelerChoice(ctx, session.assets, choice, session.input.touchMode);
    }
    if (session.mode === 'panel')
      UI.drawInventoryPanel(ctx, session.assets, session.buildInventory(), session.uiTime);
    if (session.mode === 'forge') UI.drawForge(ctx, session.assets, session.forgeView());
    if (session.mode === 'shop') UI.drawShopPanel(ctx, session.assets, session.buildShopView(), session.uiTime);
    if (session.mode === 'anchor') drawAnchorPanel(ctx, session.assets, session.anchorView(), session.uiTime);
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
    UI.drawPauseMenu(ctx, session.assets, pause, session.uiTime);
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
    drawFrame,
    renderPause,
    buildShopView,
    monsterFrame,
    clearMonsterFrames: monsterFrames.clear,
  };
}
