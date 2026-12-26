import { createMonsterActions, type MonsterActions } from './actions';
import type { Monster } from '../../data';
import { createRowPool, type CpuArena } from '../../memory';

/** Numeric monster columns owned by characters while a monster is enrolled. */
export const MONSTER_NUMERIC_FIELDS = Object.freeze([
  'x',
  'y',
  'hp',
  'attackCd',
  'attackT',
  'castT',
  'stunT',
  'idleT',
  'hurtT',
  'flashT',
  'animT',
  'targetX',
  'targetY',
] as const);

export type MonsterNumericField = (typeof MONSTER_NUMERIC_FIELDS)[number];

export interface MonsterDamageReceipt {
  readonly damage: number;
  readonly hp: number;
  readonly lethal: boolean;
}

export type MonsterImpactReceipt = MonsterDamageReceipt & Pick<MonsterActions, 'receiveHit' | 'finishHit'>;

type Impact = Parameters<MonsterActions['receiveHit']>[0] & Readonly<{
  displacement: Parameters<MonsterActions['finishHit']>[0];
  stunT: number | null;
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
  const pool = createRowPool<MonsterNumericField, Monster>(arena, capacity, MONSTER_NUMERIC_FIELDS, 'readonly');
  const { attach, has, size } = pool;
  // Each command set belongs to one continuous enrollment, including across sync calls.
  const commands = new Map<Monster, MonsterActions>();
  function actions(monster: Monster): MonsterActions | null {
    if (!has(monster) || monster.dead) return null;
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
    commands.delete(monster);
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
      scope.receiveHit({ hurtT, flashT, crit });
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
    pool.write(monster, 'attackT', Math.max(0, monster.attackT - dt));
    if (scene === 'world') pool.write(monster, 'castT', 0);
    for (const key of ['hurtT', 'flashT'] as const) {
      pool.write(monster, key, Math.max(0, pool.read(monster, key) - dt));
    }
    return true;
  }
  function consumeStun(monster: MonsterEntry, dt: number) {
    if (!has(monster) || !Number.isFinite(dt) || dt < 0 || !(monster.stunT && monster.stunT > 0))
      return false;
    pool.write(monster, 'stunT', Math.max(0, monster.stunT - dt));
    monster.moving = false;
    if (monster.role === 'boss') {
      monster.bossTelegraph = 0;
      monster.bossMove = null;
    }
    return true;
  }
  function defeat(monster: MonsterEntry, permanent: boolean) {
    if (!has(monster) || monster.dead) return false;
    commands.delete(monster);
    monster.dead = true;
    pool.write(monster, 'hp', 0);
    monster.respawnT =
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
    commands.delete(monster);
    monster.dead = true;
    pool.write(monster, 'hp', 0);
    monster.respawnT = Infinity;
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
    monster.respawnT = delay;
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
      monster.respawnT = respawnT;
      if (respawnT <= 0) {
        if (suppressed) {
          monster.respawnT = Infinity;
          return snapshot('dead', monster);
        }
        monster.dead = false;
        pool.write(monster, 'hp', monster.maxHp);
        pool.write(monster, 'x', monster.homeX);
        pool.write(monster, 'y', monster.homeY);
        monster.moving = false;
        pool.write(monster, 'flashT', 0.25);
        pool.write(monster, 'attackCd', 0.6);
        pool.write(monster, 'stunT', 0);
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
    commands.delete(monster);
    monster.dead = true;
    monster.respawnT = Infinity;
    return snapshot('retired', monster);
  }
  return Object.freeze({
    attach: (value: Monster): Readonly<Monster> => attach(value),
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
