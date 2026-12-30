import { ELITE_STRIKE, FIELD_BOSSES, MONSTER_STRIKE, WILD, WOLF_POUNCE, wildKind, type Monster } from '../../data';

// Commands own every timer. Both depth sprites and the replay may seek this
// pure projection from a single combat frame, including a frozen hit frame.
type Source = Readonly<
  Pick<Monster, 'castT' | 'attackT' | 'hurtT'> & Partial<Pick<Monster, 'fieldBoss' | 'eliteWindup' | 'moving'>>
>;
const bound = (ratio: number) => Math.max(0, Math.min(1, ratio));

export function monsterActionClock(kind: string, m: Source) {
  const cast = m.castT || m.eliteWindup || 0;
  const windup = m.eliteWindup
    ? ELITE_STRIKE.windup
    : m.fieldBoss
      ? FIELD_BOSSES[m.fieldBoss].windup
      : wildKind(kind)
        ? WILD[kind].windup
        : kind === 'forest_wolf'
          ? WOLF_POUNCE.windup
          : 0;
  const hit = bound(m.hurtT / MONSTER_STRIKE.hurt);
  // Twenty-four 60 Hz steps can leave a tiny, positive floating remainder.
  const phase =
    cast > 0
      ? 'windup'
      : m.attackT > Number.EPSILON
        ? 'attack'
        : m.hurtT > 0
          ? 'hurt'
          : m.moving
            ? 'walk'
            : 'idle';
  const progress =
    phase === 'windup'
      ? 1 - cast / (windup || WOLF_POUNCE.windup)
      : phase === 'attack'
        ? 1 - m.attackT / MONSTER_STRIKE.duration
        : phase === 'hurt'
          ? 1 - hit
          : 0;
  return { phase, progress: bound(progress), hit, windup, cast } as const;
}
