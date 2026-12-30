import { GRAVITY, verticalTravel, type Material } from '../../data';
import { sweepFraction, type Point } from '../collision/narrowphase/contact';

// Horizontal coordinates are world feet. Height z is positive up. The renderer
// projects (x,y-z) only after collision. No actor, skill or damage data here.
export type Position3 = Point & Readonly<{ z: number }>;
export type BallisticBody = Position3 &
  Readonly<{
    vx: number;
    vy: number;
    vz: number;
    radius: number;
    mass: number;
    material: Material;
    gravity?: number;
  }>;
export type MovingSphere = Readonly<{ from: Position3; to: Position3; radius: number; gravity?: number }>;
export type SurfaceContact = Readonly<{
  point: Position3;
  normal: Position3;
  velocity: Position3;
  normalSpeed: number;
  mass: number;
  material: BallisticBody['material'];
}>;
export type Solid = (x: number, y: number) => boolean;

export { GRAVITY };
export function integratePlanar(p: Point, v: Readonly<{ vx: number; vy: number }>, dt: number) {
  return { x: p.x + v.vx * dt, y: p.y + v.vy * dt };
}
export function ballisticAt(body: BallisticBody, seconds: number): BallisticBody {
  const g = body.gravity ?? GRAVITY;
  return {
    ...body,
    ...integratePlanar(body, body, seconds),
    z: body.z + verticalTravel(body.vz, g, seconds),
    vz: body.vz - g * seconds,
  };
}

function groundTime(b: BallisticBody) {
  const g = b.gravity ?? GRAVITY;
  const height = Math.max(0, b.z - b.radius);
  if (!g) return b.vz < 0 ? -height / b.vz : Infinity;
  return (b.vz + Math.sqrt(b.vz * b.vz + 2 * g * height)) / g;
}

// Sweep the relative chord of two moving spheres. Maximum arc/chord error
// over one 60 Hz step is g*dt²/8 = 0.0125 px. Sample velocity at contact.
function contact(body: BallisticBody, end: BallisticBody, target: MovingSphere, dt: number) {
  const { from, to } = target;
  const x = body.x - from.x,
    y = body.y - from.y,
    z = body.z - from.z;
  const dx = end.x - to.x - x,
    dy = end.y - to.y - y,
    dz = end.z - to.z - z;
  const fraction = sweepFraction(x, y, z, dx, dy, dz, body.radius + target.radius);
  if (fraction > 1) return;
  const at = ballisticAt(body, dt * fraction);
  // A ballistic target follows its own arc. Recover its velocity at the
  // same instant instead of subtracting its tick-average from our true vz.
  const gravity = target.gravity ?? 0;
  const targetVz = (to.z - from.z) / dt + gravity * dt * (0.5 - fraction);
  const velocity = { x: at.vx - (to.x - from.x) / dt, y: at.vy - (to.y - from.y) / dt, z: at.vz - targetVz };
  // Normal points into the target. Overlapping centres use relative approach.
  const nx = from.x + (to.x - from.x) * fraction - at.x;
  const ny = from.y + (to.y - from.y) * fraction - at.y;
  const nz = from.z + (to.z - from.z) * fraction + 0.5 * gravity * dt * dt * fraction * (1 - fraction) - at.z;
  const d = Math.hypot(nx, ny, nz);
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  if (!speed) return;
  const normal =
    d > 1e-8
      ? { x: nx / d, y: ny / d, z: nz / d }
      : { x: velocity.x / speed, y: velocity.y / speed, z: velocity.z / speed };
  const normalSpeed = normal.x * velocity.x + normal.y * velocity.y + normal.z * velocity.z;
  if (normalSpeed <= 0) return;
  const point = {
    x: at.x + normal.x * body.radius,
    y: at.y + normal.y * body.radius,
    z: at.z + normal.z * body.radius,
  };
  return { fraction, contact: { point, normal, velocity, normalSpeed, mass: body.mass, material: body.material } };
}

// Same solid terrain query as other flights. Sample the leading edge as well
// as the centre and sides so a resting stone cannot be kicked through a wall.
export function clearBodyPath(from: Point, to: Point, solid: Solid, radius: number) {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
  for (let i = 0; i <= steps; i++) {
    const x = from.x + (dx * i) / steps,
      y = from.y + (dy * i) / steps;
    if (solid(x, y)) return false;
    if (
      radius > 0 &&
      (solid(x - radius, y) || solid(x + radius, y) || solid(x, y - radius) || solid(x, y + radius))
    )
      return false;
  }
  return true;
}

export function advanceBallistic<T extends MovingSphere>(
  body: BallisticBody,
  targets: readonly T[],
  solid: Solid,
  dt: number,
) {
  if (!(dt > 0 && Number.isFinite(dt))) throw new RangeError('Invalid flight step');
  const end = ballisticAt(body, dt);
  let first: { target: T; contact: SurfaceContact } | undefined;
  const landing = groundTime(body);
  let stop = Math.min(dt, landing);
  for (const target of targets) {
    const hit = contact(body, end, target, dt);
    if (!hit || hit.fraction * dt > stop || (first && hit.fraction * dt === stop)) continue;
    stop = hit.fraction * dt;
    first = { target, contact: hit.contact };
  }
  const at = stop === dt ? end : ballisticAt(body, stop);
  if (!clearBodyPath(body, at, solid, body.radius)) return { kind: 'wall' } as const;
  if (first) return { kind: 'impact', ...first } as const;
  if (landing <= dt) return { kind: 'ground', body: { ...at, z: body.radius, vx: 0, vy: 0, vz: 0 } } as const;
  return { kind: 'flight', body: at } as const;
}
