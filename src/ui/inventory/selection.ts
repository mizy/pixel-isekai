import type { PanelInput } from '../components/input';
import { equipmentIntents, type EquipmentIntent } from '../equipment/selection';
import { INV_UI as A } from './view';

type Tab = 0 | 1 | 2 | 3;
export type InventoryFocus = Readonly<{ tab: Tab; index: number; skills: number; hasScroll: boolean }>;
export type InventoryIntent = EquipmentIntent
  | { kind: 'close' | 'read' | 'upgrade' }
  | { kind: 'tab'; tab: Tab; index: number }
  | { kind: 'slot'; slot: number };

function inventoryClick(
  { tab, index, skills, hasScroll }: InventoryFocus,
  input: PanelInput,
): InventoryIntent[] {
  const click = input.click;
  if (!click) return [];
  const hit = (x: number, y: number, w: number, h: number) =>
    click.x >= x && click.x <= x + w && click.y >= y && click.y <= y + h;
  if (!hit(A.px, A.py, A.pw, A.ph) || hit(A.px + A.pw - 82, A.py, 72, 26)) return [{ kind: 'close' }];
  for (let i = 0; i < A.tabCount; i++) {
    if (hit(A.tabX + i * A.tabStep, A.tabY, A.tabW, A.tabH))
      return [{ kind: 'tab', tab: i as Tab, index: 0 }];
  }
  if (tab === 1) {
    for (let i = 0; i < skills; i++) {
      if (hit(A.cx, A.cy + i * A.skillStep, A.skillListW, A.skillH))
        return [{ kind: 'focus', index: i, sound: true }];
    }
    for (let i = 0; i < 3; i++) {
      if (hit(A.detailX + i * A.slotBtnStep, A.slotBtnY, A.slotBtnW, A.slotBtnH))
        return [{ kind: 'slot', slot: i }];
    }
    if (hit(A.detailX, A.upgradeBtnY, A.upgradeBtnW, A.upgradeBtnH)) return [{ kind: 'upgrade' }];
  }
  if (tab === 2) return equipmentIntents(index, input);
  if (tab === 0 && hasScroll && hit(A.cx, 218, A.cw, 24)) return [{ kind: 'read' }];
  return [];
}

/** 点击独占本帧。键盘按原顺序处理槽位、切页、移动与激活，允许同帧组合。 */
export function inventoryIntents(view: InventoryFocus, input: PanelInput): readonly InventoryIntent[] {
  if (input.click) return inventoryClick(view, input);
  const { pressed } = input;
  if (pressed('b') || pressed('tab') || pressed('escape')) return [{ kind: 'close' }];
  const intents: InventoryIntent[] = [];
  let { tab, index } = view;
  if (tab === 1) {
    for (let i = 0; i < 3; i++) {
      if (pressed(String(i + 1))) intents.push({ kind: 'slot', slot: i });
    }
  } else {
    for (let i = 0; i < A.tabCount; i++) {
      if (!pressed(String(i + 1))) continue;
      tab = i as Tab;
      if (i !== 0) index = 0;
      intents.push({ kind: 'tab', tab, index });
    }
  }
  if (pressed('q') || pressed('arrowleft')) {
    tab = ((tab + 3) % 4) as Tab;
    index = 0;
    intents.push({ kind: 'tab', tab, index });
  }
  if (pressed('e') || pressed('arrowright')) {
    tab = ((tab + 1) % 4) as Tab;
    index = 0;
    intents.push({ kind: 'tab', tab, index });
  }
  if (tab === 1 && view.skills > 0) {
    if (pressed('w') || pressed('arrowup')) {
      index = (index + view.skills - 1) % view.skills;
      intents.push({ kind: 'focus', index, sound: true });
    }
    if (pressed('s') || pressed('arrowdown')) {
      index = (index + 1) % view.skills;
      intents.push({ kind: 'focus', index, sound: true });
    }
    if (pressed('enter') || pressed('space')) intents.push({ kind: 'upgrade' });
  }
  if (tab === 2) intents.push(...equipmentIntents(index, input));
  if (pressed('r') && tab === 0 && view.hasScroll) intents.push({ kind: 'read' });
  return intents;
}
