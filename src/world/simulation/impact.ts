import { MATERIALS } from '../../data';
import type { SurfaceContact } from './ballistics';

export type PhysicalHit = SurfaceContact & Readonly<{ part: 'head' | 'body' | 'surface' }>;

// Normal energy drives injury and breakage. Normal momentum drives horizontal
// knockback. Sources, skills, progression and cosmetics never enter this law.
export function physicalImpact(hit: PhysicalHit) {
  if (!(hit.normalSpeed > 0 && hit.mass > 0)) return { damage: 0, kb: 0 };
  const ratio = hit.normalSpeed / 180;
  const transfer = MATERIALS[hit.material].transfer;
  const damage = Math.min(32, Math.round(8 * hit.mass * ratio ** 2 * transfer * (hit.part === 'head' ? 1.5 : 1)));
  const kb = Math.min(14, 7 * hit.mass * ratio * transfer) * Math.hypot(hit.normal.x, hit.normal.y);
  return { damage, kb };
}

export function contactFact(hit: SurfaceContact, part: PhysicalHit['part']): PhysicalHit {
  return Object.freeze({
    ...hit,
    part,
    point: Object.freeze({ ...hit.point }),
    normal: Object.freeze({ ...hit.normal }),
    velocity: Object.freeze({ ...hit.velocity }),
  });
}
