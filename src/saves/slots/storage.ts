import { validInventory } from '../../inventory';
import { SAVE_VERSION, SLOT_COUNT, validSlot, type SaveData } from '../snapshots/slots';

import { parseSaveJson } from '../validation/parse';

const KEY_PREFIX = 'pixel-isekai-save-slot-';

export type SlotStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function createSlotStore(storage: () => SlotStorage | null, active = () => true) {
  function slotKey(i: number): string {
    return `${KEY_PREFIX}${i}`;
  }

  function inspectSlot(i: number):
    | { kind: 'empty' }
    | { kind: 'readable'; data: SaveData }
    | { kind: 'unreadable' } {
    if (!validSlot(i)) return { kind: 'unreadable' };
    try {
      const ls = storage();
      if (!ls) return { kind: 'unreadable' };
      const raw = ls.getItem(slotKey(i));
      if (raw === null) return { kind: 'empty' };
      const res = parseSaveJson(raw, i);
      return res.ok ? { kind: 'readable', data: res.data } : { kind: 'unreadable' };
    } catch {
      return { kind: 'unreadable' };
    }
  }

  function readSlot(i: number): SaveData | null {
    const result = inspectSlot(i);
    return result.kind === 'readable' ? result.data : null;
  }

  function writeSlot(i: number, data: SaveData): boolean {
    if (!validSlot(i) || !active()) return false;
    try {
      const ls = storage();
      if (!ls) return false;
      if (!validInventory(data.items)) return false;
      const copy: SaveData = { ...data, version: SAVE_VERSION, slot: i, savedAt: Date.now() };
      const text = JSON.stringify(copy);
      if (!active()) return false;
      ls.setItem(slotKey(i), text);
      return true;
    } catch {
      return false;
    }
  }

  function deleteSlot(i: number): void {
    if (!validSlot(i) || !active()) return;
    try {
      const ls = storage();
      if (!ls || !active()) return;
      ls.removeItem(slotKey(i));
    } catch {
      /* ignore */
    }
  }

  function listSlots(): (SaveData | null)[] {
    return Array.from({ length: SLOT_COUNT }, (_, i) => readSlot(i));
  }

  /** 最近保存的槽位（用于标题「继续游戏」） */
  function latestSlot(): { slot: number; data: SaveData } | null {
    let best: { slot: number; data: SaveData } | null = null;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const d = readSlot(i);
      if (d && (!best || d.savedAt > best.data.savedAt)) best = { slot: i, data: d };
    }
    return best;
  }

  return Object.freeze({ inspectSlot, readSlot, writeSlot, deleteSlot, listSlots, latestSlot });
}
