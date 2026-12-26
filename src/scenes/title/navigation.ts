import { H, W } from '../../data';
import { SLOTS_UI as S, TITLE_UI as T, type TitleMenuView } from '../../ui';

type Click = Readonly<{ x: number; y: number }> | null;
type Pressed = (key: string) => boolean;
type SlotMode = 'new' | 'manage';

export function titleMenu(
  selection: number,
  timestamps: readonly (number | null)[],
  summary: (slot: number) => string,
): Readonly<{ view: TitleMenuView; latest: number | null }> {
  let latest: number | null = null;
  let best = -1;
  for (const [slot, time] of timestamps.entries()) {
    if (time !== null && time > best) {
      best = time;
      latest = slot;
    }
  }
  const items: TitleMenuView['items'][number][] = [];
  if (latest !== null) items.push({ label: '继续游戏', sub: summary(latest) });
  items.push({ label: '新游戏', sub: '从第一幕 · 现代《没画完的稿》开始' });
  items.push({ label: '存档管理', sub: '读取 / 删除（二次确认）/ 导出与导入 JSON' });
  return { view: { sel: Math.min(selection, items.length - 1), items }, latest };
}

function inside(click: Click, x: number, y: number, w: number, h: number) {
  return click && click.x >= x && click.x <= x + w && click.y >= y && click.y <= y + h;
}

type Navigation =
  | Readonly<{ kind: 'select' | 'activate' | 'delete' | 'export' | 'import'; slot: number }>
  | Readonly<{ kind: 'back' | 'toggle' }>
  | Readonly<{ kind: 'confirm'; ok: boolean }>;

function directions(pressed: Pressed) {
  return {
    up: pressed('w') || pressed('arrowup'),
    down: pressed('s') || pressed('arrowdown'),
  } as const;
}

export function titleKeys(pressed: Pressed) {
  return { ...directions(pressed), activate: pressed('enter') || pressed('space') } as const;
}

function move(selection: number, count: number, keys: ReturnType<typeof directions>) {
  const steps: Navigation[] = [];
  if (keys.up) {
    selection = (selection + count - 1) % count;
    steps.push({ kind: 'select', slot: selection });
  }
  if (keys.down) {
    selection = (selection + 1) % count;
    steps.push({ kind: 'select', slot: selection });
  }
  return { selection, steps };
}

export function titleNavigation(
  menu: ReturnType<typeof titleMenu>, keys: ReturnType<typeof titleKeys>, click: Click,
) {
  const count = menu.view.items.length;
  const movement = move(Math.max(0, menu.view.sel), count, keys);
  let selection = movement.selection;
  let activate = keys.activate;
  for (let i = 0; i < count; i++) {
    if (inside(click, T.x, T.y + i * (T.h + T.gap), T.w, T.h)) {
      selection = i;
      activate = true;
    }
  }
  // 固定末两项为新游戏、存档管理，继续游戏仅在有存档时出现。
  const action = selection === count - 1 ? 'manage' : selection === count - 2 ? 'new' : menu.latest;
  return { selection, moves: movement.steps.length, action: activate ? action : null } as const;
}

function confirmation(sel: number, pressed: Pressed, click: Click): readonly Navigation[] {
  if (pressed('escape')) return [{ kind: 'confirm', ok: false }];
  if (['a', 'arrowleft', 'd', 'arrowright', 'w', 's', 'arrowup', 'arrowdown'].some((key) => pressed(key)))
    return [{ kind: 'toggle' }];
  if (click) {
    // 确认框外的点击也取消，只接受右侧按钮。
    const x = (W - S.confirmW) / 2 + S.confirmBtnX + S.confirmBtnW + S.confirmBtnGap;
    const y = (H - S.confirmH) / 2 + S.confirmBtnY;
    return [{ kind: 'confirm', ok: !!inside(click, x, y, S.confirmBtnW, S.confirmBtnH) }];
  }
  return pressed('enter') || pressed('space') ? [{ kind: 'confirm', ok: sel === 1 }] : [];
}

export function slotNavigation(
  mode: SlotMode, selection: number, confirmSel: number | null, pressed: Pressed, click: Click,
): readonly Navigation[] {
  if (confirmSel !== null) return confirmation(confirmSel, pressed, click);
  if (pressed('escape')) return [{ kind: 'back' }];
  const { steps, selection: slot } = move(selection, 3, directions(pressed));
  if ((pressed('d') || pressed('delete') || pressed('backspace')) && mode === 'manage')
    steps.push({ kind: 'delete', slot });
  if (pressed('e') && mode === 'manage') steps.push({ kind: 'export', slot });
  if (pressed('i') && mode === 'manage') steps.push({ kind: 'import', slot });
  if (pressed('enter') || pressed('space')) return [...steps, { kind: 'activate', slot }];
  if (!click) return steps;
  for (let i = 0; i < 3; i++) {
    const y = S.cardY0 + i * S.cardStep;
    if (inside(click, S.mainBtnX, y + S.btnOffY, S.mainBtnW, S.btnH))
      return [...steps, { kind: 'activate', slot: i }];
    if (mode === 'manage' && inside(click, S.delBtnX, y + S.btnOffY, S.delBtnW, S.btnH))
      return [...steps, { kind: 'delete', slot: i }];
    if (inside(click, S.cardX, y, S.cardW, S.cardH)) return [...steps, { kind: 'select', slot: i }];
  }
  const foot = S.footX.findIndex((x) => inside(click, x, S.footY, S.footW, S.footH));
  if (foot === 2) steps.push({ kind: 'back' });
  else if (mode === 'manage' && foot >= 0) steps.push({ kind: foot === 0 ? 'export' : 'import', slot });
  return steps;
}

export function slotAction(mode: SlotMode, slot: number, occupied: boolean, remove = false) {
  if (remove && mode !== 'manage') return { kind: 'ignore' } as const;
  if (remove) return occupied ? { kind: 'delete' } as const
    : { kind: 'message', text: `槽位 ${slot + 1} 为空，无需删除` } as const;
  if (mode === 'new') return { kind: occupied ? 'overwrite' : 'start' } as const;
  return occupied ? { kind: 'load' } as const : { kind: 'message', text: `槽位 ${slot + 1} 为空` } as const;
}
