import { isDeepStrictEqual } from 'node:util';
import { data as D } from './rules.mjs';

export function readGear(raw) {
  if (raw === undefined) return;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid gear');
  const gear = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'tone') {
      if (!D.isBrushTone(value)) throw Error('Invalid brush tone');
      gear.tone=value;
    } else if (key === 'kit') {
      const kit = D.readKit(value);
      if (!kit || !isDeepStrictEqual(kit, value)) throw Error('Invalid kit or equipped slot');
      gear.kit = kit;
    } else if (key === 'relics') {
      if (
        !Array.isArray(value) ||
        new Set(value).size !== value.length ||
        !value.every((id) => ['blade', 'brush', 'staff', 'cloak', 'ring'].includes(id))
      )
        throw Error('Invalid relics');
      gear.relics = Object.freeze([...value]);
    } else if (['boots', 'amulet', 'cloak', 'crown'].includes(key) && typeof value === 'boolean') {
      gear[key] = value;
    } else throw Error('Invalid gear option: ' + key);
  }
  return Object.freeze(gear);
}
