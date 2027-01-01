import {weaponPose} from '../../data';
import { canEquipShield } from '../../data';
import { actorProduction } from '../../assets';
import type { FramePose } from '../transitions/action';

export function usesSingleSword(p: FramePose) {
  return canEquipShield(p.weapon) && (weaponPose(p.weapon).style!=='crescent' || !p.swordForm);
}

// The HD exporter consumes these same samples before resolving its part pivots.
export function swordBody(p: FramePose) {
  if(p.swordMotion)return p.swordMotion.body;
  const track = actorProduction.swordBody[p.stage === 2 ? 2 : p.stage === 1 ? 1 : 0];
  const at = (Math.max(-1, Math.min(1, p.strike ?? 0)) + 1) * (track.length - 1) / 2;
  const i = Math.floor(at);
  const a = track[i], b = track[i + 1];
  if (!b || i === at) return a;
  const result = { ...a };
  for (const key of Object.keys(a) as (keyof typeof a)[]) {
    result[key] += (b[key] - a[key]) * (at - i);
  }
  return result;
}

// Keep the blade rigid in side view. Measure clearance from the final wrist.
export function groundAngle(angle: number, clearance: number, length: number) {
  const limit = Math.acos(Math.max(-1, Math.min(1, -clearance / length)));
  return Math.max(-limit, Math.min(angle, limit));
}
