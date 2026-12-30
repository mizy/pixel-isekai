import { createDepartures } from './departures';
import type { Assets } from '../../assets';
import { createMonsterRoster } from '../../characters';
import { createProjectileRoster } from '../../combat';
import type { Monster, Projectile } from '../../data';
import type { CpuArena } from '../../memory';

// The session keeps the plain Monster and Projectile shapes for saves, debug
// tools and painting. Numeric columns and handle recycling live in the
// characters and combat domains; this adapter only enrolls local compatibility
// objects, forwards explicit domain commands and exposes read-only counts.
// No raw rows, columns or handles leave this module.
const CAPACITY = 1024;

export function createEntities(arena: CpuArena, generation = () => 0, sprites?: Assets['sprites']) {
  const exits = createDepartures(sprites);
  const projectileIds = new WeakMap<Projectile, number>();
  let nextProjectileId = 1;
  const issued = new WeakMap<object, number>();
  const monsters = createMonsterRoster(arena, CAPACITY);
  const guidance = new WeakMap<Projectile, { target: Monster; enrollment: ReturnType<typeof monsters.actions> }>();
  const shots = createProjectileRoster(arena, CAPACITY);
  let pendingFire: (() => boolean) | undefined;
  let disposed = false;
  let reserved = 0;
  function canSpawnMonsters(count: number, replacing: readonly Monster[] | 'all' = []) {
    if (disposed || !Number.isSafeInteger(count) || count < 0) return false;
    if (replacing === 'all') return count <= CAPACITY;
    const released = replacing.length ? new Set(replacing.filter(monsters.has)).size : 0;
    return monsters.size() - released + count <= CAPACITY;
  }
  function projectileLimit() {
    if (pendingFire && !pendingFire()) pendingFire = undefined;
    return CAPACITY - reserved - (pendingFire ? 1 : 0);
  }
  function canSpawnProjectiles(count: number) {
    return !disposed && Number.isSafeInteger(count) && count >= 0 &&
      shots.size() + count <= projectileLimit();
  }
  // The windup owns one slot until execution clears pendingSkill, or scene
  // reset cancels it. No placeholder projectile enters collision or sync.
  function reserveFire(isPending: () => boolean) {
    if (!canSpawnProjectiles(1) || pendingFire) return false;
    pendingFire = isPending;
    return true;
  }
  // Hold the full batch while its factory consumes combat RNG. No partial
  // volley is visible to the scene or to a nested spawn.
  const volleys = new WeakMap<Projectile, { source: Monster }>();
  function spawnProjectiles(count: number, make: (index: number) => Projectile, source?: Monster) {
    if (!canSpawnProjectiles(count)) return null;
    const scene = generation();
    reserved += count;
    let batch: Projectile[];
    try {
      const inputs = shots.validateIncoming(Array.from({ length: count }, (_, i) => make(i)));
      // Stage the entire volley before acquiring a single slot. The producer
      // cannot retain access to a live shot or alter its defaults after spawn.
      batch = inputs.map(({ x, y, vx, vy, life, trail, owner, element, kind, dmg, crit, target }) =>
        ({ x, y, vx, vy, life, trail, owner, element, kind, dmg, crit, target }));
      shots.validateIncoming(batch);
    } finally {
      reserved -= count;
    }
    if (disposed || generation() !== scene || !canSpawnProjectiles(count)) return null;
    const live = batch.map(projectile);
    if (source) {
      const volley = { source };
      for (const shot of live) volleys.set(shot, volley);
    }
    return live;
  }
  let monsterPeak = 0,
    projectilePeak = 0;
  function monster(value: Monster) {
    monsters.attach(value);
    monsterPeak = Math.max(monsterPeak, monsters.size());
    return value as Readonly<Monster>;
  }
  function projectile(value: Projectile) {
    if (!shots.has(value) && !canSpawnProjectiles(1)) throw new RangeError('Session entity capacity exceeded');
    const fresh = !shots.has(value);
    if (fresh) shots.validateIncoming([value]);
    const target = value.target;
    // Target identity stays in this run. Never publish the actor through a shot.
    const result = shots.attach(target ? { ...value, target: undefined } : value);
    if (fresh) projectileIds.set(result, nextProjectileId++);
    if (fresh && !issued.has(result)) issued.set(result, generation());
    if (fresh && target) guidance.set(result, { target, enrollment: monsters.actions(target) });
    projectilePeak = Math.max(projectilePeak, shots.size());
    return result;
  }
  return Object.freeze({
    canSpawnMonsters,
    canSpawnProjectiles,
    reserveFire,
    spawnProjectiles,
    volleyOf: (shot: Projectile) => volleys.get(shot),
    resetRun() {
      exits.clear();
      monsters.resetRun();
      shots.releaseAll();
      nextProjectileId = 1;
      pendingFire = undefined;
    },
    revokeMonsterActions: monsters.revokeActions,
    releaseMonster: monsters.release,
    monster,
    monsterId: monsters.id,
    projectileId: (shot: Projectile) => projectileIds.get(shot) ?? 0,
    projectile,
    peaks: () => Object.freeze({ monsters: monsterPeak, projectiles: projectilePeak }),
    damageMonster: monsters.damage,
    monsterActions: monsters.actions,
    advanceMonsterLife: monsters.advanceLife,
    retireMonster: monsters.retire,
    advanceMonsterTimers: monsters.advanceTimers,
    consumeMonsterStun: monsters.consumeStun,
    defeatMonster(m: Readonly<Monster>, permanent: boolean) {
      if (!monsters.defeat(m, permanent)) return false;
      exits.capture(m);
      return true;
    },
    motionTime: exits.time,
    exits: exits.read,
    paperAt: exits.paperAt,
    clearExits: exits.clear,
    advanceExits: exits.advance,
    suppressMonster: monsters.suppress,
    resumeMonsterRespawn: monsters.resumeRespawn,
    monsterCount: monsters.size,
    projectileCount: shots.size,
    monsterTracked: monsters.has,
    projectileTracked: shots.has,
    currentShot: (shot: object): shot is Projectile => issued.get(shot) === generation() && shots.has(shot as Projectile),
    guidedTarget(shot: Projectile) {
      const guide = guidance.get(shot);
      if (!guide || !shots.has(shot)) return null;
      const { target, enrollment } = guide;
      return enrollment && monsters.actions(target) === enrollment ? target : null;
    },
    advanceProjectile: shots.advance,
    contactProjectile: shots.contact,
    sync: (world: readonly Monster[], flight: readonly Projectile[], dungeon?: readonly Monster[]) => {
      if (disposed) return false;
      const monsterTotal = world.length + (dungeon?.length ?? 0);
      if (monsterTotal > CAPACITY && new Set([...world, ...(dungeon ?? [])]).size > CAPACITY) return false;
      const limit = projectileLimit();
      const batch = shots.validateIncoming(flight);
      if (batch.length > limit && new Set(batch).size > limit) return false;
      monsters.sync(world, dungeon);
      monsterPeak = Math.max(monsterPeak, monsters.size());
      shots.sync(batch);
      for (const shot of batch) if (!projectileIds.has(shot)) projectileIds.set(shot, nextProjectileId++);
      projectilePeak = Math.max(projectilePeak, shots.size());
      return true;
    },
    dispose: () => {
      disposed = true;
      exits.clear();
      pendingFire = undefined;
      monsters.releaseAll();
      shots.releaseAll();
    },
  });
}
