import type { SaveData } from '../snapshots/slots';
import { normalizeSave } from '../migrations/normalize';

export function parseSaveJson(
  text: string,
  slot = 0,
): { ok: true; data: SaveData } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: '导入失败：不是合法的 JSON 文本' };
  }
  try {
    const data = normalizeSave(raw, slot);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: `导入失败：${err instanceof Error ? err.message : String(err)}` };
  }
}
