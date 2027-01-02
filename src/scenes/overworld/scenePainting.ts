import {paintSpeech} from './speech';
import { paintSwordLesson } from './swordLesson';
import { createMonsterFrameCache, type MonsterFrameSelection } from '../../animation';
import { warningBounds } from './fieldWarning';
import { homeWindow } from './pagePainting';
import { paintKnightApproach, paintValleyStory } from './valleyPainting';
import { paintInn } from './innPainting';
import { paintStudio } from './studioPainting';
import { VALLEY,clothingCuts, H, W, WORLD,isInteriorId } from '../../data';
import { drawModernInset } from '../prologue/inset';
import { sceneCamera } from '../dungeon/camera';
import type { EndingView, PauseView, ShopView } from '../../ui';
import * as UI from '../../ui';
import { drawAnchorPanel, drawEndingScreen, drawSlotsPanel } from '../../ui';
import type { Presentation } from '../overworld/presentation';

export function createScenePainting(
  session: Pick<
    Presentation,
    | 'drawHeroSprite' | 'npcs' | 'speech'
    | 'renderScale'
    | 'portrait'
    | 'hudTop' | 'hudWidth'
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
    | 'equipment'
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
    | 'district' | 'areaId'
    | 'areaBounds'
    | 'motionTime' | 'exits'
    | 'studio' | 'studioUnlocked' | 'renderParticles' | 'renderProjectiles' | 'renderSlash'
    | 'valleyExit'
    | 'valleyBridgeRestored'
    | 'inDungeon'
    | 'renderDungeon'
    | 'worldTransform'
    | 'world'
    | 'lowDetail'
    | 'renderDepthEntities'
    | 'renderLockOn'
    | 'monsters'
    | 'renderNight'
    | 'renderFloaters'
    | 'buildHud'
    | 'thought'
    | 'renderLandmarks'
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
    | 'mapVisible'
    | 'book'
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

  let left = 0, panelTop = 0;
  function setRenderScale(scale: number, portrait = false, top = 0, safeWidth?: number): void {
    session.renderScale = scale;
    session.portrait = portrait;
    session.hudTop = top;
    session.screenH = portrait ? session.ctx.canvas.height / scale : H;
    const full = !portrait && session.input.touchMode;
    left = full ? (session.ctx.canvas.width / scale - W) / 2 : 0;
    session.hudWidth = full ? safeWidth ?? W + 2 * left : W;
    const height = full ? session.ctx.canvas.height / scale : session.screenH;
    panelTop = (height - H) / 2;
    session.input.setPanelOffset(panelTop, left);
  }

  function panelTransform(): void {
    const k = session.renderScale;
    session.ctx.setTransform(k, 0, 0, k, left * k, panelTop * k);
  }

  function worldTransform(width = WORLD, height = WORLD): void {
    const { viewW, viewH, viewX, viewY, zoom } = sceneCamera({
      shake: session.suppressImpacts ? { x: 0, y: 0 } : session.shakeOffset(), cam: session.prologue?.arrival?.camera ?? session.cam, player: session.player,
      width, height, portrait: session.portrait, screenW: W + left * 2,
      screenH: session.portrait ? session.screenH : H + panelTop * 2, renderScale: session.renderScale,
    });
    session.viewW = viewW;
    session.viewH = viewH;
    session.viewX = viewX;
    session.viewY = viewY;
    session.ctx.setTransform(zoom, 0, 0, zoom, 0, 0);
  }

  function hudTransform(): void {
    const k = session.renderScale;
    session.ctx.setTransform(k, 0, 0, k, left * k, session.hudTop * k);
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
    if (session.mode === 'dialogue' && session.dialogue?.lines[session.dialogue.index]?.lesson) {
      paintSwordLesson(ctx,session.assets,session.dialogue,session.input.touchMode,false,clothingCuts(session.equipment?.kit));
      return;
    }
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
    const arrival=session.prologue?.arrival;
    if (!arrival && !session.portrait && (left > 0 || panelTop > 0)) {
      if (session.mode === 'prologue' || session.mode === 'ending') {
        UI.drawTitleBackdrop(ctx, session.assets, session.uiTime);
        UI.drawFade(ctx, 0.64);
      } else if (session.mode === 'panel' || session.mode === 'pause') {
        ctx.fillStyle = session.mode === 'panel' ? 'rgba(5,10,21,.85)' : 'rgba(5,7,18,.74)';
        ctx.beginPath();
        ctx.rect(-left, -panelTop, W + 2 * left, H + 2 * panelTop);
        ctx.rect(0, 0, W, H);
        ctx.fill('evenodd');
      }
    }
    if (session.mode === 'prologue' && !arrival) {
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
    const indoor=isInteriorId(session.areaId);
    const camX = indoor ? ((session.areaBounds?.width ?? W)-session.viewW)/2 : session.viewX,
      camY = indoor ? ((session.areaBounds?.height ?? H)-session.viewH)/2 : session.viewY;
    if(session.studio){
      const {room}=session.studio;
      ctx.save();
      ctx.fillStyle='#100e18';ctx.fillRect(0,0,session.viewW,session.viewH);
      ctx.translate((session.viewW-room.width)/2,(session.viewH-room.height)/2);
      paintStudio(ctx,session);
      ctx.restore();
    }else if(indoor)paintInn(ctx,session,camX,camY,session.areaId);
    else {
      if (valley && session.valleyExit) {
        const x=session.valleyExit.x-camX,y=session.valleyExit.y-camY;
        ctx.save();
        ctx.strokeStyle='#91e5df';ctx.fillStyle='#21384b';ctx.lineWidth=2;
        ctx.beginPath();ctx.ellipse(x,y,13,8,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        UI.drawText(ctx,'返回晨星镇',x,y-25,9,'#eaf9fa','center',700);
        ctx.restore();
      }
      if(valley&&session.studioUnlocked){
        const x=VALLEY.studio.x-camX,y=VALLEY.studio.y-camY;
        UI.drawText(ctx,'◆ 遗忘画室',x,y-18,10,'#ffe3ae','center',800);
      }
      if(valley)paintValleyStory(ctx,{x:camX,y:camY},{x:session.viewW,y:session.viewH},session.quest.valleyChoice,session.time,session.valleyBridgeRestored,session.assets.env);
      if(valley&&session.quest.valleyChoice&&!session.monsters.some(m=>m.fieldBoss==='broken_thread_knight'))
        paintKnightApproach(ctx,{x:camX,y:camY},{x:session.viewW,y:session.viewH},session.assets.knightBanner,session.time,session.lowDetail);
      if(arrival){
        session.renderNight(ctx,camX,camY,true);
        arrival.effects(ctx,camX,camY);
        session.panelTransform();
        session.prologue?.render(ctx,session.assets,session.input.touchMode,session.screenH);
        return;
      }
      session.renderDepthEntities(ctx, camX, camY, overlay);
      session.renderLockOn(ctx, camX, camY);
      if (!valley) session.renderNight(ctx, camX, camY, true);
      session.renderFloaters(ctx, camX, camY);
      const speech=session.speech;
      if(session.mode==='dialogue'||speech?.length){
        const actors=session.mode==='dialogue'?[...session.npcs,...session.monsters.filter(m=>!m.dead)
          .map(m=>({id:m.kind,name:m.name,x:m.x,y:m.y}))]:session.npcs;
        paintSpeech(ctx,session,camX,camY,actors,speech);
      }
    }
    if (session.mode === 'panel') {
      session.panelTransform();
      UI.drawInventoryPanel(ctx, session.assets, session.buildInventory(), session.uiTime);
      if (session.fadeIn > 0) UI.drawFade(ctx, Math.min(1, session.fadeIn));
      return;
    }
    const hud = session.buildHud();
    if (!indoor && !valley) session.renderLandmarks(ctx, camX, camY);
    if (hud.guide && (session.portrait || session.input.touchMode))
      UI.drawQuestGuide(ctx, hud.guide, session.time, session.viewW, session.viewH);
    session.panelTransform();
    if (session.glitchT > 0) UI.drawGlitch(ctx, Math.min(1, session.glitchT) * 0.9, session.time);

    // UI
    if (hud.guide && !session.portrait && !session.input.touchMode) UI.drawQuestGuide(ctx, hud.guide, session.time);
    session.hudTransform();
    UI.drawHud(
      ctx,
      session.assets,
      hud,
      session.time,
      session.portrait ? session.screenH * 0.6 - session.hudTop : indoor ? 5 : undefined,
      session.hudWidth,
    );
    if (!session.portrait) panelTransform();
    const warning = !indoor && !session.portrait && (session.bannerT > 0 || session.thought || session.toasts.length)
      ? session.monsters.find(m => !m.dead && (m.fieldBoss || m.wolfKing) && (m.castT || m.attackT > 0.1))
      : null;
    const box = warning && warningBounds(warning);
    UI.drawHudNotices(ctx, session.assets, {
      warning: box ? {...box,x:box.x-camX-left,y:box.y-camY-panelTop} : undefined,
      scene: 'map', touch: !!hud.touch, trackerVisible: !!hud.touch && !session.portrait, prompt: hud.prompt, time: session.time,
      portrait: session.portrait ? { height: session.screenH, hudTop: session.hudTop } : undefined,
      hero: {
        x: session.portrait ? (session.player.x - camX) * W / session.viewW : session.player.x - camX - left,
        y: session.portrait ? (session.player.y - camY) * session.screenH / session.viewH - session.hudTop
          : session.player.y - camY - panelTop,
      },
      banner: session.bannerT > 0 && session.mode === 'play' ? {
        title: session.bannerTitle, sub: session.bannerSub, alpha: Math.min(1, session.bannerT * 2),
      } : null,
      thought: session.mode==='dialogue'?null:session.thought,
      visibleText: hud.touch
        ? []
        : [hud.strongholdLine, hud.discoveryLine, hud.territoryLine],
      toasts: session.mode==='dialogue'||session.thought ? [] : session.toasts.slice(0, 1),
    });
    session.panelTransform();
    if (session.mode === 'dialogue' && session.dialogue) {
      if (session.cutsceneFlash) {
        drawModernInset(ctx, 100, 54, 280, 128, session.time);
        UI.drawGlitch(ctx, 0.45, session.time * 2);
      }
      if(session.dialogue.lines[0]?.speaker==='窗台上的小满')
        homeWindow(ctx,session.hours,session.uiTime,session.drawn('tail'));
      UI.drawDialogue(ctx, session.assets, session.dialogue, session.uiTime, session.input.touchMode, 'manual',clothingCuts(session.equipment?.kit));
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
      book:session.book,
      sel: session.pauseSel,
      mapVisible: session.mapVisible,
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
      balo: '「用铜币来换，童叟无欺！」',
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
