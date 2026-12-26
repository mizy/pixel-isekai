import type { Monster, MonsterKind, MonsterRole } from '../../data';
import {
  H,
  INK_CAPTURE_COST,
  TILE,
  W,
  WORLD,
  type ActiveSkillId,
  type StrongholdId,
  type WeaponId,
} from '../../data';
import { rollMonsterDrops } from '../../loot';
import { defaultSave, normalizeSave, readSlot, type SaveData } from '../../saves';
import { SKIP_RECT } from '../../scenes';
import { stream as mulberry32 } from '../random-streams/random';
import { MAX_STAGE, RECAPTURE_STAGE } from './rules';
import type { PlayState } from './state';

export function createPlaytestControls(
  session: Pick<
    PlayState,
    | 'mode'
    | 'startRun'
    | 'player'
    | 'cam'
    | 'debugCamPos'
    | 'npcs'
    | 'openNpcDialogue'
    | 'interactables'
    | 'interact'
    | 'panelTab'
    | 'pauseSel'
    | 'hours'
    | 'quest'
    | 'dialogue'
    | 'startNewGame'
    | 'finishPrologue'
    | 'loadSlot'
    | 'openSlots'
    | 'day'
    | 'nextTideAbs'
    | 'nextTideAbsTime'
    | 'grantReward'
    | 'skillPoints'
    | 'capturedStrongholds'
    | 'tide'
    | 'resolveTide'
    | 'startTide'
    | 'strongholds'
    | 'items'
    | 'monsters'
    | 'anchorId'
    | 'captureStronghold'
    | 'enterDungeon'
    | 'exitDungeon'
    | 'dungeon'
    | 'onBossDefeated'
    | 'importSaveText'
    | 'collectSave'
    | 'activeSlot'
    | 'ownedWeapons'
    | 'equipment'
    | 'flags'
    | 'skillSlots'
    | 'createMonster'
    | 'inDungeon'
    | 'lockTarget'
    | 'saveNow'
  >,
) {
  // ---------- 自动化测试辅助（仅用于 headless 试玩，不影响正常玩法） ----------
  function debugStart(): void {
    if (session.mode === 'title') session.startRun();
  }

  /** 试玩脚本用：用固定种子统计掉落率（不改变当前游戏 rng） */
  function debugDropRates(
    kind: MonsterKind,
    role: MonsterRole = 'normal',
    elite = false,
    n = 400,
  ): { avgMaterials: number; coinRate: number; avgCoins: number } {
    const rng = mulberry32(4242);
    let materials = 0;
    let coinDrops = 0;
    let coins = 0;
    for (let i = 0; i < n; i++) {
      for (const d of rollMonsterDrops({ kind, role, elite }, rng)) {
        if (d.kind === 'coin') {
          coinDrops++;
          coins += d.amount;
        } else if (d.kind === 'gel' || d.kind === 'ear') {
          materials += d.amount;
        }
      }
    }
    return { avgMaterials: materials / n, coinRate: coinDrops / n, avgCoins: coins / n };
  }

  function debugWarp(tx: number, tz: number): void {
    session.player.x = tx * TILE + 8;
    session.player.y = tz * TILE + 8;
    session.cam.x = Math.max(0, Math.min(WORLD - W, session.player.x - W / 2));
    session.cam.y = Math.max(0, Math.min(WORLD - H, session.player.y - H / 2));
  }

  /** 仅验收截图用：锁定镜头位置（不改变玩家/碰撞/玩法）；debugCameraClear 解除 */
  function debugCamera(x: number, y: number): void {
    session.debugCamPos = { x: Math.max(0, Math.min(WORLD - W, x)), y: Math.max(0, Math.min(WORLD - H, y)) };
    session.cam.x = session.debugCamPos.x;
    session.cam.y = session.debugCamPos.y;
  }

  function debugCameraClear(): void {
    session.debugCamPos = null;
  }

  function debugTalk(id: string): void {
    const npc = session.npcs.find((n) => n.id === id);
    if (npc) {
      session.mode = 'play';
      session.openNpcDialogue(npc);
    }
  }

  function debugObject(id: string): void {
    const it = session.interactables.find((o) => o.id === id);
    if (it) {
      session.mode = 'play';
      session.interact(it);
    }
  }

  function debugPanel(tab: 0 | 1 | 2 | 3): void {
    session.panelTab = tab;
    session.mode = 'panel';
  }

  function debugPause(sel = 0): void {
    session.pauseSel = sel;
    session.mode = 'pause';
  }

  function debugClock(h: number): void {
    session.hours = ((h % 24) + 24) % 24;
  }

  function debugSetStage(stage: number): void {
    session.quest.stage = Math.max(0, Math.min(MAX_STAGE, stage));
  }

  function debugPlay(): void {
    session.mode = 'play';
    session.dialogue = null;
  }

  function debugNewGame(slot = 0, skipPrologue = false): void {
    session.startNewGame(slot);
    if (skipPrologue) session.finishPrologue(true);
  }

  function debugFinishPrologue(skip = true): void {
    if (session.mode === 'prologue') session.finishPrologue(skip);
  }

  function debugSkipPrologueRect(): { x: number; y: number; w: number; h: number } {
    return SKIP_RECT;
  }

  function debugLoadSlot(slot: number): boolean {
    return session.loadSlot(slot);
  }

  function debugOpenSlots(mode: 'new' | 'manage'): void {
    session.openSlots(mode);
  }

  function debugSetDayHour(day: number, hour: number): void {
    session.day = Math.max(1, Math.floor(day));
    session.hours = ((hour % 24) + 24) % 24;
    session.nextTideAbs = session.nextTideAbsTime();
  }

  function debugGrantInk(n: number): void {
    session.grantReward({ ink: n });
  }

  function debugGrantPoints(n: number): void {
    session.skillPoints += n;
  }

  function debugTideNow(): boolean {
    if (session.capturedStrongholds().length === 0) return false;
    if (session.tide.active) session.resolveTide(false);
    session.startTide();
    return session.tide.active;
  }

  function debugResolveTide(defended = true): void {
    if (session.tide.active) session.resolveTide(defended);
  }

  function debugCapture(id: StrongholdId): boolean {
    const st = session.strongholds[id];
    if (!st || session.quest.stage < RECAPTURE_STAGE) return false;
    session.items.ink = Math.max(session.items.ink, INK_CAPTURE_COST);
    for (const m of session.monsters) {
      if (m.role === 'guard' && m.strongholdId === id && !m.dead) {
        m.dead = true;
        m.respawnT = Infinity;
      }
    }
    session.anchorId = id;
    session.captureStronghold(id);
    session.anchorId = null;
    return st.captured;
  }

  function debugEnterDungeon(): void {
    session.enterDungeon();
  }

  function debugExitDungeon(): void {
    session.exitDungeon(false);
  }

  function debugBossHp(hp: number): void {
    if (session.dungeon?.boss) session.dungeon.boss.hp = hp;
  }

  function debugKillBoss(): void {
    const b = session.dungeon?.boss;
    if (b) {
      b.bossActive = true;
      session.onBossDefeated(b);
    }
  }

  function debugImportSave(text: string, slot = 0): boolean {
    return session.importSaveText(text, slot);
  }

  function debugExportText(slot: number): string | null {
    const d = readSlot(slot);
    return d ? JSON.stringify(d) : null;
  }

  function debugCollectSave(): SaveData {
    return session.collectSave(session.activeSlot ?? 0);
  }

  function debugDefaultSave(slot = 0): SaveData {
    return defaultSave(slot);
  }

  function debugNormalizeSave(raw: unknown): SaveData {
    return normalizeSave(raw);
  }

  function debugSetPlayerHp(hp: number, mp?: number): void {
    session.player.hp = Math.max(1, Math.min(session.player.maxHp, hp));
    if (mp !== undefined) session.player.mp = Math.max(0, Math.min(session.player.maxMp, mp));
  }

  /** v1.6 验收：直接授予/装备武器（不经过金币流程） */
  function debugGiveWeapon(id: WeaponId, equip = true): void {
    if (!session.ownedWeapons.includes(id)) session.ownedWeapons.push(id);
    session.equipment.sword = true;
    session.flags.swordBought = true;
    if (equip) session.equipment.weapon = id;
  }

  /** v1.6 验收：直接设置技能槽（0/1/2） */
  function debugSetSlot(slot: number, id: ActiveSkillId): void {
    if (slot < 0 || slot > 2) return;
    session.skillSlots[slot] = id;
  }

  /** v1.6 验收：在玩家面前生成一只测试魔物 */
  function debugSpawnMonster(kind: MonsterKind = 'goblin', dx = 30, dy = 0, hp = 40): Monster {
    const m = session.createMonster(kind, session.player.x + dx, session.player.y + dy, 'normal', { hp });
    if (session.inDungeon && session.dungeon) session.dungeon.monsters.push(m);
    else session.monsters.push(m);
    return m;
  }

  /** v1.6 验收：当前锁定目标名（无锁定返回 null） */
  function debugLockName(): string | null {
    return session.lockTarget && !session.lockTarget.dead ? session.lockTarget.name : null;
  }

  function debugSaveNow(): void {
    session.saveNow();
  }
  return {
    debugStart,
    debugDropRates,
    debugWarp,
    debugCamera,
    debugCameraClear,
    debugTalk,
    debugObject,
    debugPanel,
    debugPause,
    debugClock,
    debugSetStage,
    debugPlay,
    debugNewGame,
    debugFinishPrologue,
    debugSkipPrologueRect,
    debugLoadSlot,
    debugOpenSlots,
    debugSetDayHour,
    debugGrantInk,
    debugGrantPoints,
    debugTideNow,
    debugResolveTide,
    debugCapture,
    debugEnterDungeon,
    debugExitDungeon,
    debugBossHp,
    debugKillBoss,
    debugImportSave,
    debugExportText,
    debugCollectSave,
    debugDefaultSave,
    debugNormalizeSave,
    debugSetPlayerHp,
    debugGiveWeapon,
    debugSetSlot,
    debugSpawnMonster,
    debugLockName,
    debugSaveNow,
  };
}
