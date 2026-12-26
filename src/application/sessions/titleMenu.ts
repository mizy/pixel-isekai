import { COLOR, H, W } from '../../data';
import { capturedCount, deleteSlot, formatPlayTime, listSlots, readSlot, summarizeSave } from '../../saves';
import type { SlotsView, TitleMenuView } from '../../ui';
import * as UI from '../../ui';
import type { PlayState } from './state';

export function createTitleMenu(
  session: Pick<
    PlayState,
    | 'input'
    | 'mode'
    | 'fadeIn'
    | 'hintBarT'
    | 'audio'
    | 'addToast'
    | 'clockLabel'
    | 'titleSel'
    | 'buildTitleMenu'
    | 'slotMode'
    | 'slotSel'
    | 'slotConfirm'
    | 'slotMsg'
    | 'slotOccupied'
    | 'startNewGame'
    | 'loadSlot'
    | 'pressed'
    | 'confirmSlots'
    | 'exportSlot'
    | 'triggerImport'
    | 'mainSlotAction'
    | 'openSlots'
  >,
) {
  // ---------- 外部入口 ----------
  /** 调试/继续：直接进入已加载的一轮（不重置进度） */
  function startRun(): void {
    session.mode = 'play';
    session.fadeIn = 1;
    session.hintBarT = 10;
    session.audio.unlock();
    session.audio.setMusic(true);
    session.addToast(`欢迎来到晨星镇，异乡人（${session.clockLabel()}）`, COLOR.gold);
    session.addToast('先往西北走，到蓝顶的冒险者公会找米拉（小地图金色标记 / 金色箭头）', COLOR.text);
    session.addToast('你身上只有一件现代冲锋衣——没有剑、没有魔法、也没有金币', COLOR.textDim);
  }

  /** 由 main.ts 在首次按键/点击时调用，解锁 WebAudio（需用户手势） */
  function unlockAudio(): void {
    session.audio.unlock();
  }

  // ---------- 存档 / 槽位 / 序章 ----------
  function buildTitleMenu(): { view: TitleMenuView; latest: number | null } {
    const slots = listSlots();
    let latest: number | null = null;
    let bestT = -1;
    slots.forEach((s, i) => {
      if (s && s.savedAt > bestT) {
        bestT = s.savedAt;
        latest = i;
      }
    });
    const items: TitleMenuView['items'][number][] = [];
    if (latest !== null) {
      const d = slots[latest]!;
      items.push({
        label: '继续游戏',
        sub: `槽位 ${latest + 1} · 觉醒 Lv.${d.player.level} · 据点 ${capturedCount(d)}/4 · ${formatPlayTime(d.playTime)}`,
      });
    }
    items.push({ label: '新游戏', sub: '从第一幕 · 现代《没画完的稿》开始' });
    items.push({ label: '存档管理', sub: '读取 / 删除（二次确认）/ 导出与导入 JSON' });
    return { view: { sel: Math.min(session.titleSel, items.length - 1), items }, latest };
  }

  function titleView(): TitleMenuView {
    return session.buildTitleMenu().view;
  }

  function openSlots(mode: 'new' | 'manage'): void {
    session.slotMode = mode;
    session.slotSel = 0;
    session.slotConfirm = null;
    session.slotMsg = '';
    session.mode = 'slots';
    session.audio.play('menu');
  }

  function slotsView(): SlotsView {
    const slots = listSlots();
    return {
      mode: session.slotMode,
      slots: slots.map((s) => ({ summary: s ? summarizeSave(s) : null })),
      sel: session.slotSel,
      confirm: session.slotConfirm,
      msg: session.slotMsg,
      touch: session.input.touchMode,
    };
  }

  function slotOccupied(slot: number): boolean {
    return readSlot(slot) !== null;
  }

  function mainSlotAction(slot: number): void {
    const occupied = session.slotOccupied(slot);
    if (session.slotMode === 'new') {
      if (occupied) {
        session.slotConfirm = { kind: 'overwrite', slot, sel: 0 };
        session.audio.play('menu');
      } else {
        session.startNewGame(slot);
      }
      return;
    }
    if (occupied) {
      session.loadSlot(slot);
    } else {
      session.slotMsg = `槽位 ${slot + 1} 为空`;
      session.audio.play('menu');
    }
  }

  function confirmSlots(ok: boolean): void {
    const c = session.slotConfirm;
    if (!c) return;
    session.slotConfirm = null;
    if (!ok) {
      session.audio.play('menu');
      return;
    }
    if (c.kind === 'delete') {
      deleteSlot(c.slot);
      session.slotMsg = `已删除槽位 ${c.slot + 1}`;
      session.audio.play('menu');
    } else {
      session.audio.play('quest');
      session.startNewGame(c.slot);
    }
  }

  function updateSlots(): void {
    const click = session.input.takeClick();
    // 二次确认
    if (session.slotConfirm) {
      if (session.pressed('escape')) {
        session.confirmSlots(false);
        return;
      }
      if (
        session.pressed('a') ||
        session.pressed('arrowleft') ||
        session.pressed('d') ||
        session.pressed('arrowright') ||
        session.pressed('w') ||
        session.pressed('s') ||
        session.pressed('arrowup') ||
        session.pressed('arrowdown')
      ) {
        session.slotConfirm.sel = session.slotConfirm.sel === 0 ? 1 : 0;
        session.audio.play('menu');
        return;
      }
      if (click) {
        const x0 = W / 2 - UI.SLOTS_UI.confirmW / 2;
        const y0 = H / 2 - UI.SLOTS_UI.confirmH / 2;
        for (let i = 0; i < 2; i++) {
          const bx = x0 + UI.SLOTS_UI.confirmBtnX + i * (UI.SLOTS_UI.confirmBtnW + UI.SLOTS_UI.confirmBtnGap);
          const by = y0 + UI.SLOTS_UI.confirmBtnY;
          if (
            click.x >= bx &&
            click.x <= bx + UI.SLOTS_UI.confirmBtnW &&
            click.y >= by &&
            click.y <= by + UI.SLOTS_UI.confirmBtnH
          ) {
            session.confirmSlots(i === 1);
            return;
          }
        }
        session.confirmSlots(false);
        return;
      }
      if (session.pressed('enter') || session.pressed('space')) {
        session.confirmSlots(session.slotConfirm.sel === 1);
      }
      return;
    }
    if (session.pressed('escape')) {
      session.mode = 'title';
      session.titleSel = 0;
      session.audio.play('menu');
      return;
    }
    if (session.pressed('w') || session.pressed('arrowup')) {
      session.slotSel = (session.slotSel + 2) % 3;
      session.audio.play('menu');
    }
    if (session.pressed('s') || session.pressed('arrowdown')) {
      session.slotSel = (session.slotSel + 1) % 3;
      session.audio.play('menu');
    }
    if (session.pressed('d') || session.pressed('delete') || session.pressed('backspace')) {
      if (session.slotMode === 'manage' && session.slotOccupied(session.slotSel)) {
        session.slotConfirm = { kind: 'delete', slot: session.slotSel, sel: 0 };
        session.audio.play('menu');
      } else if (session.slotMode === 'manage') {
        session.slotMsg = `槽位 ${session.slotSel + 1} 为空，无需删除`;
      }
    }
    if (session.pressed('e') && session.slotMode === 'manage') session.exportSlot(session.slotSel);
    if (session.pressed('i') && session.slotMode === 'manage') session.triggerImport(session.slotSel);
    if (session.pressed('enter') || session.pressed('space')) {
      session.mainSlotAction(session.slotSel);
      return;
    }
    if (click) {
      const S = UI.SLOTS_UI;
      for (let i = 0; i < 3; i++) {
        const cy = S.cardY0 + i * S.cardStep;
        if (
          click.x >= S.mainBtnX &&
          click.x <= S.mainBtnX + S.mainBtnW &&
          click.y >= cy + S.btnOffY &&
          click.y <= cy + S.btnOffY + S.btnH
        ) {
          session.slotSel = i;
          session.mainSlotAction(i);
          return;
        }
        if (
          session.slotMode === 'manage' &&
          click.x >= S.delBtnX &&
          click.x <= S.delBtnX + S.delBtnW &&
          click.y >= cy + S.btnOffY &&
          click.y <= cy + S.btnOffY + S.btnH
        ) {
          session.slotSel = i;
          if (session.slotOccupied(i)) {
            session.slotConfirm = { kind: 'delete', slot: i, sel: 0 };
            session.audio.play('menu');
          } else {
            session.slotMsg = `槽位 ${i + 1} 为空，无需删除`;
          }
          return;
        }
        if (click.x >= S.cardX && click.x <= S.cardX + S.cardW && click.y >= cy && click.y <= cy + S.cardH) {
          session.slotSel = i;
          session.audio.play('menu');
          return;
        }
      }
      for (let i = 0; i < 3; i++) {
        const bx = S.footX[i]!;
        if (click.x >= bx && click.x <= bx + S.footW && click.y >= S.footY && click.y <= S.footY + S.footH) {
          if (i === 2) {
            session.mode = 'title';
            session.titleSel = 0;
            session.audio.play('menu');
          } else if (session.slotMode === 'manage') {
            if (i === 0) session.exportSlot(session.slotSel);
            else session.triggerImport(session.slotSel);
          }
          return;
        }
      }
    }
  }

  function updateTitle(): void {
    const menu = session.buildTitleMenu();
    const n = menu.view.items.length;
    session.titleSel = Math.max(0, Math.min(n - 1, session.titleSel));
    if (session.pressed('w') || session.pressed('arrowup')) {
      session.titleSel = (session.titleSel + n - 1) % n;
      session.audio.play('menu');
    }
    if (session.pressed('s') || session.pressed('arrowdown')) {
      session.titleSel = (session.titleSel + 1) % n;
      session.audio.play('menu');
    }
    let activate = session.pressed('enter') || session.pressed('space');
    const click = session.input.takeClick();
    if (click) {
      for (let i = 0; i < n; i++) {
        const y = UI.TITLE_UI.y + i * (UI.TITLE_UI.h + UI.TITLE_UI.gap);
        if (
          click.x >= UI.TITLE_UI.x &&
          click.x <= UI.TITLE_UI.x + UI.TITLE_UI.w &&
          click.y >= y &&
          click.y <= y + UI.TITLE_UI.h
        ) {
          session.titleSel = i;
          activate = true;
        }
      }
    }
    if (!activate) return;
    session.audio.unlock();
    session.audio.play('menu');
    const label = menu.view.items[session.titleSel]?.label;
    if (label === '继续游戏' && menu.latest !== null) {
      session.loadSlot(menu.latest);
    } else if (label === '新游戏') {
      session.openSlots('new');
    } else if (label === '存档管理') {
      session.openSlots('manage');
    }
  }
  return {
    startRun,
    unlockAudio,
    buildTitleMenu,
    titleView,
    openSlots,
    slotsView,
    slotOccupied,
    mainSlotAction,
    confirmSlots,
    updateSlots,
    updateTitle,
  };
}
