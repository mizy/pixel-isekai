import { validSlot } from '../../saves';
import { sessionPort } from './ports';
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
import { defaultSave, normalizeSave, type SaveData } from '../../saves';
import { SKIP_RECT } from '../../scenes';
import { MAX_STAGE, RECAPTURE_STAGE } from './rules';

export const playtestControlsPort = sessionPort(
  ['quest', 'day', 'slots', 'tide', 'camera', 'conversation', 'entities', 'lockTarget', 'motion',
    'player', 'npcs', 'inDungeon', 'dungeon', 'rng', 'gear', 'worldClock', 'panelTab', 'focus',
    'pauseSel', 'inventory', 'quests', 'progression', 'strongholds', 'story', 'monsters',
    'createMonster', 'interactables', 'cam', 'startNewGame', 'loadSlot', 'openSlots',
    'activeSlot', 'saveNow', 'finishPrologue', 'vitals', 'items', 'collectSave',
    'capturedStrongholds', 'importSaveText', 'nextTideAbsTime', 'startTide',
    'captureStronghold', 'interact', 'exitDungeon', 'onBossDefeated', 'resolveTide',
    'grantReward', 'openNpcDialogue', 'enterDungeon', 'startRun', 'jump', 'startJump', 'armJumpAttack', 'cancelJump'],
  ['nextTideAbs', 'anchorId', 'mode', 'debugCamPos'],
);

export function createPlaytestControls(
  session: ReturnType<typeof playtestControlsPort>,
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
    const rng = session.rng.dropProbe();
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
    session.motion.relocate({ x: tx * TILE + 8, y: tz * TILE + 8 });
    session.camera.move(Math.max(0, Math.min(WORLD - W, session.player.x - W / 2)), Math.max(0, Math.min(WORLD - H, session.player.y - H / 2)));
  }

  /** 仅验收截图用：锁定镜头位置（不改变玩家/碰撞/玩法）；debugCameraClear 解除 */
  function debugCamera(x: number, y: number): void {
    session.debugCamPos = { x: Math.max(0, Math.min(WORLD - W, x)), y: Math.max(0, Math.min(WORLD - H, y)) };
    session.camera.move(session.debugCamPos.x, session.debugCamPos.y);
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
      session.motion.relocate({x:it.x,y:it.y});
      session.interact(it);
    }
  }

  function debugPanel(tab: 0 | 1 | 2 | 3 | 4): void {
    session.focus.select('panel', tab);
    session.mode = 'panel';
  }

  function debugPause(sel = 0): void {
    session.focus.select('pause', sel);
    session.mode = 'pause';
  }

  function debugClock(h: number): void {
    session.worldClock.set(session.day,h);
  }

  function debugSetStage(stage: number): void {
    session.quests.restore({ ...session.quest, stage: Math.max(0, Math.min(MAX_STAGE, stage)) });
  }

  function debugPlay(): void {
    session.mode = 'play';
    session.conversation.close();
  }

  function debugNewGame(slot = 0, skipPrologue = false): void {
    if (!validSlot(slot)) return;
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
    session.worldClock.set(day,hour);
    session.nextTideAbs = session.nextTideAbsTime();
  }

  function debugGrantInk(n: number): void {
    session.grantReward({ ink: n });
  }

  function debugGrantPoints(n: number): void {
    session.progression.grantPoints(n);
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
    session.inventory.grant({ ink: INK_CAPTURE_COST - session.items.ink });
    for (const m of session.monsters) {
      if (m.role === 'guard' && m.strongholdId === id && !m.dead) {
        session.entities.retireMonster(m);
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
    const boss = session.dungeon?.boss;
    if (boss) session.entities.monsterActions(boss)?.bossActions()?.debugHealth(hp);
  }

  function debugKillBoss(): void {
    const b = session.dungeon?.boss;
    if (b && session.entities.monsterActions(b)?.bossActions()?.activate()) {
      session.onBossDefeated(b);
    }
  }

  function debugImportSave(text: string, slot = 0): boolean {
    return session.importSaveText(text, slot);
  }

  function debugExportText(slot: number): string | null {
    const d = session.slots.readSlot(slot);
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
    session.vitals.debugHealth(hp, mp);
  }

  /** v1.6 验收：直接授予/装备武器（不经过金币流程） */
  function debugGiveWeapon(id: WeaponId, equip = true): void {
    if (session.gear.grantWeapon(id, equip)) session.story.buySword();
  }

  /** v1.6 验收：直接设置技能槽（0/1/2） */
  function debugSetSlot(slot: number, id: ActiveSkillId): void {
    session.progression.debugSetSlot(slot, id);
  }

  /** v1.6 验收：在玩家面前生成一只测试魔物 */
  function debugSpawnMonster(kind: MonsterKind = 'goblin', dx = 30, dy = 0, hp = 40): Monster | null {
    if (!session.entities.canSpawnMonsters(1)) return null;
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

  /** 试玩验收：跳跃执行器只读快照（起跳、空中普攻、落地均走真实命令） */
  function debugJumpState(): Readonly<{
    airborne: boolean; armed: boolean; t: number; total: number; tx: number; ty: number;
    invulnT: number; x: number; y: number; recoverT: number; attackT: number; mp: number;
  }> {
    const j = session.jump;
    const p = session.player;
    return Object.freeze({
      airborne: !!j,
      armed: !!j?.attack,
      t: j?.t ?? 0,
      total: j?.total ?? 0,
      tx: j?.tx ?? 0,
      ty: j?.ty ?? 0,
      invulnT: p.invulnT,
      x: p.x,
      y: p.y,
      recoverT: p.recoverT,
      attackT: p.attackT,
      mp: p.mp,
    });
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
    debugJumpState,
    debugSaveNow,
  };
}
