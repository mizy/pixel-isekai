import type { Dir, StrongholdSave } from '../../data';
import {
  COLOR,
  EXPLORE_GRID,
  H,
  STRONGHOLDS,
  TILE,
  W,
  WORLD,
  type PoiSave,
  type StrongholdId,
} from '../../data';
import { SAVE_VERSION, capturedCount, parseSaveJson, readSlot, writeSlot, type SaveData } from '../../saves';
import { PrologueScene } from '../../scenes';
import type { PlayState } from './state';

export function createSaveSlots(
  session: Pick<
    PlayState,
    | 'player'
    | 'inDungeon'
    | 'dungeonReturnPos'
    | 'playTime'
    | 'prologueSeen'
    | 'prologueMode'
    | 'day'
    | 'hours'
    | 'skillPoints'
    | 'skills'
    | 'equipment'
    | 'flags'
    | 'ownedWeapons'
    | 'levels'
    | 'side'
    | 'skillSlots'
    | 'items'
    | 'quest'
    | 'strongholds'
    | 'tide'
    | 'nextTideAbs'
    | 'poiFound'
    | 'exploredRows'
    | 'seenRegions'
    | 'activeSlot'
    | 'mode'
    | 'saveFailed'
    | 'collectSave'
    | 'resetRun'
    | 'maxHpAt'
    | 'world'
    | 'openSpawnPos'
    | 'markExplored'
    | 'applyStrongholdOccupation'
    | 'spawnTideWave'
    | 'cam'
    | 'reconcileProgress'
    | 'slotMsg'
    | 'audio'
    | 'applySave'
    | 'prologue'
    | 'endingSel'
    | 'fadeIn'
    | 'hintBarT'
    | 'addToast'
    | 'clockLabel'
    | 'capturedStrongholds'
    | 'importInput'
    | 'importSaveText'
  >,
) {
  // ---------- 存档读写 ----------
  function collectSave(slot: number): SaveData {
    const p = session.player;
    const pos = session.inDungeon ? session.dungeonReturnPos : { x: p.x, y: p.y };
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      slot,
      playTime: session.playTime,
      prologueSeen: session.prologueSeen,
      prologueMode: session.prologueMode,
      day: session.day,
      hours: session.hours,
      player: { x: pos.x, y: pos.y, dir: p.dir, level: p.level, exp: p.exp, hp: p.hp, mp: p.mp },
      skillPoints: session.skillPoints,
      skills: { ...session.skills },
      equipment: { ...session.equipment, crown: session.equipment.crown || session.flags.bossDefeated },
      ownedWeapons: [...session.ownedWeapons],
      levels: { ...session.levels },
      side: session.side,
      skillSlots: [...session.skillSlots],
      items: { ...session.items },
      quest: { ...session.quest },
      strongholds: JSON.parse(JSON.stringify(session.strongholds)) as Record<StrongholdId, StrongholdSave>,
      tide: { ...session.tide },
      nextTideAbs: session.nextTideAbs,
      flags: { ...session.flags },
      discoveries: JSON.parse(JSON.stringify(session.poiFound)) as Record<string, PoiSave>,
      explored: [...session.exploredRows],
      seenRegions: [...session.seenRegions],
    };
  }

  function saveNow(): boolean {
    if (session.activeSlot === null || session.mode === 'title' || session.mode === 'slots') return false;
    try {
      session.saveFailed = !writeSlot(session.activeSlot, session.collectSave(session.activeSlot));
    } catch {
      session.saveFailed = true;
    }
    return !session.saveFailed;
  }

  function applySave(data: SaveData): void {
    session.resetRun();
    session.activeSlot = data.slot;
    session.equipment = { ...data.equipment };
    session.ownedWeapons = [...data.ownedWeapons];
    session.levels = { ...data.levels };
    session.side = data.side;
    session.skillSlots = [...data.skillSlots];
    session.flags = { ...data.flags };
    const p = session.player;
    p.level = data.player.level;
    p.exp = data.player.exp;
    p.expNext = 30 + p.level * 18;
    p.maxHp = session.maxHpAt(p.level);
    p.maxMp = 30 + (p.level - 1) * 5;
    p.hp = Math.max(1, Math.min(p.maxHp, data.player.hp));
    p.mp = Math.max(0, Math.min(p.maxMp, data.player.mp));
    p.dir = (['down', 'up', 'left', 'right'].includes(data.player.dir) ? data.player.dir : 'down') as Dir;
    const px = Math.max(24, Math.min(WORLD - 24, data.player.x));
    const py = Math.max(24, Math.min(WORLD - 24, data.player.y));
    if (!session.world.circleBlocked(px, py, 5)) {
      p.x = px;
      p.y = py;
    } else if (px >= 128 * TILE && px < 192 * TILE && py >= 128 * TILE && py < 191 * TILE) {
      const safe = session.openSpawnPos(Math.floor(px / TILE), Math.floor(py / TILE));
      p.x = safe.x;
      p.y = safe.y;
    }
    session.day = Math.max(1, data.day);
    session.hours = data.hours;
    session.playTime = data.playTime;
    session.prologueSeen = data.prologueSeen;
    session.prologueMode = data.prologueMode;
    session.items = { ...data.items };
    session.quest = { ...data.quest };
    session.skills = { ...data.skills };
    session.skillPoints = data.skillPoints;
    session.strongholds = JSON.parse(JSON.stringify(data.strongholds)) as Record<
      StrongholdId,
      StrongholdSave
    >;
    session.tide = { ...data.tide };
    session.nextTideAbs = data.nextTideAbs;
    session.poiFound = JSON.parse(JSON.stringify(data.discoveries ?? {})) as Record<string, PoiSave>;
    session.exploredRows =
      Array.isArray(data.explored) && data.explored.length === EXPLORE_GRID
        ? [...data.explored]
        : Array.from({ length: EXPLORE_GRID }, () => 0);
    session.seenRegions = Array.isArray(data.seenRegions) ? [...data.seenRegions] : [];
    session.markExplored(true);
    session.applyStrongholdOccupation();
    if (session.tide.active && session.tide.strongholdId) {
      session.spawnTideWave(session.tide.strongholdId, session.tide.waveLeft, false);
    }
    session.cam.x = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    session.cam.y = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    session.reconcileProgress(true);
  }

  function loadSlot(slot: number): boolean {
    let data: SaveData | null = null;
    try {
      data = readSlot(slot);
    } catch {
      data = null;
    }
    if (!data) {
      session.slotMsg = `槽位 ${slot + 1} 为空或存档损坏`;
      session.audio.play('menu');
      return false;
    }
    try {
      session.applySave(data);
    } catch (err) {
      session.slotMsg = `读取失败：${err instanceof Error ? err.message : String(err)}`;
      return false;
    }
    session.audio.unlock();
    session.audio.play('quest');
    session.slotMsg = '';
    if (!data.prologueSeen) {
      session.prologue = PrologueScene();
      session.mode = 'prologue';
      session.audio.setMusic(false);
    } else if (data.flags.endingSeen && !data.flags.epilogue) {
      session.mode = 'ending';
      session.endingSel = 0;
      session.audio.setMusic(true);
    } else {
      session.mode = 'play';
      session.fadeIn = 1;
      session.hintBarT = 10;
      session.audio.setMusic(true);
      if (!session.tide.active) {
        session.addToast(
          `继续冒险 · 第 ${session.day} 天 ${session.clockLabel()} · 据点 ${session.capturedStrongholds().length}/${STRONGHOLDS.length}`,
          COLOR.gold,
        );
      }
    }
    return true;
  }

  function exportSlot(slot: number): boolean {
    const data =
      session.activeSlot === slot && session.mode !== 'title' && session.mode !== 'slots'
        ? session.collectSave(slot)
        : readSlot(slot);
    if (!data) {
      session.slotMsg = `槽位 ${slot + 1} 为空，无法导出`;
      session.audio.play('menu');
      return false;
    }
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pixels-end-save-slot${slot + 1}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      session.slotMsg = `已导出槽位 ${slot + 1}（pixels-end-save-slot${slot + 1}.json）`;
      session.audio.play('trade');
      return true;
    } catch (err) {
      session.slotMsg = `导出失败：${err instanceof Error ? err.message : String(err)}`;
      return false;
    }
  }

  function triggerImport(slot: number): void {
    try {
      if (session.importInput) session.importInput.remove();
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.style.display = 'none';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          input.remove();
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          session.importSaveText(String(reader.result ?? ''), slot);
          input.remove();
        };
        reader.onerror = () => {
          session.slotMsg = '导入失败：无法读取文件';
          input.remove();
        };
        reader.readAsText(file);
      };
      document.body.appendChild(input);
      session.importInput = input;
      input.click();
    } catch {
      session.slotMsg = '导入失败：当前环境不支持文件选择，请使用导出的 JSON 文本';
    }
  }

  function importSaveText(text: string, slot: number): boolean {
    const res = parseSaveJson(text, slot);
    if (!res.ok) {
      session.slotMsg = res.error;
      session.audio.play('menu');
      return false;
    }
    if (!writeSlot(slot, res.data)) {
      session.slotMsg = '导入失败：浏览器无法写入本地存档（localStorage 不可用）';
      return false;
    }
    const saved = readSlot(slot) ?? res.data;
    session.slotMsg = `导入成功：槽位 ${slot + 1} · 觉醒 Lv.${saved.player.level} · 据点 ${capturedCount(saved)}/4`;
    session.audio.play('trade');
    return true;
  }
  return { collectSave, saveNow, applySave, loadSlot, exportSlot, triggerImport, importSaveText };
}
