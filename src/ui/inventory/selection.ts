import { kitClick } from '../equipment/kit';
import { canEquipShield, BRUSH_SKILLS, SPEAR_CAPACITY, type KitAction } from '../../data';
import type { PanelInput } from '../components/input';
import { equipmentIntents, type EquipmentIntent } from '../equipment/selection';
import { INV_UI as A, weaponPage, type InventoryView, type Rect } from './view';

type Tab = 0 | 1 | 2 | 3 | 4;
export type InventoryFocus = Readonly<{
  tab: Tab;
  index: number;
  skills: number;
  hasScroll: boolean;
  panel?: InventoryView;
}>;
export type InventoryIntent =
  | EquipmentIntent
  | {kind:'kitSelect';slot:number}
  | {kind:'brushTone';tone:import('../../data').BrushTone}
  | {kind:'kitWork';action:KitAction;confirm:boolean}
  | { kind: 'lockWeapon'; serial: number; locked: boolean }
  | { kind: 'removePreview' | 'removeConfirm'; serial: number }
  | { kind: 'bag' | 'filter'; index: number }
  | { kind: 'potion' | 'cancel' }
  | { kind: 'close' | 'read' | 'upgrade' }
  | { kind: 'tab'; tab: Tab; index: number }
  | { kind: 'slot'; slot: number };

function activate(panel?: InventoryView): InventoryIntent[] {
  const item = panel?.grid?.[panel.cursor ?? 0];
  if (!item || !panel) return [];
  const { action, gear } = item;
  if (action === 'weapon' && gear?.option !== undefined)
    return panel.sheathed
      ? [{ kind: 'toggleWeapon' }]
      : [{ kind: 'choose', option: gear.option }, { kind: 'weapon' }];
  if (action === 'potion' && panel.hero && panel.hero.hp >= panel.hero.maxHp) return [];
  if (action === 'toggleShield' || action === 'potion' || action === 'outfit' || action === 'toggleWeapon' || action === 'read')
    return [{ kind: action }];
  return [];
}

function inventoryClick({ tab, index, skills, panel }: InventoryFocus, input: PanelInput): InventoryIntent[] {
  const click = input.click;
  if (!click) return [];
  const hit = ([x, y, w, h]: Rect) => click.x >= x && click.x < x + w && click.y >= y && click.y < y + h;
  if (!hit([A.px, A.py, A.pw, A.ph]) || hit(A.close)) return [{ kind: 'close' }];
  for (let i = 0; i < A.tabCount; i++) if (hit(A.tab(i))) return [{ kind: 'tab', tab: i as Tab, index: 0 }];
  if (tab === 4) {
    const tone=BRUSH_SKILLS.find((_,i)=>hit(A.brush(i)));
    return tone?[{kind:'brushTone',tone}]:[];
  }
  if (tab === 0) {
    for (let i = 0; i < 5; i++) if (hit(A.filter(i))) return [{ kind: 'filter', index: i }];
    const count = panel?.grid?.length ?? 0;
    const start = Math.floor((panel?.cursor ?? 0) / 15) * 15;
    for (let i = 0; i < 15 && i + start < count; i++)
      if (hit(A.cell(i))) return [{ kind: 'bag', index: i + start }];
    if (start && hit(A.page(0))) return [{ kind: 'bag', index: start - 15 }];
    if (start + 15 < count && hit(A.page(1))) return [{ kind: 'bag', index: start + 15 }];
    if (hit(A.action)) return activate(panel);
  }
  if (tab === 2) {
    for (let i = 0; i < 5; i++) if (hit(A.gear(i))) return [{ kind: 'focus', index: i || 5, sound: true }];
    if((index===1||index===2)&&panel?.kit)return kitClick(panel.kit,panel,hit);
    const count = panel?.choices?.length ?? 0;
    const { start, size, next } = weaponPage(count, panel?.choice ?? 0);
    if (count > 10 && hit(A.option(9))) return [{kind:'choose', option:next}];
    for (let i = 0; i < size && start + i < count; i++)
      if (hit(A.option(i))) return [{ kind: 'choose', option: start + i }];
    const card = index === 5 ? panel?.current : index === 0 ? panel?.choices?.[panel.choice ?? 0] : undefined;
    const serial = card?.serial;
    if (serial && serial !== SPEAR_CAPACITY + 1 && !panel?.sheathed && !panel?.removal && hit(A.lock))
      return [{kind:'lockWeapon', serial, locked:!card.locked}];
    if (index === 0 && !panel?.sheathed && serial && serial !== SPEAR_CAPACITY + 1) {
      if (panel?.removal === serial) return hit(A.discard)
        ? [{ kind:'removeConfirm', serial }] : [{ kind:'cancel' }];
      if (hit(A.cancel)) return card.locked ? [] : [{ kind:'removePreview', serial }];
      if (hit(A.action) && !hit(A.equip)) return [];
    }
    if (index===5 && !panel?.sheathed && canEquipShield(card?.id) && hit(A.action)) {
      if (hit(A.shield)) return [{kind:'toggleShield'}];
      if (hit(A.removeMain)) return [{kind:'toggleWeapon'}];
      if (serial && panel?.kit && hit(A.maintain)) return [{kind:'focus',index:1,sound:true},{kind:'kitSelect',slot:7}];
      return [];
    }
    if (index===5 && panel?.kit && serial && !panel.sheathed && hit(A.equip))
      return [{kind:'focus',index:1,sound:true},{kind:'kitSelect',slot:7}];
    if (index === 5 && panel?.current && hit(A.cancel)) return [{ kind: 'toggleWeapon' }];
    if (hit(A.action)) {
      if ((index === 5 || index === 0) && panel?.sheathed) return [{ kind: 'toggleWeapon' }];
      if (
        index === 0 &&
        panel?.choices?.length &&
        (panel.choices[panel.choice ?? 0]?.owned || panel.weaponBudget?.purchase?.remainingCoins != null) &&
        !panel.weaponBudget?.purchase?.error
      )
        return [{ kind: 'weapon' }];
    }
  }
  if (tab === 1 && panel?.pending && hit(A.cancel)) return [{ kind: 'cancel' }];
  if (tab === 1) {
    const start=Math.floor(index/9)*9;
    if(hit(A.skillPage))return [{kind:'focus',index:start+9<skills?start+9:0,sound:true}];
    for (let i = start; i < Math.min(start+9,skills); i++) if (hit(A.skill(i-start))) return [{ kind: 'focus', index: i, sound: true }];
    for (let i = 0; i < 3; i++)
      if (hit(A.slot(i)) && panel?.skills[index]?.kind === 'active' && !panel.skills[index].locked)
        return [{ kind: 'slot', slot: i }];
    if (hit(panel?.pending ? A.confirm : A.action)) return [{ kind: 'upgrade' }];
  }
  return [];
}

/** 点击独占本帧。键盘按原顺序处理槽位、切页、移动与激活，允许同帧组合。 */
export function inventoryIntents(view: InventoryFocus, input: PanelInput): readonly InventoryIntent[] {
  if (input.click) return inventoryClick(view, input);
  const { pressed } = input;
  if (pressed('b') || pressed('tab') || pressed('escape')) return [{ kind: 'close' }];
  const intents: InventoryIntent[] = [];
  let { tab, index } = view;
  if (tab === 4) {
    const tone=BRUSH_SKILLS.find((_,i)=>pressed(String(i+1)));
    if(tone)return [{kind:'brushTone',tone}];
  } else if (tab === 1) {
    for (let i = 0; i < 3; i++) {
      if (pressed(String(i + 1))) intents.push({ kind: 'slot', slot: i });
    }
  } else {
    for (let i = 0; i < A.tabCount; i++) {
      if (!pressed(String(i + 1))) continue;
      tab = i as Tab;
      index = 0;
      intents.push({ kind: 'tab', tab, index });
    }
  }
  if (pressed('q') || pressed('arrowleft')) {
    tab = ((tab + A.tabCount - 1) % A.tabCount) as Tab;
    index = 0;
    intents.push({ kind: 'tab', tab, index });
  }
  if (pressed('e') || pressed('arrowright')) {
    tab = ((tab + 1) % A.tabCount) as Tab;
    index = 0;
    intents.push({ kind: 'tab', tab, index });
  }
  if (tab === 0) {
    if (pressed('h')) intents.push({ kind: 'potion' });
    const count = view.panel?.grid?.length ?? 0;
    if (pressed('w') || pressed('s'))
      intents.push({ kind: 'filter', index: ((view.panel?.filter ?? 0) + (pressed('w') ? 4 : 1)) % 5 });
    else if (count && (pressed('a') || pressed('d')))
      intents.push({
        kind: 'bag',
        index: ((view.panel?.cursor ?? 0) + (pressed('a') ? count - 1 : 1)) % count,
      });
    else if (view.tab === 0 && (pressed('enter') || pressed('space'))) intents.push(...activate(view.panel));
  }
  if (tab === 1 && pressed('x')) return [{ kind: 'cancel' }];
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
  if (tab === 2) intents.push(...equipmentIntents(index, input, !!view.panel?.kit));
  if (pressed('r') && tab === 0 && view.hasScroll) intents.push({ kind: 'read' });
  return intents;
}
