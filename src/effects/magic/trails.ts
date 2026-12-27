import { SPELL_EFFECTS, projectileKind, type Particle, type Projectile } from '../../data';

type Point = Readonly<{ x: number; y: number }>;
export type TrailShot = Readonly<Pick<Projectile, 'owner' | 'kind' | 'element'>>;
export type TrailSegment = Readonly<{
  from: Point;
  to: Point;
  velocity: Readonly<{ vx: number; vy: number }>;
  trailTick: boolean;
}>;

export function createTrailSampler(emit: (p: Particle, token: number) => void) {
  let tracks = new WeakMap<TrailShot, { remainder: number; token: number; color: string }>();
  let serial = 0;

  function sample(shot: TrailShot, step: TrailSegment, random: () => number, terminal: boolean, available: number | null) {
    // Keep the legacy random sequence even when no samples can be drawn.
    const jitterX = step.trailTick ? (random() - 0.5) * 4 : 0;
    const jitterY = step.trailTick ? (random() - 0.5) * 4 : 0;
    const warm = step.trailTick && random() < 0.5;
    if (available === null) return;
    const enemy = shot.owner === 'enemy';
    const preset = SPELL_EFFECTS[shot.element ?? 'fire'].flight;
    const fire = projectileKind(shot) === 'fireball';
    let track = tracks.get(shot);
    if (!track) {
      track = { remainder: 0, token: ++serial, color: enemy ? '#b58cff' : preset.primary };
      tracks.set(shot, track);
    }
    if (terminal) tracks.delete(shot);

    if (step.trailTick) {
      track.color = enemy ? (warm ? '#ff5fd2' : '#b58cff') : (warm ? preset.primary : preset.secondary);
    }
    if(shot.kind==='shard') track.color=warm?'#95afaa':'#4cf1c7';
    const { from, to, velocity } = step;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const spacing = preset.spacing;
    const total = track.remainder + distance;
    const samples = fire ? Math.floor(total / spacing) : Number(step.trailTick);
    if (fire) track.remainder = total % spacing;
    const count = Math.min(samples, available);
    for (let i = 0; i < count; i++) {
      // Spread a partial allocation along the segment, keeping its newest point.
      const back = Math.floor((count - i - 1) * samples / count);
      const t = fire ? 1 - (track.remainder + back * spacing) / distance : 1;
      emit({
        x: from.x + dx * t + (terminal && fire ? 0 : jitterX),
        y: from.y + dy * t + (terminal && fire ? 0 : jitterY),
        vx: -velocity.vx * 0.06,
        vy: -velocity.vy * 0.06 - 4,
        life: 0.28, maxLife: 0.28, color: track.color, size: 2, gravity: 0,
      }, track.token);
    }
  }

  function cancel(shot: TrailShot) {
    const token = tracks.get(shot)?.token;
    tracks.delete(shot);
    return token;
  }

  return { sample, cancel, clear() { tracks = new WeakMap(); } };
}
