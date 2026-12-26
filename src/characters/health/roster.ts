import { createCpuArena, createPool, type Handle } from '../../memory';

export function createCharacters(capacity: number) {
  const arena = createCpuArena(capacity * 28);
  const pool = createPool(arena, capacity);
  const hp = arena.column(Int32Array, capacity);
  const x = arena.column(Float32Array, capacity);
  const y = arena.column(Float32Array, capacity);
  function spawn(health: number, px: number, py: number) {
    if (!Number.isInteger(health) || health <= 0 || health > 0x7fffffff || ![px, py].every(Number.isFinite))
      return null;
    const id = pool.acquire();
    if (!id) return null;
    hp[id.slot] = health;
    x[id.slot] = px;
    y[id.slot] = py;
    return id;
  }
  function health(id: Handle) {
    return pool.has(id) ? hp[id.slot] : undefined;
  }
  function applyDamage(id: Handle, amount: number) {
    const current = health(id);
    if (!current || !Number.isSafeInteger(amount) || amount <= 0) return null;
    const damage = Math.min(current, amount);
    hp[id.slot] -= damage;
    return damage;
  }
  return Object.freeze({
    spawn,
    health,
    applyDamage,
    despawn: pool.release,
    position: (id: Handle) => (pool.has(id) ? Object.freeze({ x: x[id.slot], y: y[id.slot] }) : undefined),
    dispose: arena.reset,
  });
}
