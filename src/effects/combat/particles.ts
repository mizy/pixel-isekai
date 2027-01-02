import { SPELL_EFFECTS, type SpellElement, IMPACT_SPARKS, type Particle } from '../../data';
import type { CpuArena } from '../../memory';
import { createTrailSampler, type TrailSegment, type TrailShot } from '../magic/trails';

const budget = IMPACT_SPARKS.cpu;
export type ParticlePriority = keyof typeof budget.priority;

// Keep the original arena layout. Side columns follow the same stable draw order.
export function createParticleCloud(arena: CpuArena, capacity: number) {
  const columns = Array.from({ length: 8 }, () => arena.column(Float32Array, capacity));
  const [x, y, vx, vy, gravity, size, life, maxLife] = columns;
  const ranks = new Uint8Array(capacity);
  const tokens = new Float64Array(capacity);
  const rows = [...columns, ranks, tokens];
  const colors = Array<string>(capacity).fill('');
  let count = 0;
  let disposed = false;
  let limits: typeof budget.normal | typeof budget.low | undefined;
  const spent = { distant: 0, spark: 0, trail: 0 };
  const trails = createTrailSampler((p, token) => insert(p, 'trail', token));

  function remove(start: number, length: number) {
    for (const row of rows) row.copyWithin(start, start + length, count);
    colors.copyWithin(start, start + length, count);
    colors.fill('', count - length, count);
    count -= length;
  }
  function retain(n: number) {
    if (!Number.isInteger(n) || n < 0) throw new RangeError('Invalid particle limit');
    if (n < count) remove(0, count - n);
  }
  function weakest() {
    let first = 0;
    for (let i = 1; i < count && ranks[first] > 0; i++) {
      if (ranks[i] < ranks[first]) first = i;
    }
    return first;
  }
  function setDetail(lowDetail: boolean) {
    limits = lowDetail ? budget.low : budget.normal;
    while (count > limits.live) remove(weakest(), 1);
  }
  function insert(p: Readonly<Particle>, kind: ParticlePriority, token: number) {
    if (disposed || !capacity) return;
    const rank = budget.priority[kind];
    const cheap = kind === 'distant' || kind === 'spark' || kind === 'trail';
    if (limits && cheap && spent[kind] >= limits[kind]) return;
    if (count >= Math.min(capacity, limits?.live ?? capacity)) {
      const first = weakest();
      if (ranks[first] > rank || (limits && cheap && ranks[first] === rank)) return;
      remove(first, 1);
    }
    if (limits && cheap) spent[kind]++;
    const i = count++;
    ranks[i] = rank;
    tokens[i] = token;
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
  function spawn(p: Readonly<Particle>, kind: ParticlePriority = 'spark') {
    insert(p, kind, 0);
  }
  function advance(dt: number) {
    spent.distant = spent.spark = spent.trail = 0;
    let to = 0;
    for (let i = 0; i < count; i++) {
      life[i] -= dt;
      if (life[i] <= 0) continue;
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
      vy[i] += gravity[i] * dt;
      if (i !== to) {
        for (const row of rows) row[to] = row[i];
        colors[to] = colors[i];
      }
      to++;
    }
    colors.fill('', to, count);
    count = to;
  }
  let charging: object | undefined;
  function stopCharge(cast = charging) {
    if (!cast || cast !== charging) return;
    charging = undefined;
    for (let i = count - 1; i >= 0; i--) if (tokens[i] === -1) remove(i, 1);
  }
  function charge(cast: Readonly<{ t: number; windup: number }>, hand: Readonly<{ x: number; y: number }>,
    element: SpellElement, low: boolean) {
    if (disposed || !(cast.t > 0 && cast.windup > 0)) return;
    stopCharge();
    charging = cast;
    setDetail(low);
    const { charge, flight } = SPELL_EFFECTS[element];
    const n = low ? charge.lowCount : charge.count;
    const progress = Math.min(1, cast.t / cast.windup);
    const radius = charge.radius * progress;
    for (let i = 0; i < n; i++) {
      const angle = i * Math.PI * 2 / n + progress;
      const dx = Math.cos(angle) * radius, dy = Math.sin(angle) * radius;
      insert({ x: hand.x + dx, y: hand.y + dy, vx: -dx / cast.t, vy: -dy / cast.t,
        size: 2, gravity: 0, color: i % 2 ? flight.primary : flight.secondary,
        life: cast.t, maxLife: cast.t }, 'spark', -1);
    }
  }
  // Angular spacing and staggered lifetimes keep replays independent of combat RNG.
  // Elliptical guard sparks or a backwards wake at the feet. No combat RNG.
  function spray(x:number,y:number,color:string,aim?:Readonly<{x:number;y:number}>,low=false) {
    const n=low?6:18;
    const heading=aim?Math.atan2(-aim.y,-aim.x):0;
    for(let i=0;i<n;i++){
      const t=(i*7% n)/n, life=.14+.22*t;
      const a=heading+(i/n-.5)*(aim?1.6:2*Math.PI);
      const dx=Math.cos(a),dy=Math.sin(a),speed=aim?55+64*t:22+t*40;
      spawn({x:x+dx*(aim?4:16),y:y+dy*(aim?3:13),vx:dx*speed,vy:dy*speed-22*t,
        gravity:aim?105:35,size:i%4?1:2,color:i%3?color:'#f3ffff',life,maxLife:life},'spark');
    }
  }
  function cancelTrail(shot: TrailShot) {
    const token = trails.cancel(shot);
    if (token === undefined) return;
    for (let i = count - 1; i >= 0; i--) if (tokens[i] === token) remove(i, 1);
  }
  function sampleTrail(shot: TrailShot, step: TrailSegment, random: () => number, terminal = false) {
    const available = limits ? Math.max(0, limits.trail - spent.trail) : capacity;
    trails.sample(shot, step, random, terminal, disposed ? null : Math.min(capacity, available));
  }
  function visit(draw: (x: number, y: number, size: number, color: string, opacity: number) => void) {
    for (let i = 0; i < count; i++) draw(x[i], y[i], size[i], colors[i], Math.min(1, life[i] / maxLife[i]));
  }
  // A retained scene can outlive both the simulation tick and its arena.
  function snapshot() {
    if (!count) return undefined;
    const packed = new Float32Array(count * 4);
    const palette = colors.slice(0, count);
    for (let i = 0; i < count; i++) {
      packed[i * 4] = x[i];
      packed[i * 4 + 1] = y[i];
      packed[i * 4 + 2] = size[i];
      packed[i * 4 + 3] = Math.min(1, life[i] / maxLife[i]);
    }
    return Object.freeze({
      visit(draw: Parameters<typeof visit>[0]) {
        for (let j = 0; j < palette.length; j++) {
          const i = j * 4;
          draw(packed[i], packed[i + 1], packed[i + 2], palette[j], packed[i + 3]);
        }
      },
    });
  }
  function clear() {
    charging = undefined;
    retain(0);
    trails.clear();
    spent.distant = spent.spark = spent.trail = 0;
  }
  function dispose() {
    clear();
    disposed = true;
  }
  return Object.freeze({ spawn, spray, charge, stopCharge, setDetail, sampleTrail, cancelTrail, advance, visit, snapshot, retain, clear, dispose, size: () => count });
}
