import { createMonsterRoster } from '../../characters';
import { createProjectileRoster } from '../../combat';
import type { Monster, Projectile } from '../../data';
import type { CpuArena } from '../../memory';

// The session keeps the plain Monster and Projectile shapes for saves, debug
// tools and painting. Numeric columns and handle recycling live in the
// characters and combat domains; this adapter only enrolls local compatibility
// objects, forwards explicit domain commands and exposes read-only counts.
// No raw rows, columns or handles leave this module.
export function createEntities(arena: CpuArena) {
  const monsters = createMonsterRoster(arena, 1024);
  const shots = createProjectileRoster(arena, 1024);
  let monsterPeak = 0,
    projectilePeak = 0;
  function monster(value: Monster) {
    const result = monsters.attach(value);
    monsterPeak = Math.max(monsterPeak, monsters.size());
    return result;
  }
  function projectile(value: Projectile) {
    const result = shots.attach(value);
    projectilePeak = Math.max(projectilePeak, shots.size());
    return result;
  }
  return Object.freeze({
    monster,
    projectile,
    peaks: () => Object.freeze({ monsters: monsterPeak, projectiles: projectilePeak }),
    damageMonster: monsters.damage,
    monsterActions: monsters.actions,
    advanceMonsterLife: monsters.advanceLife,
    retireMonster: monsters.retire,
    advanceMonsterTimers: monsters.advanceTimers,
    consumeMonsterStun: monsters.consumeStun,
    defeatMonster: monsters.defeat,
    suppressMonster: monsters.suppress,
    resumeMonsterRespawn: monsters.resumeRespawn,
    monsterCount: monsters.size,
    projectileCount: shots.size,
    monsterTracked: monsters.has,
    projectileTracked: shots.has,
    advanceProjectile: shots.advance,
    contactProjectile: shots.contact,
    sync: (world: readonly Monster[], flight: readonly Projectile[], dungeon?: readonly Monster[]) => {
      monsters.sync(world, dungeon);
      monsterPeak = Math.max(monsterPeak, monsters.size());
      shots.sync(flight);
      projectilePeak = Math.max(projectilePeak, shots.size());
    },
    dispose: () => {
      monsters.releaseAll();
      shots.releaseAll();
    },
  });
}
