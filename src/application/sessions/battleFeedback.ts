import type { SkillCue, SkillPlacement } from '../../effects';
type CueTarget = {
  spawnSlashArc(x:number,y:number,angle:number,radius:number,sweep:number,color:string,accent:string,
    maxT:number,kind:SkillCue['kind'],reverse:boolean,placement?:SkillPlacement):void;
};

export function showSkillCue(session:CueTarget,cue:SkillCue,anchorId?:number){
  const {x,y,angle,radius,sweep,color,accent,maxT,kind}=cue;
  session.spawnSlashArc(x,y,angle,radius,sweep,color,accent,maxT,kind,false,{anchorId,boundary:cue.boundary});
}
import { weaponTitle, type Wielded, type WeaponDeed } from '../../data';
import type { monsterImpact } from '../../combat';

export type DamageEvent = Readonly<
  {
    readonly frozen?:Readonly<{id:number;duration:number}>;
    readonly physical?: import('../../world').PhysicalHit;
    readonly flourish?: ReturnType<typeof weaponFlourish>;
    readonly surface: ReturnType<typeof import('../../data').contactSurface>;
    readonly x: number;
    readonly y: number;
    readonly dmg: number;
    readonly applied: number;
    readonly lethal: boolean;
    readonly source: import('../../combat').DamageSource;
  } & Omit<ReturnType<typeof monsterImpact>, 'displacement' | 'defeat' | 'stunT' | 'hurtT' | 'flashT'>
>;
export type DamageListener = (event: DamageEvent) => void;

// Presentation ports are best effort. Keep each call independent so one broken
// effect cannot suppress another effect, a committed hit, or the next target.
export function present(effect: () => void): void {
  try {
    effect();
  } catch (error) {
    console.error('Battle feedback failed', error);
  }
}

// Serializable projection shared by live subscribers and a replay recorder.
export function contactFeedback(
  e: Pick<
    DamageEvent,
    'physical' | 'source' | 'surface' | 'crit' | 'sound' | 'x' | 'y' | 'arcOffset' | 'radius' | 'arcColor' | 'color'
  >,
) {
  const audio =
    e.source === 'sword' || e.source === 'physical'
      ? ({ kind: 'contact', ...e.surface, heavy: e.sound === 'heavy', critical: e.crit } as const)
      : e.sound;
  const arc = {
    x: e.physical?.point.x ?? e.x,
    y: (e.physical?.point.y ?? e.y) - e.arcOffset,
    angle: 0,
    radius: e.radius,
    sweep: 0,
    color: e.arcColor,
    accent: e.color,
    maxT: 0.22,
    kind: 'hit',
    reverse: false,
  } as const;
  return { audio, arc };
}

export function hurtFeedback(heavy: boolean) {
  return { kind: 'contact', material: 'body', massive: false, heavy, critical: false } as const;
}

// Only project a settled receipt. Windup, armor blocks and misses have no victim impulse.
export function hammerContact(
  from: Readonly<{ x: number; y: number; bossMove?: string | null; bossChargeT?: number }>,
  target: Readonly<{ x: number; y: number; kind?: string }>,
) {
  const slam = from.bossMove === 'slam';
  const charge = (from.bossChargeT ?? 0) > 0;
  const angle = Math.atan2(target.y - from.y, target.x - from.x);
  const shake = { angle, magnitude: slam ? 3 : charge ? 2.6 : 1.95, seconds: slam ? 0.16 : 0.11 };
  const arc = {
    x: target.x,
    y: target.y - (target.kind === 'goblin_king' ? 30 : 12),
    angle,
    radius: slam ? 19 : 14,
    sweep: 0,
    color: '#ff9a38',
    accent: '#fff3a1',
    maxT: 0.2,
    kind: 'hit',
    reverse: false,
  } as const;
  return { shake, arc };
}

// Local to the confirmed contact. A blade crescent has no collision body or predicted target area.
export function weaponFlourish(
  proof: Readonly<{ item: Wielded; deed: WeaponDeed; first: boolean }>,
  origin: Readonly<{ x: number; y: number }>, x: number, y: number,
) {
  const title = weaponTitle(proof.item.id, proof.deed);
  if (!title) return;
  const angle = Math.atan2(y - origin.y, x - origin.x);
  const trace = (radius: number, offset: number, sweep: number, reverse: boolean) => Object.freeze({
    x: x - radius * Math.cos(angle + offset),
    y: y - 12 - radius * Math.sin(angle + offset) * .8,
    radius, angle: angle + offset, sweep, reverse,
    kind: 'arc' as const, color: title.color, accent: '#fffbef', maxT: .19,
  });
  const arcs = proof.deed === 'riposte'
    ? [trace(12, -.48, 1.27, false), trace(12, .48, 1.27, true)]
    : proof.deed === 'pierce' ? [trace(20, 1.38, 1.2, true)] : [trace(13, .2, 2.42, false)];
  return Object.freeze({
    name: title.name, color: title.color, serial: proof.item.serial, first: proof.first, arcs: Object.freeze(arcs),
  });
}
