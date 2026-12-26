// 浏览器 localStorage 槽位持久化（3 槽位）
import { validInventory } from '../../inventory';
import { SAVE_VERSION, SLOT_COUNT, parseSaveJson, type SaveData } from '../snapshots/slots';

const KEY_PREFIX = 'pixel-isekai-save-slot-';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function slotKey(i: number): string {
  return `${KEY_PREFIX}${i}`;
}

export function readSlot(i: number): SaveData | null {
  const ls = storage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(slotKey(i));
    if (!raw) return null;
    const res = parseSaveJson(raw, i);
    return res.ok ? res.data : null;
  } catch {
    return null;
  }
}

export function writeSlot(i: number, data: SaveData): boolean {
  const ls = storage();
  if (!ls) return false;
  try {
    if (!validInventory(data.items)) return false;
    const copy: SaveData = { ...data, version: SAVE_VERSION, slot: i, savedAt: Date.now() };
    ls.setItem(slotKey(i), JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

export function deleteSlot(i: number): void {
  const ls = storage();
  if (!ls) return;
  try {
    ls.removeItem(slotKey(i));
  } catch {
    /* ignore */
  }
}

export function listSlots(): (SaveData | null)[] {
  return Array.from({ length: SLOT_COUNT }, (_, i) => readSlot(i));
}

/** 最近保存的槽位（用于标题「继续游戏」） */
export function latestSlot(): { slot: number; data: SaveData } | null {
  let best: { slot: number; data: SaveData } | null = null;
  for (let i = 0; i < SLOT_COUNT; i++) {
    const d = readSlot(i);
    if (d && (!best || d.savedAt > best.data.savedAt)) best = { slot: i, data: d };
  }
  return best;
}
