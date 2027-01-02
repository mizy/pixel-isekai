import { brushAvailable, clothingBenefits, INTERIORS,isInteriorId } from '../../data';
import { nearbySaveLanding } from './saveLanding';
import { sessionPort } from './ports';
import type { Dir, StrongholdSave } from '../../data';
import {
  ACTIVE_SKILL_IDS, onLake,moonlit,COLOR,
  EXPLORE_GRID,
  H,
  STRONGHOLDS,
  TILE,
  W,
  WORLD, VALLEY, VALLEY_BRIDGE_MARK,
  type PoiSave,
  type StrongholdId,
} from '../../data';
import { SAVE_VERSION, validSlot, capturedCount, parseSaveJson, type SaveData } from '../../saves';
import { createArrival, PrologueScene } from '../../scenes';

export const saveSlotsPort = sessionPort(
  ['chronicle','propHistory','rng','life','speech','garden', 'interactables', 'areas','restoreInn','valley','prepareValley','restoreValley','cooldowns','pages','snapshot', 'deferUntilStable', 'downloadJson', 'quest', 'day', 'hours', 'slots',
    'occupation', 'camera', 'world', 'saveImport', 'motion', 'player', 'inDungeon',
    'equipment', 'flags', 'hasAdventurerOutfit', 'levels', 'skills', 'ownedWeapons',
    'skillPoints', 'skillSlots', 'gear', 'worldClock', 'focus', 'inventory', 'quests',
    'progression', 'strongholds', 'story', 'endingSel', 'audio', 'openSpawnPos',
    'cam', 'addToast', 'clockLabel', 'slotMode', 'slotSel', 'slotConfirm', 'resetRun',
    'vitals', 'dungeonReturnPos', 'side', 'items', 'collectSave', 'saveNow', 'markExplored',
    'applyStrongholdOccupation', 'reconcileProgress', 'applySave',
    'capturedStrongholds', 'importSaveText'],
  ['saveFailed', 'playTime', 'hintBarT', 'prologueSeen', 'prologueMode', 'prologue',
    'poiFound', 'exploredRows', 'seenRegions', 'mode', 'fadeIn', 'slotMsg',
    'activeSlot'],
);

export function createSaveSlots(
  session: ReturnType<typeof saveSlotsPort>,
) {
  const available = (slot: number) => validSlot(slot) && session.saveImport?.active() !== false;
  function collectSave(slot: number): SaveData {
    if (!available(slot)) throw new RangeError('无效存档槽位或会话');
    const data = session.snapshot(() => capture(slot));
    if (!data) throw new Error('当前状态尚未稳定，无法保存');
    return data;
  }

  function capture(slot: number): SaveData {
    const p = session.player;
    const valley = session.valley;
    const inn=session.areas.inn();
    const pos = inn?.returnPos ?? valley?.returnPos ?? (session.inDungeon ? session.dungeonReturnPos : { x: p.x, y: p.y });
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      slot,
      playTime: session.playTime,
      ...(session.prologue?.arrival?{arrival:session.prologue.arrival.state.checkpoint,creditFrame:session.prologue.arrival.state.creditFrame}:{}),
      prologueSeen: session.prologueSeen,
      prologueMode: session.prologueMode,
      day: session.day,
      hours: session.hours,
      player: { x: pos.x, y: pos.y, dir: p.dir, level: p.level, exp: p.exp, hp: p.hp, mp: p.mp },
      ...(inn ? {region:{id:inn.id,x:p.x,y:p.y,...(inn.district?{district:inn.district.view().id}:{})}} : {}),
      ...(valley ? {region:{id:VALLEY.id,x:p.x,y:p.y,...(valley.studio?{studio:valley.studio.room.key}:{})}} : {}),
      skillPoints: session.skillPoints,
      lessons: [...session.progression.read().lessons],
      skills: { ...session.skills },
      practice: session.progression.read().practice,
      gearRolls: session.rng.gearRolls(),
      equipment: { ...session.equipment, crown: session.equipment.crown || session.flags.bossDefeated },
      ownedWeapons: [...session.ownedWeapons],
      levels: { ...session.levels },
      side: session.side,
      skillSlots: [...session.skillSlots],
      skillCooldowns: Object.fromEntries(ACTIVE_SKILL_IDS.flatMap(id =>
        p.skillCd?.[id] > 0 ? [[id, p.skillCd[id]]] : [])),
      items: { ...session.items },
      quest: { ...session.quest },
      strongholds: JSON.parse(JSON.stringify(session.strongholds)) as Record<StrongholdId, StrongholdSave>,
      flags: { ...session.flags },
      street:session.chronicle.snapshot(),
      worldProps: session.propHistory.snapshot(),
      life: session.life?.snapshot(),
      garden: session.garden.snapshot(session.interactables.filter(it=>it.kind==='herb')),
      pages: session.pages.save(),
      pageCooldowns: session.pages.timers(),
      discoveries: JSON.parse(JSON.stringify(session.poiFound)) as Record<string, PoiSave>,
      explored: [...session.exploredRows],
      seenRegions: [...session.seenRegions],
    };
  }

  function saveNow(): boolean {
    if (session.activeSlot === null || !available(session.activeSlot) || session.mode === 'dead') return false;
    if (session.mode === 'title' || session.mode === 'slots') return false;
    if (session.deferUntilStable(session.saveNow)) return false;
    try { return persistSnapshot(session.collectSave(session.activeSlot)); }
    catch { session.saveFailed = true; return false; }
  }

  function persistSnapshot(data: SaveData): boolean {
    if (!available(data.slot) || data.slot !== session.activeSlot) return false;
    try { session.saveFailed = !session.slots.writeSlot(session.activeSlot, data); }
    catch { session.saveFailed = true; }
    return !session.saveFailed;
  }

  function applySave(data: SaveData): void {
    if (!available(data.slot)) throw new RangeError('无效存档槽位或会话');
    const home = {x:data.player.x,y:data.player.y};
    // An invalid or unavailable destination must not destroy the current running slot.
    const visit = data.region?.id===VALLEY.id ? session.prepareValley(
      session.world.circleBlocked(home.x,home.y,6) ? session.world.playerSpawn : home,
      data.pages?.includes(VALLEY_BRIDGE_MARK) === true,
    ) : null;
    if (session.resetRun(0, true, data.worldProps) === false)
      throw new Error('怪物容量不足，保留原进度');
    session.activeSlot = null;
    session.rng.restoreGearRolls(data.gearRolls,data.playTime);
    session.chronicle.restore(data.street);
    session.life?.restore(data.life);session.speech?.reset();
    session.garden.restore(data.garden);
    for (const it of session.interactables) {
      const timer=data.garden?.timers[it.id];
      if(it.kind==='herb' && timer) { it.herbActive=false; it.herbTimer=timer; }
    }
    session.pages.restore(data.pages,data.pageCooldowns);
    // Preserve the saved A/B presets, but only activate a learned brush technique.
    const equipment = brushAvailable(data.player.level,data.equipment.tone)
      ? data.equipment : { ...data.equipment, tone: 'neutral' as const };
    session.gear.restore({ equipment, ownedWeapons: data.ownedWeapons, levels: data.levels });
    session.progression.restore({
      level: data.player.level,
      exp: data.player.exp,
      lessons: data.lessons ?? [],
      skills: data.skills,
      practice: data.practice,
      skillPoints: data.skillPoints,
      skillSlots: data.skillSlots,
    });
    for (const id of ACTIVE_SKILL_IDS) {
      const seconds = data.skillCooldowns?.[id];
      if (seconds) session.cooldowns.start(id, seconds);
    }
    session.story.restore(data.flags);
    const p = session.player;
    session.vitals.restore(p.level, session.hasAdventurerOutfit(), data.player.hp, data.player.mp, clothingBenefits(session.gear.read().equipment.kit).hp);
    if (!session.motion.face(data.player.dir as Dir)) session.motion.face('down');
    const px = Math.max(24, Math.min(WORLD - 24, data.player.x));
    const py = Math.max(24, Math.min(WORLD - 24, data.player.y));
    if ((moonlit(data.day,data.hours)&&onLake(px,py))||!session.world.circleBlocked(px, py, 5)) {
      session.motion.relocate({ x: px, y: py });
    } else if (px >= 128 * TILE && px < 192 * TILE && py >= 128 * TILE && py < 191 * TILE) {
      const safe = session.openSpawnPos(Math.floor(px / TILE), Math.floor(py / TILE));
      session.motion.relocate(safe);
    } else if (!data.region && !onLake(px, py)) {
      const nearby = nearbySaveLanding(session.world, px, py);
      if (nearby) session.motion.relocate(nearby);
    }
    session.worldClock.set(data.day,data.hours);
    session.playTime = data.playTime;
    session.prologueSeen = data.prologueSeen;
    session.prologueMode = data.prologueMode;
    session.inventory.restore(data.items);
    session.quests.restore(data.quest, data.side);
    session.occupation.restore(data.strongholds);
    const forest = data.discoveries?.traveler_forest;
    if (data.discoveries?.traveler_north?.opened || (forest?.opened && (
      forest.travelerOutcome === 'directed' || forest.travelerOutcome === 'rested' || (!data.flags.epilogue && !forest.travelerOutcome))))
      session.pages.rescueTraveler();
    session.poiFound = JSON.parse(JSON.stringify(data.discoveries ?? {})) as Record<string, PoiSave>;
    session.exploredRows =
      Array.isArray(data.explored) && data.explored.length === EXPLORE_GRID
        ? [...data.explored]
        : Array.from({ length: EXPLORE_GRID }, () => 0);
    session.seenRegions = Array.isArray(data.seenRegions) ? [...data.seenRegions] : [];
    // Match the published game even before the first simulation step.
    session.markExplored(true);
    session.applyStrongholdOccupation();
    session.camera.move(Math.max(0, Math.min(WORLD - W, p.x - W / 2)), Math.max(0, Math.min(WORLD - H, p.y - H / 2)));
    session.reconcileProgress(true);
    session.activeSlot = data.slot;
    if(data.region&&isInteriorId(data.region.id))session.restoreInn(data.region,home,data.region.id);
    if (visit && data.region) session.restoreValley(visit,data.region);
  }

  function loadSlot(slot: number): boolean {
    if (!available(slot)) return false;
    let data: SaveData | null = null;
    try {
      data = session.slots.readSlot(slot);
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
      if(data.arrival){
        session.prologue.arrival=createArrival(session.world,data.arrival,data.creditFrame);
      }
      session.mode = 'prologue';
      session.audio.setMusic(true);
    } else if (data.flags.endingSeen && !data.flags.epilogue) {
      session.mode = 'ending';
      session.focus.select('ending', 0);
      session.audio.setMusic(true);
    } else {
      session.mode = 'play';
      // A continuing world is immediately visible; do not hide live enemies
      // under a transition fade after controls and simulation have resumed.
      session.fadeIn = 0;
      session.hintBarT = 10;
      session.audio.setMusic(true);
      const inn=session.areas.inn();if(inn)session.addToast(INTERIORS[inn.id].name+' · 南门回镇',COLOR.gold);
      else if (session.areas.id()==='faded-valley') {
        session.addToast(session.valley?.studio?'遗忘画室 · 南门可返回':'继续探索失色河谷 · 返程门仍在西岸', COLOR.cyan);
      } else {
        session.addToast(
          `继续冒险 · 第 ${session.day} 天 ${session.clockLabel()} · 据点 ${session.capturedStrongholds().length}/${STRONGHOLDS.length}`,
          COLOR.gold,
        );
      }
    }
    return true;
  }

  function exportSlot(slot: number): boolean {
    if (!available(slot)) return false;
    try {
      const data =
        session.activeSlot === slot && session.mode !== 'title' && session.mode !== 'slots'
          ? session.collectSave(slot)
          : session.slots.readSlot(slot);
      if (!data) {
        session.slotMsg = `槽位 ${slot + 1} 为空，无法导出`;
        session.audio.play('menu');
        return false;
      }
      if (!session.downloadJson) throw new Error('当前环境不支持文件下载');
      const filename = `pixels-end-save-slot${slot + 1}.json`;
      session.downloadJson(filename, JSON.stringify(data, null, 2));
      session.slotMsg = `已导出槽位 ${slot + 1}（${filename}）`;
      session.audio.play('trade');
      return true;
    } catch (err) {
      session.slotMsg = `导出失败：${err instanceof Error ? err.message : String(err)}`;
      return false;
    }
  }

  function triggerImport(slot: number): void {
    const eligible = () => available(slot) && session.mode === 'slots' && session.slotMode === 'manage'
      && session.slotSel === slot && !session.slotConfirm;
    if (!eligible()) return;
    session.saveImport.start((result) => {
      if (!eligible()) return;
      if (result.kind === 'text') session.importSaveText(result.text, slot);
      else if (result.kind === 'readError') session.slotMsg = '导入失败：无法读取文件';
      else if (result.kind === 'unavailable') {
        session.slotMsg = '导入失败：当前环境不支持文件选择，请使用导出的 JSON 文本';
      }
    });
  }

  function importSaveText(text: string, slot: number): boolean {
    if (!available(slot)) return false;
    session.saveImport.cancel();
    const res = parseSaveJson(text, slot);
    if (!res.ok) {
      session.slotMsg = res.error;
      session.audio.play('menu');
      return false;
    }
    if (!available(slot)) return false;
    // Import has no scene or safe spawn. Only applySave can reveal a location.
    if (!session.slots.writeSlot(slot, res.data)) {
      session.slotMsg = '导入失败：浏览器无法写入本地存档（localStorage 不可用）';
      return false;
    }
    const saved = session.slots.readSlot(slot) ?? res.data;
    session.slotMsg = `导入成功：槽位 ${slot + 1} · 觉醒 Lv.${saved.player.level} · 据点 ${capturedCount(saved)}/4`;
    session.audio.play('trade');
    return true;
  }
  return { collectSave, saveNow, persistSnapshot, applySave, loadSlot, exportSlot, triggerImport, importSaveText };
}
