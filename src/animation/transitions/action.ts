import type { MotionTime, WeaponId } from '../../data';
import { ACTOR_ATLAS as atlas, ACTION_SAMPLING as sampling, type Dir } from '../../data';
import type { CastFrameResolver } from '../attachments/cast';

export interface FramePose {
  expression?: Readonly<{mood: import('../frames/portrait').Expression; text: string; elapsed: number; clock: number}>;
  // Baked or skeletal override. The caller owns the local playback clock.
  readonly customClip?: MotionTime;
  offhand?: import('../../data').Offhand;
  weapon?: WeaponId;
  /** Alternate swing tracks in the same units as the production sword rig. */
  readonly swordMotion?: Readonly<{
    frames: readonly (readonly (readonly number[])[])[];
    body: Readonly<(typeof import('../../assets').actorProduction.swordBody)[number][number]>;
    blade: number;
  }>;
  /** Optional iron-sword choreography. Omit to keep the original strike tracks. */
  readonly swordForm?: 'crescent' | 'stumble';
  starStaff?: 'neutral'|'fire'|'ice';
  clothing?: import('../../data').ClothingLook;
  wardrobe?: readonly (string | undefined)[];
  heldArt?: Readonly<{ source: HTMLImageElement; density?: number; part: import('../../assets').HumanoidPart }>;
  sprint?: boolean;
  // Caller owns guard engagement and dodge progress. Neither changes combat state.
  defense?: Readonly<{ kind: 'guard' | 'dodge'; progress: number }>;
  // 负数为引剑，0 是实际命中，正数为收招
  strike?: number;
  heavyPower?:number;
  aimAngle?: number;
  dir: Dir;
  time: number;
  phase: number;
  stride: number;
  moving: boolean;
  jump?: number;
  jumpAttack?: boolean;
  airStart?: number;
  kick?: number;
  dash?: boolean;
  attack?: number;
  stage?: number;
  cast?: number;
  flameCast?: boolean;
  hurt?: number;
  flash?: boolean;
  readonly castFrame?: CastFrameResolver;
}

const finite = (value = 0) => (Number.isFinite(value) ? value : 0);
const unit = (value: number) => Math.max(0, Math.min(1, finite(value)));

// 只读表现时钟。命中与动作结束仍由战斗层决定。
export function sampleHeroAttack(elapsed: number, contact: number, duration: number) {
  const before = elapsed < contact;
  const span = before ? contact : duration - contact;
  const strike = finite((elapsed - contact) / Math.max(0.001, span));
  const attack = before
    ? -Math.sin(Math.PI * unit(elapsed / contact))
    : Math.sin(Math.PI * Math.sqrt(unit((elapsed - contact) / span)));
  return { strike, attack };
}

export function sampleHeroCast(releaseLeft: number, windupLeft?: number, windupDuration = 0) {
  if (windupLeft !== undefined)
    return sampling.castWindup * unit(1 - windupLeft / Math.max(0.001, windupDuration));
  return releaseLeft > 0 ? 1 - sampling.castRelease * Math.min(1, releaseLeft / sampling.releaseSeconds) : 0;
}

function actionColumn(progress: number) {
  return Math.min(atlas.columns - 1, Math.floor(progress * atlas.columns));
}

// Keep four-row sprite and save protocols. Eight-way rigs select the nearest view,
// while the original continuous angle drives the weapon at contact.
function sectorOf(angle: number) {
  return (Math.round((angle % (2 * Math.PI)) / (Math.PI / 4)) + 8) % 8;
}

export function orientedPose(p: FramePose): FramePose {
  if (p.customClip || p.aimAngle === undefined) return p;
  if (!Number.isFinite(p.aimAngle)) return { ...p, aimAngle: undefined };
  const sector = sectorOf(p.aimAngle);
  const dir = (['right', 'right', 'down', 'left', 'left', 'left', 'up', 'right'] as const)[sector];
  return p.dir === dir ? p : { ...p, dir };
}

export function oblique(p: Readonly<FramePose>) {
  if (p.customClip || p.aimAngle === undefined || !Number.isFinite(p.aimAngle)) return;
  const sector = sectorOf(p.aimAngle);
  return sector === 1 || sector === 3 ? 'se' : sector === 5 || sector === 7 ? 'ne' : undefined;
}

export function actorView(p:FramePose) {
  return oblique(p.customClip?{...p,customClip:undefined}:p) ?? (p.dir==='left'?'right':p.dir);
}

export function sampleAction(p: Readonly<FramePose>) {
  const mirror = p.dir === 'left';
  const view = mirror || p.dir === 'right' ? 'side' : p.dir === 'up' ? 'back' : 'front';
  const row = view === 'side' ? 2 : view === 'back' ? 1 : 0;
  const stride = finite(p.stride);
  const phase = stride - Math.floor(stride);
  const step = Math.floor(phase * atlas.walkColumns) % atlas.walkColumns;
  const cast = unit(p.cast ?? 0);
  const jump = unit(p.jump ?? 0);
  const strike = p.strike;
  const base = {
    view,
    mirror,
    row,
    step,
    phase,
    cast,
    jumpPhase: jump,
    jump: Math.sin(jump * Math.PI),
    swing: finite(p.attack),
    hurt: finite(p.hurt),
    time: finite(p.time) + finite(p.phase),
  } as const;
  if (p.dash) return { ...base, action: 'dash', frame: atlas.dash, skill: true } as const;
  if (p.jump !== undefined)
    return { ...base, action: 'jump', frame: atlas.jumpStart + actionColumn(jump), skill: true } as const;
  if (p.defense)
    return {
      ...base,
      action: p.defense.kind,
      phaseOfDefense: unit(p.defense.progress),
      frame: row * atlas.columns,
      skill: false,
    } as const;
  if (strike !== undefined && Number.isFinite(strike)) {
    const col = strike < sampling.windupCut ? 0 : strike < 0 ? 1 : strike < sampling.recoveryCut ? 2 : 3;
    return { ...base, action: 'strike', frame: atlas.strikeStart[row] + col, skill: row !== 2 } as const;
  }
  if (cast > 0)
    return { ...base, action: 'cast', frame: atlas.castStart + actionColumn(cast), skill: true } as const;
  const col = p.moving ? sampling.walk[step] : 0;
  return {
    ...base,
    action: p.moving ? 'walk' : 'idle',
    frame: row * atlas.columns + col,
    skill: false,
  } as const;
}
