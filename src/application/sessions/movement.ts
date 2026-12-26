import { COLOR, H, TILE, W, WORLD, type ActiveSkillId } from '../../data';
import { ST } from '../../story';
import { BOOTS_SPEED_BONUS, dirFromVec } from './rules';
import type { PlayState } from './state';

export function createMovement(
  session: Pick<
    PlayState,
    | 'quest'
    | 'player'
    | 'regionName'
    | 'addToast'
    | 'pendingSkill'
    | 'jump'
    | 'dash'
    | 'down'
    | 'input'
    | 'equipment'
    | 'stepBonus'
    | 'activeCollision'
    | 'mpRegenRate'
    | 'bannerT'
    | 'hintBarT'
    | 'pressed'
    | 'updateWorldAmbient'
    | 'hours'
    | 'day'
    | 'onNewDay'
    | 'tickPlayerTimers'
    | 'updateStrongholdEconomy'
    | 'updateTides'
    | 'tide'
    | 'toasts'
    | 'pendingIncome'
    | 'mode'
    | 'audio'
    | 'saveNow'
    | 'pauseSel'
    | 'pauseConfirm'
    | 'drinkPotion'
    | 'findInteractable'
    | 'interact'
    | 'updateCombat'
    | 'handleCombatInputs'
    | 'movePlayer'
    | 'guardWorldEdge'
    | 'updateExploration'
    | 'updateNpcs'
    | 'updateMonsters'
    | 'updatePickups'
    | 'updateProjectiles'
    | 'interactables'
    | 'burst'
    | 'debugCamPos'
    | 'cam'
    | 'dungeon'
    | 'inDungeon'
    | 'resetScene'
    | 'dungeonExitPrompt'
    | 'exitDungeon'
    | 'updateDungeonMonsters'
  >,
) {
  /** 未登记的新人靠近世界边缘时，卫兵·罗兰会拦住并提醒先去找米拉（不是硬性空气墙） */
  function guardWorldEdge(): void {
    if (session.quest.stage !== ST.WAKE) return;
    const p = session.player;
    const margin = 7.2 * TILE;
    const nearEdge =
      p.x < margin ||
      p.y < margin ||
      p.x > WORLD - margin ||
      p.y > WORLD - margin ||
      session.regionName() === '世界边缘';
    if (!nearEdge) return;
    p.x = Math.max(margin, Math.min(WORLD - margin, p.x));
    p.y = Math.max(margin, Math.min(WORLD - margin, p.y));
    session.addToast(
      '卫兵·罗兰拦住你：「世界边缘不是新人该去的——先去西北边蓝顶的公会找米拉登记！」',
      COLOR.gold,
    );
    session.addToast('你退了回来。……这地方连边缘都像没画完。', COLOR.textDim);
  }

  function movePlayer(dt: number): void {
    const p = session.player;
    if (session.pendingSkill || session.jump || session.dash) {
      p.moving = false;
      return;
    }
    let mx = 0;
    let my = 0;
    if (session.down('w') || session.down('arrowup')) my -= 1;
    if (session.down('s') || session.down('arrowdown')) my += 1;
    if (session.down('a') || session.down('arrowleft')) mx -= 1;
    if (session.down('d') || session.down('arrowright')) mx += 1;
    const axis = session.input.axis();
    if (axis.mag > 0) {
      mx = axis.x;
      my = axis.y;
    }
    p.moving = mx !== 0 || my !== 0;
    if (!p.moving) return;
    const len = Math.hypot(mx, my);
    const analog = Math.min(1, len);
    mx /= len;
    my /= len;
    const sprint = session.down('shift') || session.input.isSprinting();
    const boots = session.equipment.boots ? BOOTS_SPEED_BONUS : 0;
    let speed = (sprint ? 116 : 74) * (1 + boots + session.stepBonus()) * analog;
    if (p.attackT > 0) speed *= 0.55;
    const x0 = p.x,
      y0 = p.y;
    session.activeCollision().moveWithCollision(p, mx * speed * dt, my * speed * dt, 5);
    const distance = Math.hypot(p.x - x0, p.y - y0);
    p.moving = distance > 0.001;
    p.animT += distance / 26;
    p.dir = dirFromVec(mx, my);
  }

  function tickPlayerTimers(dt: number): void {
    const p = session.player;
    p.invulnT = Math.max(0, p.invulnT - dt);
    p.attackCd = Math.max(0, p.attackCd - dt);
    for (const id of Object.keys(p.skillCd) as ActiveSkillId[]) {
      p.skillCd[id] = Math.max(0, (p.skillCd[id] ?? 0) - dt);
    }
    p.rewriteCd = p.skillCd.rewrite;
    p.castCd = p.skillCd.fire;
    p.barrierT = Math.max(0, p.barrierT - dt);
    if (p.attackT > 0) {
      p.attackT = Math.max(0, p.attackT - dt);
      if (p.attackT <= 0) p.attackHitDone = true;
    }
    p.castT = Math.max(0, p.castT - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.flashT = Math.max(0, p.flashT - dt);
    p.recoverT = Math.max(0, p.recoverT - dt);
    if (p.comboT > 0) {
      p.comboT = Math.max(0, p.comboT - dt);
      if (p.comboT <= 0) p.comboNext = 0;
    }
    if (p.starlightT > 0) {
      p.starlightT = Math.max(0, p.starlightT - dt);
      if (p.starlightT <= 0) p.starlightCharges = 0;
    }
    p.mp = Math.min(p.maxMp, p.mp + dt * session.mpRegenRate());
    if (session.bannerT > 0) session.bannerT = Math.max(0, session.bannerT - dt);
    session.hintBarT = Math.max(0, session.hintBarT - dt);
    const anyKey =
      session.pressed('j') ||
      session.pressed('k') ||
      session.pressed('l') ||
      session.pressed('u') ||
      session.pressed('e') ||
      session.pressed('space') ||
      session.pressed('h') ||
      session.pressed('b') ||
      session.pressed('tab') ||
      session.pressed('escape') ||
      session.pressed('p') ||
      session.down('w') ||
      session.down('s') ||
      session.down('a') ||
      session.down('d') ||
      session.down('arrowup') ||
      session.down('arrowdown') ||
      session.down('arrowleft') ||
      session.down('arrowright') ||
      session.down('shift');
    if (anyKey) session.hintBarT = 4;
  }

  function updatePlay(dt: number): void {
    session.updateWorldAmbient(dt);
    // 丢弃探索态里的画布点击，避免之后打开对话/交易时被误当成一次点击
    session.input.takeClick();
    // L6：14 秒 / 游戏小时（约 5.6 分钟一天）；跨过 24:00 进入下一天
    session.hours += dt / 14;
    if (session.hours >= 24) {
      session.hours -= 24;
      session.day++;
      session.onNewDay();
    }
    session.tickPlayerTimers(dt);
    session.updateStrongholdEconomy();
    session.updateTides(dt);
    // 先判定本帧是否开战。结算后逐条展示，合并同一据点相同的实际收益。
    if (
      !session.tide.active &&
      session.bannerT <= 0 &&
      !session.toasts.length &&
      session.pendingIncome.length
    ) {
      const { name, gained, count } = session.pendingIncome.shift()!;
      const detail = count > 1 ? ` ${count} 次\n每次 ${gained}` : `\n${gained}`;
      session.addToast(`${name} · 据点产出${detail}`, '#b9b2ff');
    }

    // 按键：面板 / 暂停 / 药水
    if (session.pressed('b') || session.pressed('tab')) {
      session.mode = 'panel';
      session.audio.play('menu');
      return;
    }
    if (session.pressed('escape') || session.pressed('p')) {
      session.saveNow();
      session.mode = 'pause';
      session.pauseSel = 0;
      session.pauseConfirm = null;
      session.audio.play('menu');
      return;
    }
    if (session.pressed('h')) session.drinkPotion();

    // 交互
    if (session.pressed('e') || session.pressed('space')) {
      const target = session.findInteractable();
      if (target) {
        session.interact(target);
        if (session.mode !== 'play') return;
      }
    }
    session.updateCombat(dt);
    session.handleCombatInputs();
    session.movePlayer(dt);
    session.guardWorldEdge();
    session.updateExploration(dt);
    // 未置办齐行头就出镇：反复提醒回去补齐（不拦路，但与 J/K 拦截一致）
    if (
      (session.quest.stage === ST.GEAR || session.quest.stage === ST.REPORT) &&
      session.regionName() !== '晨星镇' &&
      session.regionName() !== '世界边缘'
    ) {
      session.addToast(
        '还没置办齐行头——回晨星镇找格伦（短剑）/莉莉（旧冒险装）/露娜（火球）补齐，米拉才给清剿委托。',
        COLOR.gold,
      );
    }

    session.updateNpcs(dt);
    session.updateMonsters(dt);
    session.updatePickups(dt);
    session.updateProjectiles(dt);

    // 月光草刷新
    for (const it of session.interactables) {
      if (it.kind === 'herb' && !it.herbActive) {
        it.herbTimer = (it.herbTimer ?? 0) - dt;
        if ((it.herbTimer ?? 0) <= 0) {
          it.herbActive = true;
          session.burst(it.x, it.y - 4, '#b8ffd0', 6);
        }
      }
    }

    // 相机
    const p = session.player;
    const targetCamX = session.debugCamPos
      ? session.debugCamPos.x
      : Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    const targetCamY = session.debugCamPos
      ? session.debugCamPos.y
      : Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    if (session.debugCamPos) {
      session.cam.x = targetCamX;
      session.cam.y = targetCamY;
    } else {
      const k = 1 - Math.exp(-dt * 8);
      session.cam.x += (targetCamX - session.cam.x) * k;
      session.cam.y += (targetCamY - session.cam.y) * k;
    }
  }

  function updateDungeonPlay(dt: number): void {
    if (!session.dungeon) {
      session.inDungeon = false;
      session.resetScene();
      session.mode = 'play';
      return;
    }
    session.updateWorldAmbient(dt);
    session.input.takeClick();
    session.tickPlayerTimers(dt);

    if (session.pressed('b') || session.pressed('tab')) {
      session.mode = 'panel';
      session.audio.play('menu');
      return;
    }
    if (session.pressed('escape') || session.pressed('p')) {
      session.saveNow();
      session.mode = 'pause';
      session.pauseSel = 0;
      session.pauseConfirm = null;
      session.audio.play('menu');
      return;
    }
    if (session.pressed('h')) session.drinkPotion();

    if ((session.pressed('e') || session.pressed('space')) && session.dungeonExitPrompt()) {
      session.exitDungeon(true);
      return;
    }
    session.updateCombat(dt);
    session.handleCombatInputs();
    session.movePlayer(dt);
    session.updateDungeonMonsters(dt);
    session.updatePickups(dt);
    session.updateProjectiles(dt);

    const d = session.dungeon.data;
    const p = session.player;
    const maxX = Math.max(0, d.width - W);
    const maxY = Math.max(0, d.height - H);
    const k = 1 - Math.exp(-dt * 8);
    session.cam.x += (Math.max(0, Math.min(maxX, p.x - W / 2)) - session.cam.x) * k;
    session.cam.y += (Math.max(0, Math.min(maxY, p.y - H / 2)) - session.cam.y) * k;
  }

  function dungeonExitPrompt(): boolean {
    if (!session.dungeon) return false;
    return (
      Math.hypot(
        session.player.x - session.dungeon.data.exit.x,
        session.player.y - session.dungeon.data.exit.y,
      ) < 26
    );
  }
  return { guardWorldEdge, movePlayer, tickPlayerTimers, updatePlay, updateDungeonPlay, dungeonExitPrompt };
}
