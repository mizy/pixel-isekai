import type { PanelInput } from '../components/input';
import { INV_UI } from '../inventory/view';
import { equipmentRows, rowHeight, rowStep, targetWidth } from './panel';

export type EquipmentIntent =
  | { kind: 'focus'; index: number; sound: boolean }
  | { kind: 'toggleWeapon' | 'alternate' | 'weapon' | 'outfit' };

function activate(index: number): 'weapon' | 'outfit' | null {
  if (index === 0) return 'weapon';
  return index === 1 || index === 4 ? 'outfit' : null;
}

export function equipmentIntents(index: number, { click, pressed }: PanelInput): EquipmentIntent[] {
  if (click) {
    const { cx, cy, cw } = INV_UI;
    if (click.x < cx || click.x > cx + cw) return [];
    if (click.y >= 204 && click.y <= 238 && click.x >= 232 && click.x < 328)
      return [{kind:'toggleWeapon'}];
    for (let i = 0; i < equipmentRows; i++) {
      const y = cy + i * rowStep;
      if (click.y < y || click.y > y + rowHeight) continue;
      const action = i === 0 && click.x >= cx + cw - targetWidth ? 'alternate' : activate(i);
      const focus: EquipmentIntent = { kind: 'focus', index: i, sound: !action };
      return action ? [focus, { kind: action }] : [focus];
    }
    return [];
  }
  const initial = index;
  const intents: EquipmentIntent[] = [];
  if (pressed('r')) return [{kind:'toggleWeapon'}];
  if (pressed('d')) intents.push({ kind: 'alternate' });
  if (pressed('w') || pressed('arrowup')) index = (index + equipmentRows - 1) % equipmentRows;
  if (pressed('s') || pressed('arrowdown')) index = (index + 1) % equipmentRows;
  if (initial !== index) intents.push({ kind: 'focus', index, sound: false });
  const action = activate(index);
  if ((pressed('enter') || pressed('space')) && action) intents.push({ kind: action });
  return intents;
}
