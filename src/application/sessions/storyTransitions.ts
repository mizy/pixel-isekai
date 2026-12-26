import { COLOR, TILE, W } from '../../data';
import { PrologueScene } from '../../scenes';
import { canEnterEpilogue, ST } from '../../story';
import * as UI from '../../ui';

import type { PlayState } from './state';

export function createStoryTransitions(
  session: Pick<
    PlayState,
    | 'resetRun'
    | 'activeSlot'
    | 'prologue'
    | 'prologueSeen'
    | 'prologueMode'
    | 'mode'
    | 'audio'
    | 'saveNow'
    | 'fadeIn'
    | 'hintBarT'
    | 'hours'
    | 'day'
    | 'glitchT'
    | 'addToast'
    | 'clockLabel'
    | 'finishPrologue'
    | 'input'
    | 'inDungeon'
    | 'leaveDungeon'
    | 'pauseConfirm'
    | 'clampPlayerToSpawn'
    | 'titleSel'
    | 'player'
    | 'world'
    | 'flags'
    | 'quest'
    | 'pressed'
    | 'endingSel'
    | 'enterEpilogue'
    | 'backToTitle'
  >,
) {
  function startNewGame(slot: number): void {
    session.resetRun();
    session.activeSlot = Math.max(0, Math.min(2, slot));
    session.prologue = PrologueScene();
    session.prologueSeen = false;
    session.prologueMode = 'none';
    session.mode = 'prologue';
    session.audio.unlock();
    session.audio.setMusic(false);
    session.saveNow();
  }

  function finishPrologue(skipped: boolean): void {
    session.prologue = null;
    session.prologueSeen = true;
    session.prologueMode = skipped ? 'skipped' : 'watched';
    session.mode = 'play';
    session.fadeIn = 1;
    session.hintBarT = 10;
    session.hours = 20;
    session.day = 1;
    session.glitchT = 0;
    session.audio.unlock();
    session.audio.setMusic(true);
    session.addToast(`欢迎来到晨星镇，异乡人（${session.clockLabel()}）`, COLOR.gold);
    session.addToast('先往西北走，到蓝顶的冒险者公会找米拉（小地图金色标记 / 金色箭头）', COLOR.text);
    session.addToast('你身上只有一件现代冲锋衣——没有剑、没有魔法、也没有金币', COLOR.textDim);
    session.audio.play('reset');
    session.saveNow();
  }

  function updatePrologue(dt: number): void {
    if (!session.prologue) {
      session.finishPrologue(false);
      return;
    }
    session.prologue.update(dt, session.input, (skipped) => session.finishPrologue(skipped));
  }

  function backToTitle(): void {
    // collectSave 已使用地牢出口坐标。写入成功前保留房间、战斗和确认框。
    if (!session.saveNow()) return;
    if (session.inDungeon) session.leaveDungeon();
    session.pauseConfirm = null;
    session.prologue = null;
    session.clampPlayerToSpawn();
    session.mode = 'title';
    session.titleSel = 0;
    session.audio.setMusic(false);
    session.audio.play('menu');
  }

  function clampPlayerToSpawn(): void {
    const tx = Math.floor(session.player.x / TILE);
    const tz = Math.floor(session.player.y / TILE);
    const kind = session.world.tileKindAt(tx, tz);
    if (
      session.world.circleBlocked(session.player.x, session.player.y, 5) ||
      kind === 'void' ||
      kind === 'water'
    ) {
      session.player.x = session.world.playerSpawn.x;
      session.player.y = session.world.playerSpawn.y;
    }
  }

  function enterEpilogue(): void {
    if (!canEnterEpilogue(session.quest.stage)) return;
    session.flags.epilogue = true;
    session.quest.stage = ST.EPILOGUE;
    session.mode = 'play';
    session.fadeIn = 1;
    session.hintBarT = 10;
    session.audio.play('quest');
    session.addToast('后日谈 · 你把这页继续养着（可自由占点、守夜、刷怪）', COLOR.gold);
    session.addToast('第一页收笔了，可画布还在长——未钉住的边角夜里仍会起毛。', COLOR.cyan);
    session.addToast('镇民们说起明天时，好像多了点盼头。', COLOR.cyan);
    session.saveNow();
  }

  function updateEnding(): void {
    if (
      session.pressed('a') ||
      session.pressed('arrowleft') ||
      session.pressed('d') ||
      session.pressed('arrowright')
    ) {
      session.endingSel = session.endingSel === 0 ? 1 : 0;
      session.audio.play('menu');
    }
    let act: number | null = null;
    if (session.pressed('enter') || session.pressed('space') || session.pressed('e')) act = session.endingSel;
    if (session.pressed('escape')) act = 1;
    const click = session.input.takeClick();
    if (click) {
      const totalW = UI.ENDING_UI.btnW * 2 + UI.ENDING_UI.btnGap;
      const bx0 = W / 2 - totalW / 2;
      for (let i = 0; i < 2; i++) {
        const bx = bx0 + i * (UI.ENDING_UI.btnW + UI.ENDING_UI.btnGap);
        if (
          click.x >= bx &&
          click.x <= bx + UI.ENDING_UI.btnW &&
          click.y >= UI.ENDING_UI.btnY &&
          click.y <= UI.ENDING_UI.btnY + UI.ENDING_UI.btnH
        ) {
          act = i;
        }
      }
    }
    if (act === 0) session.enterEpilogue();
    else if (act === 1) session.backToTitle();
  }
  return {
    startNewGame,
    finishPrologue,
    updatePrologue,
    backToTitle,
    clampPlayerToSpawn,
    enterEpilogue,
    updateEnding,
  };
}
