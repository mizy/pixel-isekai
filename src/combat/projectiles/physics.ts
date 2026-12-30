import { CHARGE_RADIUS } from '../encounters/dungeon';
import {
  airborneHeight,
  BODIES,
  DIR_VEC,
  hitProfile,
  type Dir,
  type BodyPlacement,
  type BodyKind,
} from '../../data';
import {
  createPhysicsScene,
  clearBodyPath,
  advanceBallistic,
  physicalImpact,
  STEP_SECONDS,
  type ActorShape,
  type EntityId,
  type Ground,
  type BallisticBody,
  type PhysicalHit,
  type Point,
  type Position3,
  type Pulse,
  type SurfaceDrive,
} from '../../world';

type Target = Point &
  Readonly<{
    kind: string;
    dir?: Dir;
    dead: boolean;
    launchT?: number;
    fieldBoss?: string;
    wolfKing?: boolean;
    role?: string;
  }>;
type Solid = (x: number, y: number) => boolean;
type Aim = Readonly<{ target: Point | null; facing: readonly [number, number] }>;
export type PropAction = 'kick' | 'throw';
export type AreaEffect = Readonly<{ damage: number; stun: number; type: 'burn' | 'conduct' | 'freeze' }>;
const reach = 15;
// Contact geometry only. Existing move phases still own actor hits.
const king = Object.freeze({ mass: 3, radius: CHARGE_RADIUS, material: 'metal' } as const);
export const DASH_BODY = Object.freeze({ mass: 0.6, radius: 5, material: 'flesh' } as const);

function pose(t: Target): Position3 {
  return { x: t.x, y: t.y, z: airborneHeight(t) };
}
function shapes<T extends Target>(target: T, before: Position3 | undefined): ActorShape<T>[] {
  const to = pose(target),
    from = before ?? to;
  // Facing is discrete. Use one orientation at both ends, so turning in
  // place never creates a false 60 Hz impulse. Translation and lift do sweep.
  const [fx, fy] = DIR_VEC[target.dir ?? 'down'];
  return hitProfile(target).map(({ part, radius, height, forward = 0, side = 0 }) => {
    const x = fx * forward - fy * side,
      y = fy * forward + fx * side;
    return {
      target,
      part,
      radius,
      from: { x: from.x + x, y: from.y + y, z: from.z + height },
      to: { x: to.x + x, y: to.y + y, z: to.z + height },
    };
  });
}
function areaEffect(type: AreaEffect['type'], target: Target): AreaEffect {
  const immune = target.kind === 'goblin_king' || target.wolfKing || target.fieldBoss || target.role === 'boss';
  return {
    type,
    damage: type === 'conduct' ? 6 : 2,
    stun: immune ? 0 : type === 'freeze' ? 0.6 : type === 'conduct' ? 0.15 : 0,
  };
}

// A pulse can travel across multiple conductive bodies. Apply it once per
// target even if several overlapping nodes can reach that actor.
function affect<T extends Target, A>(
  waves: readonly Pulse<A>[],
  targets: readonly T[],
  solid: Solid,
  eligible: (credit: A, target: T) => boolean,
  apply: (credit: A, target: T, effect: AreaEffect) => void,
) {
  const reached = new Map<number, Set<T>>();
  for (const wave of waves) {
    const seen = reached.get(wave.id) ?? new Set<T>();
    reached.set(wave.id, seen);
    for (const t of targets) {
      if (
        t.dead ||
        seen.has(t) ||
        !eligible(wave.credit, t) ||
        Math.hypot(t.x - wave.x, t.y - wave.y) > wave.radius ||
        !clearBodyPath(wave, t, solid, 0)
      )
        continue;
      seen.add(t);
      apply(wave.credit, t, areaEffect(wave.effect, t));
    }
  }
}

function launchPlan(b: BallisticBody, aim: Aim, mode: PropAction) {
  const dx = aim.target ? aim.target.x - b.x : 0,
    dy = aim.target ? aim.target.y - b.y : 0;
  const d = Math.hypot(dx, dy);
  const [x, y] = d > 0.01 ? [dx / d, dy / d] : aim.facing;
  const power = mode === 'kick' ? 180 : 220;
  return {
    force: { x: x * power, y: y * power, z: mode === 'kick' ? 108 : 48 },
    height: mode === 'throw' ? Math.max(b.radius, 14) : b.z,
  };
}

// Plan only from a delayed observation. No live actor, RNG, command, or
// hidden target information. The real collision may miss if the foe moves.
function planProp(sample: BallisticBody, t: Point & { kind: string; launchT?: number }, solid: Solid) {
  const aim: Aim = { target: t, facing: [1, 0] };
  const targets = shapes({ ...t, dead: false }, undefined);
  let best: Readonly<{ action: PropAction; damage: number }> | undefined;
  for (const action of ['kick', 'throw'] as const) {
    const { force, height } = launchPlan(sample, aim, action);
    let body: BallisticBody = {
      ...sample,
      z: height,
      vx: force.x / sample.mass,
      vy: force.y / sample.mass,
      vz: force.z / sample.mass,
    };
    for (let i = 0; i < 60; i++) {
      const step = advanceBallistic(body, targets, solid, STEP_SECONDS);
      if (step.kind === 'impact') {
        const { damage } = physicalImpact({ ...step.contact, part: step.target.part });
        if (damage > 0 && damage > (best?.damage ?? 0)) best = { action, damage };
      }
      if (step.kind !== 'flight') break;
      body = step.body;
    }
  }
  return best;
}

// Thin adapter: combat chooses actions, eligible recipients and hurt shapes.
// The scene owns component storage, collision, destruction and reaction clocks.
export function createBattlePhysics<T extends Target, A>(
  placements: readonly BodyPlacement[] = [],
  options: number | Readonly<{ capacity?: number; ground?: Ground }> = 32,
) {
  const { capacity = 32, ground } = typeof options === 'number' ? { capacity: options } : options;
  const scene = createPhysicsScene<T, A>(capacity, ground);
  const starts = new Map<T, Position3>();
  const reservations = new Map<number, () => boolean>();
  let disposed = false;
  if (placements.length > capacity) throw new RangeError('Too many physical bodies');
  for (const p of placements) scene.spawn(BODIES[p.kind], p);

  function reserve(owner: number, pending: () => boolean) {
    for (const [id, active] of reservations) if (!active()) reservations.delete(id);
    if (disposed || reservations.has(owner) || scene.size() + reservations.size >= capacity) return false;
    reservations.set(owner, pending);
    return true;
  }
  function send(ref: EntityId, aim: Aim, credit: A, mode: PropAction) {
    const b = scene.get(ref);
    if (!b) return false;
    const { force, height } = launchPlan(b, aim, mode);
    return scene.impulse(ref, force, credit, height);
  }
  function track(targets: readonly T[], mayLaunch = false) {
    starts.clear();
    if (disposed || !(scene.active() || (mayLaunch && (scene.size() || reservations.size)))) return;
    for (const t of targets) if (!t.dead) starts.set(t, pose(t));
  }
  function advance(
    dt: number,
    targets: readonly T[],
    solid: Solid,
    eligible: (credit: A, t: T) => boolean,
    settle: (credit: A, t: T, hit: PhysicalHit, damage: number, kb: number) => void,
    area?: (credit: A, t: T, effect: AreaEffect) => void,
  ) {
    const actors = scene.active() ? targets.flatMap((t) => (t.dead ? [] : shapes(t, starts.get(t)))) : [];
    try {
      scene.advance(dt, {
        actors,
        blocked: solid,
        eligible: (credit, target) => !disposed && !target.dead && eligible(credit, target),
        settle,
        area: area
          ? (waves) => affect(waves, targets, solid, (a, t) => !disposed && eligible(a, t), area)
          : undefined,
      });
    } finally {
      starts.clear();
    }
  }
  function launch(kind: BodyKind, p: Point, aim: Aim, credit: A, owner: number) {
    reservations.delete(owner);
    if (disposed || scene.size() + reservations.size >= capacity) return false;
    const ref = scene.spawn(BODIES[kind], p);
    if (!ref) return false;
    if (send(ref, aim, credit, 'kick')) return true;
    scene.remove(ref);
    return false;
  }
  const verbs=Object.freeze(['kick','throw'] as const);
  function propOptions(p: Point,solid: Solid) {
    const ref=scene.nearest(p,reach,solid);
    if(!ref)return;
    const body=scene.get(ref);
    if(!body)return;
    return Object.freeze({body,verbs});
  }
  function use(mode: PropAction, p: Point, aim: Aim, solid: Solid, credit: A, expected?:number) {
    if(!verbs.includes(mode))return false;
    const ref = scene.nearest(p, reach, solid);
    return !!ref && (expected===undefined||expected===ref.id) && send(ref, aim, credit, mode);
  }
  return Object.freeze({
    reserve,
    track,
    advance,
    launch,
    use,
    planProp,
    propOptions,
    observe(p: Point, solid: Solid) {
      return propOptions(p,solid)?.body;
    },
    canUse: (p: Point, solid: Solid) => !!scene.nearest(p, reach, solid),
    read: scene.read,
    on: scene.on,
    off: scene.off,
    stats: scene.stats,
    trace: scene.trace,
    exposeArea: scene.exposeArea,
    projectileTrace(shot: Readonly<{ kind?: string }>, from: Point, to: Point) {
      return shot.kind === 'arrow' || shot.kind === 'fireball' ? scene.trace(from, to) : undefined;
    },
    projectile(
      hit: NonNullable<ReturnType<typeof scene.trace>>,
      shot: Readonly<{ kind?: string; element?: 'fire' | 'ice' }>,
      velocity: Readonly<{ vx: number; vy: number }>,
      credit: A,
    ) {
      if (shot.kind !== 'arrow' && shot.kind !== 'fireball') return false;
      const drive: SurfaceDrive =
        shot.kind === 'arrow'
          ? { ...velocity, material: 'wood', mass: 0.65 }
          : { ...velocity, material: 'clay', mass: 0.1, exposure: shot.element ?? 'fire' };
      return scene.strike(hit, drive, credit);
    },
    charge(from: Point, to: Point, dt: number, credit: A, solid: Solid) {
      return scene.rush(from, to, dt, king, credit, solid);
    },
    dash(from: Point, to: Point, dt: number, credit: A, solid: Solid) {
      return scene.rush(from, to, dt, DASH_BODY, credit, solid);
    },
    dispose() {
      disposed = true;
      reservations.clear();
      starts.clear();
      scene.dispose();
    },
  });
}
