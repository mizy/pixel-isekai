import type { PanelInput } from '../components/input';

export type EquipmentIntent =
  | { kind: 'focus'; index: number; sound: boolean }
  | { kind: 'choose'; option: number }
  | { kind: 'toggleShield' | 'toggleWeapon' | 'alternate' | 'weapon' | 'outfit' };

export function equipmentIntents(index: number, { pressed }: PanelInput, hasKit=false): EquipmentIntent[] {
  const initial = index;
  const intents: EquipmentIntent[] = [];
  if (pressed('f')) return [{ kind: 'toggleShield' }];
  if (pressed('r')) return [{ kind: 'toggleWeapon' }];
  if (pressed('d')) {
    intents.push({ kind: 'alternate' });
    index = 0;
  }
  if (pressed('w') || pressed('arrowup')) index = (index + 4) % 5;
  if (pressed('s') || pressed('arrowdown')) index = (index + 1) % 5;
  if (initial !== index) intents.push({ kind: 'focus', index, sound: false });
  if (pressed('enter') || pressed('space')) {
    if (index === 0) intents.push({ kind: 'weapon' });
    if (index === 5) intents.push({ kind: 'toggleWeapon' });
    if (!hasKit && (index === 1 || index === 4)) intents.push({ kind: 'outfit' });
  }
  return intents;
}
