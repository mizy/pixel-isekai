import type { SaveData } from '../snapshots/slots';
import { createSlotStore } from './storage';

/** Isolated import for offline sessions. No browser storage, writes die with this store. */
export function createMemorySlots(data: SaveData) {
  const items = new Map<string, string>();
  const slots = createSlotStore(() => ({
    setItem: (key, value) => items.set(key, value),
    getItem: (key) => items.get(key) ?? null,
    removeItem: (key) => items.delete(key),
  }));
  if (!slots.writeSlot(data.slot, data)) throw Error('Invalid initial slot');
  return slots;
}
