import { LAUNCH_TIME } from '../../data';
import { ELITE_STRIKE, FIELD_BOSSES, KING_TIMING, isKingCue, wildKind } from '../../data';
import { createMonsterActions, isKnightHit, type MonsterActions } from './actions';
import type { Monster } from '../../data';
import { createEnrollments } from './enrollment';
import { type CpuArena } from '../../memory';

export { MONSTER_NUMERIC_FIELDS, type MonsterNumericField } from './enrollment';

export interface MonsterDamageReceipt {
  readonly damage: number;
  readonly hp: number;
  readonly lethal: boolean;
}

export type MonsterImpactReceipt = MonsterDamageReceipt & Pick<MonsterActions, 'receiveHit' | 'finishHit'>;

type Impact = Parameters<MonsterActions['receiveHit']>[0] & Readonly<{
  displacement: Parameters<MonsterActions['finishHit']>[0];
  stunT: number | null;
  launch?: boolean;
  collision: Parameters<MonsterActions['finishHit']>[2];
}>;

export type MonsterLifeOutcome = 'active' | 'dead' | 'respawned' | 'suppressed' | 'retired';

/** Frozen snapshot returned by the death countdown, respawn, suppression and retire commands. */
export interface MonsterLifeResult {
  readonly outcome: MonsterLifeOutcome;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly respawnT: number;
}

// The roster owns death and respawn alongside the pooled timers.
type MonsterEntry = Monster & {
  dead: boolean;
  respawnT: number;
  moving: boolean;
  stunT?: number;
  maxHp: number;
  homeX: number;
  homeY: number;
};

export function createMonsterRoster(arena: CpuArena, capacity = 1024) {
  const pool = createEnrollments(arena, capacity);
  const { attach, has, size } = pool;
  // Each command set belongs to one continuous enrollment, including across sync calls.
  const commands = new Map<Monster, MonsterActions>();
  function actions(monster: Monster): MonsterActions | null {
    if (!has(monster) || monster.dead) return null;
    monster = pool.row(monster);
    const cached = commands.get(monster);
    if (cached) return cached;
    const scope: MonsterActions = createMonsterActions(
      monster, () => commands.get(monster) === scope && has(monster),
      (key, value) => pool.write(monster, key, value),
    );
    commands.set(monster, scope);
    return scope;
  }
  function release(monster: Monster) {
    if (!has(monster)) return false;
    commands.delete(pool.row(monster));
    return pool.release(monster);
  }
  function releaseAll() {
    commands.clear();
    pool.releaseAll();
  }
  function sync(world: readonly Monster[], dungeon?: readonly Monster[]) {
    try {
      pool.sync(world, dungeon);
    } finally {
      for (const m of commands.keys()) if (!has(m)) commands.delete(m);
    }
  }
  function damage(monster: Monster, amount: number, mode: 'impact'): MonsterImpactReceipt | null;
  function damage(monster: Monster, amount: number, mode?: Impact): MonsterDamageReceipt | null;
  function damage(monster: Monster, amount: number, mode?: 'impact' | Impact) {
    if (!Number.isFinite(amount) || amount <= 0 || !has(monster) || monster.dead) return null;
    const previous = pool.read(monster, 'hp');
    if (!Number.isFinite(previous) || !(previous > 0)) return null;
    if (mode && mode !== 'impact') {
      const { hurtT, flashT, displacement, stunT, collision, crit } = mode;
      if (![hurtT, flashT].every(t => Number.isFinite(t) && t >= 0) ||
          (displacement && (!Number.isFinite(displacement.dx) || !Number.isFinite(displacement.dy)))) return null;
      const scope = actions(monster);
      if (!scope || !scope.finishHit(displacement, stunT, collision, previous)) return null;
      if (mode.launch && stunT && previous>amount) pool.row(monster).launchT=LAUNCH_TIME;
      scope.receiveHit({ hurtT, flashT, crit, guarded:mode.guarded });
    }
    const hp = previous - amount;
    pool.write(monster, 'hp', hp);
    const result = { damage: amount, hp, lethal: hp <= 0 };
    if (mode !== 'impact') return Object.freeze(result);
    const { receiveHit, finishHit } = actions(monster)!;
    return Object.freeze({ ...result, receiveHit, finishHit });
  }
  function advanceTimers(monster: MonsterEntry, dt: number, scene: 'world' | 'dungeon') {
    if (!has(monster) || !Number.isFinite(dt) || dt < 0 || (scene === 'dungeon' && monster.dead))
      return false;
    const landed = monster.kind === 'slime' && !monster.fieldBoss && monster.attackT > 0 && monster.attackT <= dt;
    const slammed = monster.kind === 'goblin_king' && (monster.bossSlamT ?? 0) > 0 && monster.bossSlamT! <= dt;
    // Committed strikes sample both sides of the landing threshold before committing timers.
    if ((monster.kind !== 'forest_wolf' && !monster.fieldBoss && !wildKind(monster.kind)) || scene !== 'world') {
      pool.write(monster, 'attackT', Math.max(0, monster.attackT - dt));
      if (scene === 'world') pool.write(monster, 'castT', 0);
    }
    if (monster.eliteCancelAge != null) {
      const age = monster.eliteCancelAge + dt;
      pool.row(monster).eliteCancelAge = age < 1 && monster.stunT ? age : undefined;
    }
    if (monster.bossSlamT) pool.row(monster).bossSlamT = Math.max(0, monster.bossSlamT - dt);
    if (monster.wildReaction) {
      const age=(monster.reactionAge??0)+dt;
      const row=pool.row(monster);
      // Allow for rounding when 24 fixed ticks of 1/60 land just below 0.4.
      const cue = monster.wildReaction;
      const duration = cue === 'pursuit' ? Infinity : isKingCue(cue) ? KING_TIMING.cue[cue]
        : cue === 'elite_attack' ? ELITE_STRIKE.animation
        : cue === 'settle' && monster.fieldBoss ? FIELD_BOSSES[monster.fieldBoss].recovery : 1;
      const expired = cue === 'stagger' ? !(monster.stunT && monster.stunT > 0)
        : isKnightHit(cue) ? monster.hurtT <= dt : age + Number.EPSILON >= duration;
      if (expired && cue === 'elite_attack' && monster.kind !== 'forest_wolf' && !monster.hurtT) {
        row.wildReaction = 'settle';
        row.reactionAge = 0;
      } else {
        if (expired) row.wildReaction = undefined;
        row.reactionAge = row.wildReaction ? (cue === 'pursuit' ? Math.min(1, age) : age) : undefined;
      }
    }
    if ((landed || slammed) && !monster.dead && !monster.stunT && !monster.hurtT && !monster.wildReaction) {
      const row = pool.row(monster);
      row.wildReaction = 'settle';
      row.reactionAge = 0;
    }
    if (monster.launchT) pool.row(monster).launchT=Math.max(0,monster.launchT-dt);
    for (const key of ['hurtT', 'flashT'] as const) {
      pool.write(monster, key, Math.max(0, pool.read(monster, key) - dt));
    }
    return true;
  }
  function consumeStun(monster: MonsterEntry, dt: number) {
    if (!has(monster) || !Number.isFinite(dt) || dt < 0 || !(monster.stunT && monster.stunT > 0))
      return false;
    pool.write(monster, 'stunT', Math.max(0, monster.stunT - dt));
    pool.row(monster).moving = false;
    if (!monster.stunT) pool.row(monster).eliteCancelAge = undefined;
    if ((monster.eliteWindup ?? 0) > 0) pool.row(monster).eliteWindup = 0;
    if (monster.wildReaction === 'elite_attack' || isKingCue(monster.wildReaction) ||
        (monster.wildReaction === 'stagger' && !monster.stunT)) {
      const row = pool.row(monster);
      row.wildReaction = undefined;
      row.reactionAge = undefined;
    }
    if (monster.role === 'boss') {
      pool.row(monster).bossTelegraph = 0;
      pool.row(monster).bossMove = null;
    }
    return true;
  }
  function defeat(monster: MonsterEntry, permanent: boolean) {
    if (!has(monster) || monster.dead) return false;
    commands.delete(pool.row(monster));
    pool.clearCues(monster);
    pool.row(monster).dead = true;
    if (monster.secondPounce) pool.row(monster).secondPounce = false;
    if (monster.eliteWindup !== undefined) pool.row(monster).eliteWindup = 0;
    pool.write(monster, 'hp', 0);
    pool.row(monster).respawnT =
      permanent || monster.role === 'tide' || monster.role === 'boss'
        ? Infinity
        : monster.role === 'guard'
          ? 12
          : 17;
    return true;
  }
  function suppress(monster: MonsterEntry) {
    if (!has(monster)) return false;
    const alive = !monster.dead;
    commands.delete(pool.row(monster));
    pool.clearCues(monster);
    pool.row(monster).dead = true;
    if (monster.eliteWindup !== undefined) pool.row(monster).eliteWindup = 0;
    pool.write(monster, 'hp', 0);
    pool.row(monster).respawnT = Infinity;
    return alive;
  }
  function resumeRespawn(monster: MonsterEntry, delay: number) {
    if (
      !has(monster) ||
      !monster.dead ||
      monster.respawnT !== Infinity ||
      monster.role !== 'normal' ||
      !Number.isFinite(delay) ||
      delay < 0
    )
      return false;
    pool.row(monster).respawnT = delay;
    return true;
  }
  function snapshot(outcome: MonsterLifeOutcome, monster: MonsterEntry): MonsterLifeResult {
    return Object.freeze({
      outcome,
      x: pool.read(monster, 'x'),
      y: pool.read(monster, 'y'),
      hp: pool.read(monster, 'hp'),
      respawnT: monster.respawnT,
    });
  }
  // Death countdown / respawn / suppression command. The caller supplies explicit
  // read-only facts (suppressed, allowAliveSuppression); no callbacks, session or
  // raw rows cross the boundary. Expired objects are rejected with null and untouched.
  function advanceLife(
    monster: MonsterEntry,
    dt: number,
    suppressed: boolean,
    allowAliveSuppression: boolean,
  ): MonsterLifeResult | null {
    if (!has(monster) || !Number.isFinite(dt) || dt < 0) return null;
    if (monster.dead) {
      if (monster.respawnT === Infinity) return snapshot('dead', monster);
      const respawnT = monster.respawnT - dt;
      pool.row(monster).respawnT = respawnT;
      if (respawnT <= 0) {
        if (suppressed) {
          pool.row(monster).respawnT = Infinity;
          return snapshot('dead', monster);
        }
        pool.row(monster).dead = false;
        pool.write(monster, 'hp', monster.maxHp);
        pool.write(monster, 'x', monster.homeX);
        pool.write(monster, 'y', monster.homeY);
        pool.row(monster).moving = false;
        pool.clearAction(monster);
        pool.write(monster, 'flashT', 0.25);
        if (monster.kind === 'forest_wolf' || monster.fieldBoss || wildKind(monster.kind))
          pool.write(monster,'idleT',0);
        pool.write(monster, 'attackCd', 0.6);
        pool.write(monster, 'stunT', 0);
        if (monster.launchT) pool.row(monster).launchT=0;
        if (monster.eliteWindup !== undefined) pool.row(monster).eliteWindup = 0;
        return snapshot('respawned', monster);
      }
      return snapshot('dead', monster);
    }
    if (allowAliveSuppression && suppressed) {
      suppress(monster);
      return snapshot('suppressed', monster);
    }
    return snapshot('active', monster);
  }
  // Permanently stops the respawn cycle (tide eraser whose stronghold is gone)
  // without touching hp, position or timers.
  function retire(monster: MonsterEntry): MonsterLifeResult | null {
    if (!has(monster)) return null;
    commands.delete(pool.row(monster));
    pool.clearCues(monster);
    pool.row(monster).dead = true;
    pool.row(monster).respawnT = Infinity;
    return snapshot('retired', monster);
  }
  return Object.freeze({
    attach,
    id: pool.id,
    resetRun() { releaseAll(); pool.resetIds(); },
    revokeActions() {
      // An area can retain its residents for the return trip. A pending
      // strike belongs to the old scene, not to the next player visit.
      for (const m of commands.keys()) {
        if (!has(m) || m.dead) continue;
        pool.clearAction(m);
      }
      commands.clear();
    },
    sync,
    release,
    releaseAll,
    has,
    size,
    damage,
    actions,
    advanceLife,
    retire,
    advanceTimers,
    consumeStun,
    defeat,
    suppress,
    resumeRespawn,
  });
}

export type MonsterRoster = ReturnType<typeof createMonsterRoster>;
