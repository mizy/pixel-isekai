import type { Particle } from '../../data';
import type { CpuArena } from '../../memory';

// One dense prefix, oldest first. Stable compaction preserves alpha compositing order.
export function createParticleCloud(arena: CpuArena, capacity: number) {
  const columns = Array.from({ length: 8 }, () => arena.column(Float32Array, capacity));
  const [x, y, vx, vy, gravity, size, life, maxLife] = columns;
  const colors = Array<string>(capacity).fill('');
  let count = 0;
  function retain(n: number) {
    if (!Number.isInteger(n) || n < 0) throw new RangeError('Invalid particle limit');
    if (n >= count) return;
    for (const column of columns) column.copyWithin(0, count - n, count);
    colors.copyWithin(0, count - n, count);
    colors.fill('', n, count);
    count = n;
  }
  function spawn(p: Readonly<Particle>) {
    if (count === capacity) retain(capacity - 1);
    const i = count++;
    x[i] = p.x;
    y[i] = p.y;
    vx[i] = p.vx;
    vy[i] = p.vy;
    gravity[i] = p.gravity;
    size[i] = p.size;
    life[i] = p.life;
    maxLife[i] = p.maxLife;
    colors[i] = p.color;
  }
  function advance(dt: number) {
    let to = 0;
    for (let i = 0; i < count; i++) {
      life[i] -= dt;
      if (life[i] <= 0) continue;
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
      vy[i] += gravity[i] * dt;
      if (i !== to) {
        for (const column of columns) column[to] = column[i];
        colors[to] = colors[i];
      }
      to++;
    }
    colors.fill('', to, count);
    count = to;
  }
  function visit(draw: (x: number, y: number, size: number, color: string, opacity: number) => void) {
    for (let i = 0; i < count; i++) draw(x[i], y[i], size[i], colors[i], Math.min(1, life[i] / maxLife[i]));
  }
  return Object.freeze({ spawn, advance, visit, retain, clear: () => retain(0), size: () => count });
}
