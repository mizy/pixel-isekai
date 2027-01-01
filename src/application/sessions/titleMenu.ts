import { sessionPort } from './ports';
import { COLOR } from '../../data';
import { capturedCount, formatPlayTime, SLOT_COUNT, summarizeSave } from '../../saves';
import type { SlotsView, TitleMenuView } from '../../ui';
import { titleMenu, titleKeys, titleNavigation, slotNavigation, slotAction } from '../../scenes';

export const titleMenuPort = sessionPort(
  ['slots', 'saveImport', 'focus', 'audio', 'input', 'addToast', 'clockLabel', 'titleSel',
    'buildTitleMenu', 'slotSel', 'slotOccupied', 'startNewGame', 'loadSlot', 'pressed',
    'confirmSlots', 'exportSlot', 'triggerImport', 'mainSlotAction', 'openSlots'],
  ['hintBarT', 'mode', 'fadeIn', 'slotMode', 'slotConfirm', 'slotMsg'],
);

export function createTitleMenu(
  session: ReturnType<typeof titleMenuPort>,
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
    session.addToast('你身上只有一件现代冲锋衣——没有剑、没有魔法、也没有铜币', COLOR.textDim);
  }

  /** 由 main.ts 在首次按键/点击时调用，解锁 WebAudio（需用户手势） */
  function unlockAudio(): void {
    session.audio.unlock();
    if(session.mode==='title'||session.mode==='slots')session.audio.setMusic(true);
  }

  // ---------- 存档 / 槽位 / 序章 ----------
  function buildTitleMenu(): { view: TitleMenuView; latest: number | null } {
    const slots = session.slots.listSlots();
    return titleMenu(session.titleSel, slots.map((s) => s?.savedAt ?? null), (slot) => {
      const d = slots[slot]!;
      return `槽位 ${slot + 1} · 觉醒 Lv.${d.player.level} · 据点 ${capturedCount(d)}/4 · ${formatPlayTime(d.playTime)}`;
    });
  }

  function titleView(): TitleMenuView {
    return session.buildTitleMenu().view;
  }

  function openSlots(mode: 'new' | 'manage'): void {
    session.saveImport?.cancel();
    session.slotMode = mode;
    session.focus.select('slots', 0);
    session.slotConfirm = null;
    session.slotMsg = '';
    session.mode = 'slots';
    session.audio.play('menu');
  }

  function slotsView(): SlotsView {
    return {
      mode: session.slotMode,
      slots: Array.from({ length: SLOT_COUNT }, (_, index) => {
        const slot = session.slots.inspectSlot(index);
        if (slot.kind === 'unreadable') return { summary: '无法读取 · 覆盖前请检查存档' };
        return { summary: slot.kind === 'readable' ? summarizeSave(slot.data) : null };
      }),
      sel: session.slotSel,
      confirm: session.slotConfirm,
      msg: session.slotMsg,
      touch: session.input.touchMode,
    };
  }

  function slotOccupied(slot: number): boolean {
    return session.slots.inspectSlot(slot).kind !== 'empty';
  }

  function mainSlotAction(slot: number): void {
    applySlot(slot, false);
  }

  function applySlot(slot: number, remove: boolean): void {
    session.saveImport?.cancel();
    const action = slotAction(session.slotMode, slot, session.slotOccupied(slot), remove);
    if (action.kind === 'ignore') return;
    if (action.kind === 'start') return session.startNewGame(slot);
    if (action.kind === 'load') {
      session.loadSlot(slot);
      return;
    }
    if (action.kind === 'message') {
      session.slotMsg = action.text;
      if (remove) return;
    } else {
      session.slotConfirm = { kind: action.kind, slot, sel: 0 };
    }
    session.audio.play('menu');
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
      if (session.saveImport?.active() === false) return;
      session.slots.deleteSlot(c.slot);
      session.slotMsg = `已删除槽位 ${c.slot + 1}`;
      session.audio.play('menu');
    } else {
      session.audio.play('quest');
      session.startNewGame(c.slot);
    }
  }

  function updateSlots(): void {
    const click = session.input.takeClick();
    const steps = slotNavigation(
      session.slotMode, session.slotSel, session.slotConfirm?.sel ?? null, (key) => session.pressed(key), click,
    );
    for (const step of steps) {
      if ('slot' in step) {
        if (step.slot !== session.slotSel) session.saveImport?.cancel();
        session.focus.select('slots', step.slot);
      }
      switch (step.kind) {
        case 'back':
          session.mode = 'title';
          session.focus.select('title', 0);
          session.audio.play('menu');
          break;
        case 'toggle':
          if (session.slotConfirm) session.slotConfirm.sel = session.slotConfirm.sel === 0 ? 1 : 0;
          session.audio.play('menu');
          break;
        case 'select': session.audio.play('menu'); break;
        case 'confirm': session.confirmSlots(step.ok); break;
        case 'activate': session.mainSlotAction(step.slot); break;
        case 'delete': applySlot(step.slot, true); break;
        case 'export': session.exportSlot(step.slot); break;
        case 'import': session.triggerImport(step.slot); break;
      }
    }
  }

  function updateTitle(): void {
    const menu = session.buildTitleMenu();
    const keys = titleKeys((key) => session.pressed(key));
    const next = titleNavigation(menu, keys, session.input.takeClick());
    session.focus.select('title', next.selection);
    for (let i = 0; i < next.moves; i++) session.audio.play('menu');
    if (next.action === null) return;
    session.audio.unlock();
    session.audio.play('menu');
    if (typeof next.action === 'number') session.loadSlot(next.action);
    else session.openSlots(next.action);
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
