import { freezeData } from '../schemas/catalog';

export const GRAVITY = 360;
export const KICK_SECONDS = 0.2;
export const THROW_HOLD = 0.32;
export const LAUNCH_TIME = 0.55;
export const LAUNCH_GRAVITY = 144 / (LAUNCH_TIME * LAUNCH_TIME);

/** Position above the point of release, in world pixels. Positive z is up. */
export function verticalTravel(speed: number, gravity: number, t: number) {
  return (speed - (gravity * t) / 2) * t;
}

// Damage transfer, ignition and conduction are material attributes. Display
// names, ability IDs, projectile owners and teams do not participate.
export const MATERIALS = freezeData({
  stone: { transfer: 1, burns: false, conducts: false },
  wood: { transfer: 0.6, burns: true, conducts: false },
  flesh: { transfer: 1, burns: false, conducts: false },
  metal: { transfer: 1.15, burns: false, conducts: true },
  clay: { transfer: 0.75, burns: false, conducts: false },
});
export type Material = keyof typeof MATERIALS;

export type BodyTemplate = Readonly<{
  appearance: 'stone' | 'crate' | 'jar' | 'coil';
  material: Material;
  mass: number;
  radius: number;
  gravity?: number;
  portable?: boolean;
  /** Fraction of normal momentum transferred to a grounded obstacle. */
  slide?: number;
  durability?: number;
  wet?: boolean;
  charged?: boolean;
  splash?: boolean;
}>;

export const BODIES = freezeData({
  stone: { appearance: 'stone', material: 'stone', radius: 3, mass: 1, portable: true },
  crate: { appearance: 'crate', material: 'wood', radius: 9, mass: 4, durability: 8, slide: 0.9 },
  jar: { appearance: 'jar', material: 'clay', radius: 8, mass: 2, durability: 6, wet: true, splash: true },
  coil: { appearance: 'coil', material: 'metal', radius: 8, mass: 3, durability: 18, charged: true },
} as const satisfies Record<string, BodyTemplate>);
export type BodyKind = keyof typeof BODIES;
export type BodyPlacement = Readonly<{ x: number; y: number; kind: BodyKind }>;
