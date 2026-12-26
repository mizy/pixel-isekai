import { COLOR, TILE } from '../../data';
import { endingButton, endingKeys, PrologueScene } from '../../scenes';
import { beginPrologue, completePrologue, decideEnding, type PrologueProgress } from '../../story';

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
    | 'worldClock'
    | 'glitchT'
    | 'addToast'
    | 'clockLabel'
    | 'finishPrologue'
    | 'input'
    | 'inDungeon'
    | 'leaveDungeon'
    | 'pauseConfirm'
    | 'clampPlayerToSpawn'
    | 'focus'
    | 'titleSel'
    | 'player'
    | 'motion'
    | 'world'
    | 'story'
    | 'quests'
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
    applyPrologue(beginPrologue());
    session.audio.unlock();
    session.audio.setMusic(false);
    session.saveNow();
  }

  function applyPrologue(progress: PrologueProgress) {
    session.prologueSeen = progress.prologueSeen;
    session.prologueMode = progress.prologueMode;
    session.mode = progress.mode;
  }

  function finishPrologue(skipped: boolean): void {
    const progress = completePrologue(skipped);
    session.prologue = null;
    applyPrologue(progress);
    session.fadeIn = 1;
    session.hintBarT = 10;
    session.worldClock.set(progress.day, progress.hours);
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
    session.focus.select('title', 0);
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
      session.motion.relocate(session.world.playerSpawn);
    }
  }

  function enterEpilogue(): void {
    const next = session.quests.enterEpilogue();
    if (!next) return;
    session.story.enterEpilogue();
    session.mode = next.mode;
    session.fadeIn = 1;
    session.hintBarT = 10;
    session.audio.play('quest');
    session.addToast('后日谈 · 你把这页继续养着（可自由占点、守夜、刷怪）', COLOR.gold);
    session.addToast('第一页收笔了，可画布还在长——未钉住的边角夜里仍会起毛。', COLOR.cyan);
    session.addToast('镇民们说起明天时，好像多了点盼头。', COLOR.cyan);
    session.saveNow();
  }

  function updateEnding(): void {
    const decision = decideEnding(session.endingSel, {
      ...endingKeys((key) => session.pressed(key)),
      clicked: endingButton(session.input.takeClick()),
    });
    if (decision.selection !== session.endingSel) {
      session.focus.select('ending', decision.selection);
      session.audio.play('menu');
    }
    if (decision.action === 'epilogue') session.enterEpilogue();
    else if (decision.action === 'title') session.backToTitle();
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
