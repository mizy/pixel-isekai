import {paintSpeech} from '../overworld/speech';
import {paintChapter} from '../../animation';
import {chapterCast} from '../overworld/chapterPainting';
import { drawDungeonLevel } from './level';
import { dungeonHud } from './hud';
import { clothingCuts, H, W } from '../../data';
import * as UI from '../../ui';
import { drawDungeonDeadOverlay, drawDungeonHud } from '../../ui';
import type { Presentation } from '../overworld/presentation';

export function createDungeonPainting(
  session: Pick<
    Presentation,
    | 'dungeon' | 'defense' | 'jump' | 'pendingSkill' | 'dash' | 'suppressImpacts'
    | 'motionTime'
    | 'exits'
    | 'worldTransform'
    | 'viewX'
    | 'viewY'
    | 'portrait'
    | 'viewW'
    | 'viewH'
    | 'time'
    | 'player'
    | 'items'
    | 'heroPortrait'
    | 'equipment'
    | 'assets'
    | 'drawHeroSprite'
    | 'renderSlash'
    | 'renderLockOn'
    | 'renderPickups'
    | 'renderProjectiles'
    | 'renderParticles'
    | 'renderFloaters'
    | 'panelTransform'
    | 'glitchT'
    | 'mode'
    | 'undoReady'
    | 'canUseProp'
    | 'dungeonExitPrompt'
    | 'input'
    | 'hintBarT'
    | 'skillSlots'
    | 'skillCooldown'
    | 'activeSkillUnlocked'
    | 'weaponDef'
    | 'hudTransform'
    | 'screenH'
    | 'hudTop' | 'hudWidth'
    | 'toasts'
    | 'dialogue'
    | 'buildInventory'
    | 'renderPause'
    | 'deathT'
    | 'fadeIn'
  >,
) {
  // ---------- 地牢渲染 ----------
  function renderDungeon(ctx: CanvasRenderingContext2D, overlay = false): void {
    const d = session.dungeon;
    if (!d) {
      ctx.fillStyle = '#05060d';
      ctx.fillRect(0, 0, W, H);
      return;
    }
    session.worldTransform(d.data.width, d.data.height);
    const camX = session.viewX,
      camY = session.viewY;
    drawDungeonLevel(ctx, {
      camX, camY, viewW: session.viewW, viewH: session.viewH,
      portrait: session.portrait, time: session.time, overlay, hudOnly: overlay,
      width: d.data.width, height: d.data.height, staticCanvas: () => d.data.staticCanvas, lamps: d.data.lamps,
      player: session.player, boss: d.boss, monsters: d.monsters, exits: session.exits, motionTime: session.motionTime, sprites: session.assets.sprites,
    }, () => session.drawHeroSprite(ctx, camX, camY));
    if(d.data.width===512&&d.data.height===320)
      paintChapter(ctx,session.assets.actors,'dungeon_interior','down','dungeon_torches',session.time,256-camX,320-camY,.5);
    chapterCast(ctx,session,camX,camY);
    session.renderLockOn(ctx, camX, camY);
    session.renderFloaters(ctx, camX, camY);
    if(session.mode==='dialogue')paintSpeech(ctx,session,camX,camY,d.monsters.filter(m=>!m.dead)
      .map(m=>({id:m.kind,name:m.name,x:m.x,y:m.y})));
    session.panelTransform();
    if (session.glitchT > 0) UI.drawGlitch(ctx, Math.min(1, session.glitchT) * 0.9, session.time);

    if (session.mode === 'panel') {
      session.panelTransform();
      UI.drawInventoryPanel(ctx, session.assets, session.buildInventory(), session.time);
      if (session.fadeIn > 0) UI.drawFade(ctx, Math.min(1, session.fadeIn));
      return;
    }
    const hud = dungeonHud({
      player: session.player,
      enemy: d.boss,
      potions: session.items.potion,
      roomName: d.data.roomAt(session.player.x, session.player.y),
      playing: session.mode === 'play',
      touch: session.input.touchMode,
      undoReady: session.undoReady,
      canUseProp: session.canUseProp?.(),
      dungeonExitPrompt: () => session.dungeonExitPrompt(),
      hintBarT: session.hintBarT,
      skillSlots: session.skillSlots,
      skillCooldown: (id) => session.skillCooldown(id),
      activeSkillUnlocked: (id) => session.activeSkillUnlocked(id),
      weaponName: () => session.weaponDef()?.name,
    });
    session.hudTransform();
    drawDungeonHud(
      ctx,
      session.assets,
      { ...hud, portraitIndex: session.heroPortrait() },
      session.time,
      session.portrait ? session.screenH * 0.6 - session.hudTop : undefined,
      session.hudWidth,
    );
    if (!session.portrait) session.panelTransform();
    UI.drawHudNotices(ctx, session.assets, {
      scene: 'dungeon', boss: hud.boss, touch: hud.touch, prompt: hud.prompt, time: session.time,
      portrait: session.portrait ? { height: session.screenH, hudTop: session.hudTop } : undefined,
      hero: {
        x: session.portrait ? (session.player.x - camX) * W / session.viewW : session.player.x - camX - (session.viewW - W) / 2,
        y: session.portrait ? (session.player.y - camY) * session.screenH / session.viewH - session.hudTop
          : session.player.y - camY - (session.viewH - H) / 2,
      },
      toasts: session.toasts,
    });
    session.panelTransform();
    if (session.mode === 'dialogue' && session.dialogue)
      UI.drawDialogue(ctx, session.assets, session.dialogue, session.time, session.input.touchMode, 'manual',clothingCuts(session.equipment?.kit));
    if (session.mode === 'pause') session.renderPause(ctx);
    if (session.mode === 'help') UI.drawHelpOverlay(ctx, session.assets, session.input.touchMode);
    if (session.mode === 'dead') drawDungeonDeadOverlay(ctx, session.assets, session.deathT);
    if (session.fadeIn > 0) UI.drawFade(ctx, Math.min(1, session.fadeIn));
  }
  return { renderDungeon };
}
