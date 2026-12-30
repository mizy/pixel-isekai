import { GRAVITY, MATERIALS, type BodyTemplate } from '../../data';
import { createCpuArena, createPool, type Handle } from '../../memory';
import type { Point } from '../collision/narrowphase/contact';
import type { BallisticBody, Position3 } from './ballistics';

// Commands require the original token. A serial is only a scene-local display
// and replay key. The arena slot and generation are never public.
export type EntityId = Readonly<{ id: number }>;
export type BodyView = Position3 &
  Readonly<{
    id: number;
    appearance: BodyTemplate['appearance'];
    material: BodyTemplate['material'];
    radius: number;
    flying: boolean;
    trailAngle?: number;
    integrity?: number;
    burning?: boolean;
    frozen?: boolean;
    wet?: boolean;
    charged?: boolean;
  }>;

type Effects<A> = { wet: boolean; charged: boolean; frozen: number; fire?: { ticks: number; credit: A } };
type Slot = number;

// Private components indexed by a dense, generation-checked pool. A scene
// owns a single page. Cold optional components only exist on opted-in bodies.
export function createComponents<A>(capacity: number) {
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 65535)
    throw new RangeError('Invalid world capacity');
  const arena = createCpuArena(capacity * 96 + 16);
  const pool = createPool(arena, capacity, true);
  const column = () => arena.column(Float64Array, capacity);
  const x = column(),
    y = column(),
    z = column();
  const vx = column(),
    vy = column(),
    vz = column();
  const radius = column(),
    mass = column(),
    gravity = column();
  const tokens = new Map<EntityId, Handle>();
  const ids: (EntityId | undefined)[] = [];
  const definitions: (BodyTemplate | undefined)[] = [];
  const motion = new Map<Slot, A>();
  const sliding = new Set<Slot>();
  const expires = new Map<Slot, number>();
  const integrity = new Map<Slot, number>();
  const effects = new Map<Slot, Effects<A>>();
  let serial = 0;

  function spawn(template: BodyTemplate, point: Point & { z?: number }) {
    const def = Object.freeze({ ...template });
    const px = point.x,
      py = point.y,
      pz = point.z ?? def.radius,
      g = def.gravity ?? GRAVITY;
    if (
      ![px, py, pz, g, def.mass, def.radius, def.durability ?? 1].every(Number.isFinite) ||
      !Object.hasOwn(MATERIALS, def.material) ||
      (def.slide !== undefined &&
        (!Number.isFinite(def.slide) ||
          !(def.slide > 0 && def.slide <= 1) ||
          def.portable ||
          pz !== def.radius)) ||
      def.mass <= 0 ||
      def.radius <= 0 ||
      (def.durability ?? 1) <= 0 ||
      g < 0 ||
      pz < def.radius
    )
      throw new RangeError('Invalid body component');
    const handle = pool.acquire();
    if (!handle) return null;
    const ref = Object.freeze({ id: ++serial });
    const i = handle.slot;
    tokens.set(ref, handle);
    ids[i] = ref;
    definitions[i] = def;
    x[i] = px;
    y[i] = py;
    z[i] = pz;
    vx[i] = vy[i] = vz[i] = 0;
    radius[i] = def.radius;
    mass[i] = def.mass;
    gravity[i] = g;
    if (def.durability !== undefined) integrity.set(i, def.durability);
    if (def.wet || def.charged) effects.set(i, { wet: !!def.wet, charged: !!def.charged, frozen: 0 });
    return ref;
  }
  function slot(ref: EntityId) {
    const token = tokens.get(ref);
    return token ? pool.slotOf(token) : -1;
  }
  function remove(ref: EntityId) {
    const handle = tokens.get(ref);
    if (!handle || !pool.release(handle)) return false;
    const i = handle.slot;
    tokens.delete(ref);
    motion.delete(i);
    sliding.delete(i);
    expires.delete(i);
    integrity.delete(i);
    effects.delete(i);
    ids[i] = definitions[i] = undefined;
    return true;
  }
  function body(i: number): BallisticBody {
    return {
      x: x[i],
      y: y[i],
      z: z[i],
      vx: vx[i],
      vy: vy[i],
      vz: vz[i],
      radius: radius[i],
      mass: mass[i],
      gravity: gravity[i],
      material: definitions[i]!.material,
    };
  }
  function move(i: number, b: BallisticBody) {
    x[i] = b.x;
    y[i] = b.y;
    z[i] = b.z;
    vx[i] = b.vx;
    vy[i] = b.vy;
    vz[i] = b.vz;
  }
  function view(i: number): BodyView {
    const { appearance, material } = definitions[i]!;
    const status = effects.get(i);
    const flying = motion.has(i);
    return Object.freeze({
      id: ids[i]!.id,
      appearance,
      material,
      radius: radius[i],
      x: x[i],
      y: y[i],
      z: z[i],
      flying,
      ...(flying && { trailAngle: Math.atan2(vy[i] - vz[i], vx[i]) }),
      ...(integrity.has(i) && { integrity: integrity.get(i) }),
      ...(status?.fire && { burning: true }),
      ...(status?.frozen && { frozen: true }),
      ...(status?.wet && { wet: true }),
      ...(status?.charged && { charged: true }),
    });
  }
  function dispose() {
    tokens.clear();
    ids.length = definitions.length = 0;
    motion.clear();
    sliding.clear();
    expires.clear();
    integrity.clear();
    effects.clear();
    arena.reset();
  }
  // This object is private to world/simulation. No column, slot, mutable map
  // or raw handle crosses the world boundary.
  return {
    size: pool.size,
    bytes: arena.stats().used,
    each: pool.forEach,
    spawn,
    slot,
    remove,
    body,
    move,
    view,
    dispose,
    ref: (i: number) => ids[i]!,
    template: (i: number) => definitions[i]!,
    motion,
    sliding,
    expires,
    integrity,
    effects,
  };
}

export type Components<A> = ReturnType<typeof createComponents<A>>;
