import { createPlayerMotion, createPlayerVitals, PLAYER_MOTION_FIELDS } from '../../characters';
import { createPlayerCooldowns } from '../../combat';
import { createCpuArena, type CpuArena } from '../../memory';
import { ACTIVE_SKILL_IDS, STRONGHOLDS, type StrongholdId, type StrongholdSave } from '../../data';
import { createProgression } from '../../progression';
import { freshFlags } from '../../story';
import type { PlayerState } from './rules';

export { freshFlags };

export function createPlayerRuntime(arena: CpuArena, preview = false) {
  const movement = createPlayerMotion(arena);
  const health = createPlayerVitals(arena);
  const timers = createPlayerCooldowns(arena);
  function reset(spawn: { x: number; y: number }, maxHp?: number) {
    if (maxHp !== undefined && (!Number.isFinite(maxHp) || maxHp < 1)) throw new Error('Invalid player reset');
    const { debugSet, ...commands } = movement.reset(spawn);
    const motion = Object.freeze(commands);
    const vitals = health.reset(maxHp);
    const cooldowns = timers.reset();
    const progression = createProgression();
    const player = { phase: 0 };
    for (const key of ['level', 'exp', 'expNext'] as const) {
      Object.defineProperty(player, key, { enumerable: true, get: () => progression.read()[key] });
    }
    // Keep legacy debug assignments on the application object only.
    for (const key of PLAYER_MOTION_FIELDS) {
      Object.defineProperty(player, key, {
        enumerable: true,
        get: () => motion.read(key),
        set: !preview ? undefined : (value: PlayerState[typeof key]) => debugSet(key, value),
      });
    }
    for (const key of ['hp', 'mp', 'maxHp', 'maxMp'] as const) {
      Object.defineProperty(player, key, {
        enumerable: true,
        get: () => vitals.read(key),
        set: !preview ? undefined : (value: number) => vitals.debugSet(key, value),
      });
    }
    function timer(id: Parameters<typeof cooldowns.remaining>[0]) {
      return {
        enumerable: true,
        get: () => cooldowns.remaining(id),
        set: !preview ? undefined : (value: number) => cooldowns.start(id, value),
      };
    }
    const skillCd = {};
    for (const id of ACTIVE_SKILL_IDS) Object.defineProperty(skillCd, id, timer(id));
    Object.defineProperties(player, {
      attackCd: timer('attack'),
      castCd: timer('fire'),
      rewriteCd: timer('rewrite'),
      skillCd: { enumerable: true, value: Object.freeze(skillCd) },
    });
    Object.freeze(player);
    return { player: player as PlayerState, motion, vitals, cooldowns, progression };
  }
  function dispose() {
    movement.dispose();
    health.dispose();
    timers.dispose();
  }
  return { reset, dispose };
}

// makePlayer also supports detached preview actors outside the live run.
export function playerAt(spawn: { x: number; y: number }, maxHp: number): PlayerState {
  return createPlayerRuntime(createCpuArena(512)).reset(spawn, maxHp).player;
}

export function freshStrongholds(): Record<StrongholdId, StrongholdSave> {
  const out = {} as Record<StrongholdId, StrongholdSave>;
  for (const s of STRONGHOLDS) {
    out[s.id] = {
      captured: false,
      stability: 0,
      anchorLevel: 1,
      nextYieldAbs: 0,
      lastTideAbs: -999,
      supplyReadyAbs: 0,
    };
  }
  return out;
}
