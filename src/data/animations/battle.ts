// Presentation tuning only. These values are never combat timers or collision extents.
export type ContactMaterial = 'fur' | 'metal' | 'stone' | 'gel' | 'body';
export type BattleSound =
  | Readonly<{ kind: 'swing'; family: import('../equipment/weapons').WeaponFamily; stage: number; windup: number }>
  | Readonly<{ kind: 'contact'; material: ContactMaterial; massive: boolean; heavy: boolean; critical: boolean }>;

export function contactSurface(target: Readonly<{ kind: string; wolfKing?: boolean; fieldBoss?: string }>) {
  const material: ContactMaterial =
    target.kind === 'forest_wolf'
      ? 'fur'
      : target.fieldBoss === 'stone_guardian'
        ? 'stone'
        : target.fieldBoss === 'broken_thread_knight' || target.kind === 'shell_beetle' || target.kind === 'goblin_king'
          ? 'metal'
          : target.kind === 'slime'
            ? 'gel'
            : 'body';
  return { material, massive: !!(target.wolfKing || target.fieldBoss || target.kind === 'goblin_king') };
}

const contact = (frames: number, magnitude: number, seconds: number) =>
  Object.freeze({ hold: frames / 60, magnitude, seconds });
const light = contact(2, 0.55, 0.065);
const reverse = contact(3, 1, 0.085);
const finisher = contact(5, 2, 0.12);
const critical = contact(6, 2.7, 0.14);
export function strikeFeedback(stage: number, crit = false) {
  return crit ? critical : stage === 2 ? finisher : stage === 1 ? reverse : light;
}
