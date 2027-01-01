import { heavyPhase, type HeavyProfile, MONSTER_STRIKE, WOLF_POUNCE, strikeFeedback } from '../../data';
import type { sampleActorRig } from '../frames/directions';
import { sampleHeroAttack, sampleHeroCast, type FramePose } from './action';

// The visual contact pose can linger, but release always ends on the original frame.
export function sampleStrike(
  elapsed: number,
  contact: number,
  duration: number,
  stage: number,
  hit: boolean,
  crit = false,
  credit = 0,
) {
  const remaining = duration - contact;
  const hold = Math.min(remaining * 0.48, Math.max(0, strikeFeedback(stage, crit).hold - credit));
  if (!hit || elapsed < contact || remaining <= 0) return sampleHeroAttack(elapsed, contact, duration);
  const age = Math.max(0, elapsed - contact - hold);
  return sampleHeroAttack(contact + (age * remaining) / (remaining - hold), contact, duration);
}

type Rig = NonNullable<ReturnType<typeof sampleActorRig>>;
export function bladePath(live: Rig['live']) {
  if (!live?.tip || !live.echoes.length) return [];
  const path = live.echoes.map((layer) => {
    const length = (layer.part.tipLength ?? layer.part.pivotY) * layer.scaleY;
    return { x: layer.x + Math.sin(layer.rotation) * length, y: layer.y - Math.cos(layer.rotation) * length };
  });
  path.push(live.tip);
  return path;
}

// The last vertex is the very tip of the visible blade. No separate arc centre.
export function paintBladeTrail(c: CanvasRenderingContext2D, live: Rig['live'], color: string) {
  const path = bladePath(live);
  if (!live || path.length < 2) return;
  const hand = live.nearHand;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      strength = i / (path.length - 1);
    c.fillStyle = color;
    c.globalAlpha = 0.28 * strength;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.lineTo(b.x + (hand.x - b.x) * 0.43, b.y + (hand.y - b.y) * 0.43);
    c.lineTo(a.x + (hand.x - a.x) * 0.43, a.y + (hand.y - a.y) * 0.43);
    c.fill();
    c.globalAlpha = 0.82 * strength;
    c.strokeStyle = color;
    c.lineWidth = 0.4 + 1.2 * strength;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  }
  c.restore();
}

type Wolf = Readonly<{
  attackT: number;
  castT: number;
  hurtT: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  wolfKing?: boolean;
}>;
export function wolfMotion(state: Pick<Wolf, 'attackT' | 'castT' | 'hurtT' | 'wolfKing'>) {
  const { attackT, castT, hurtT, wolfKing } = state;
  const p = WOLF_POUNCE;
  const load = Math.min(1, Math.max(0, castT / p.windup));
  const brace = castT > 0 ? Math.sin(load * Math.PI) : 0;
  const land = attackT > 0 && attackT <= p.landing ? Math.sin((attackT / p.landing) * Math.PI) : 0;
  const recoil =
    hurtT > 0 && !attackT && !castT
      ? Math.sin(Math.PI * Math.min(1, hurtT / MONSTER_STRIKE.hurt)) * (wolfKing ? 0.045 : 0.095)
      : 0;
  const compress = brace * 0.08 + land * (wolfKing ? 0.14 : 0.105) + recoil;
  return { width: 1 + compress * 0.55, height: 1 - compress };
}

export function paintPounce(c: CanvasRenderingContext2D, m: Wolf, camX = 0, camY = 0) {
  if (m.attackT <= WOLF_POUNCE.landing || m.attackT >= WOLF_POUNCE.animation) return;
  const dx = m.targetX - m.x,
    dy = m.targetY - m.y;
  if (!(Math.hypot(dx, dy) > 2)) return;
  c.save();
  c.translate(m.x - camX, m.y - camY - 10);
  c.rotate(Math.atan2(dy, dx));
  c.fillStyle = m.wolfKing ? '#b5eeff99' : '#d8d9da77';
  for (const j of [-1, 0, 1]) {
    c.beginPath();
    c.moveTo(-6, j * 4);
    c.lineTo(-6, j * 4 + 1.5);
    c.lineTo(j === 0 ? -25 : -18, j * 5);
    c.fill();
  }
  c.restore();
}

// Frame facts shared by the live actor and seekable replay. Time spent in hitstop
// is already in the snapshot, so seeking never applies the hold twice.
type CombatFrame = Readonly<{
  attackT: number;
  attackElapsed: number;
  attackDur: number;
  attackStage: number;
  attackHitAt: number;
  castT: number;
  dir: FramePose['dir'];
  heading?: number;
  phase: number;
  animT: number;
  moving: boolean;
  hurtT: number;
  flashT: number;
}>;
type Gesture = Readonly<{
  time: number;
  aimAngle?: number;
  offhand?: FramePose['offhand'];
  weapon?: FramePose['weapon'];
  starStaff?: 'fire'|'ice';
  clothing?: FramePose['clothing'];
  wardrobe?: FramePose['wardrobe'];
  sprint: boolean;
  jump?: number;
  jumpAttack?: boolean;
  charging?: Readonly<{profile:HeavyProfile;elapsed:number}>;
  heavy?: Readonly<{profile:HeavyProfile;power:number}>;
  kick?: number;
  dash?: FramePose['dir'];
  defense?: FramePose['defense'];
  castFrame?: FramePose['castFrame'];
  pending?: Readonly<{ t: number; windup: number }> | null;
  hit?: Readonly<{ elapsed: number; critical: boolean; angle?: number; freeze: number }> | null;
}>;
export function battlePose(p: CombatFrame, cues: Gesture): FramePose {
  const { hit, pending, defense } = cues;
  const { attack, strike } =
    p.attackT > 0
      ? sampleStrike(
          p.attackElapsed,
          hit?.elapsed ?? p.attackHitAt,
          p.attackDur,
          p.attackStage,
          !!hit,
          hit?.critical,
          hit?.freeze,
        )
      : { attack: 0, strike: undefined };
  return {
    attack,
    strike:cues.charging?heavyPhase(cues.charging.profile,cues.charging.elapsed):
      cues.heavy&&strike!==undefined&&strike<0?-strike*heavyPhase(cues.heavy.profile,cues.heavy.power*cues.heavy.profile.seconds):strike,
    stage:cues.charging?.profile.stage??p.attackStage,
    heavyPower:cues.charging?cues.charging.elapsed/cues.charging.profile.seconds:cues.heavy?.power,
    aimAngle: (p.attackT > 0 ? hit?.angle : undefined) ?? cues.aimAngle ?? (cues.dash ? undefined : p.heading),
    weapon: cues.weapon, offhand: cues.offhand,
    ...(cues.starStaff && {starStaff:cues.starStaff}),
    ...(cues.wardrobe && {wardrobe:cues.wardrobe}),
    ...(cues.clothing && { clothing: cues.clothing }),
    dir: cues.dash ?? p.dir,
    time: cues.time,
    phase: p.phase,
    stride: p.animT,
    moving: p.moving,
    sprint: p.moving && cues.sprint,
    jump: cues.jump, jumpAttack:cues.jumpAttack,
    ...(cues.kick!==undefined && {kick:cues.kick}),
    defense,
    dash: !!cues.dash && defense?.kind !== 'dodge',
    cast: sampleHeroCast(p.castT, pending?.t, pending?.windup),
    castFrame: cues.castFrame,
    hurt: Math.min(1, p.hurtT * 5),
    flash: p.flashT > 0,
  };
}
