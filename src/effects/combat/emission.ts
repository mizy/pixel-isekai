import { IMPACT_SPARKS } from '../../data';
import type { createParticleCloud } from './particles';

type Cloud = ReturnType<typeof createParticleCloud>;
type Point = Readonly<{ x: number; y: number }>;

export function spawnBurst(
  cloud: Cloud, random: () => number, x: number, y: number, color: string, count: number,
  distant: boolean, lowDetail: boolean,
) {
  cloud.setDetail(lowDetail);
  for (let i = 0; i < count; i++) {
    const ang = random() * Math.PI * 2;
    const sp = 16 + random() * 44;
    const kind = distant ? 'distant' : i < IMPACT_SPARKS.cpu.feedback ? 'impact' : 'spark';
    cloud.spawn({
      x, y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 12,
      life: 0.3 + random() * 0.35,
      maxLife: 0.65,
      color,
      size: random() < 0.3 ? 3 : 2,
      gravity: 40,
    }, kind);
  }
}

export function spawnRewriteRing(cloud: Cloud, p: Point, lowDetail: boolean) {
  cloud.setDetail(lowDetail);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    cloud.spawn({
      x: p.x + Math.cos(a) * 22,
      y: p.y - 10 + Math.sin(a) * 16,
      vx: Math.cos(a) * 30,
      vy: Math.sin(a) * 22 - 8,
      life: 0.5, maxLife: 0.5,
      color: i % 2 === 0 ? '#c9b8ff' : '#7fe7ff',
      size: 3, gravity: 0,
    }, 'warning');
  }
}

export function spawnSwingSparks(
  cloud: Cloud, random: () => number, cx: number, cy: number, fx: number, fy: number,
  color: string, lowDetail: boolean,
) {
  cloud.setDetail(lowDetail);
  for (let i = 0; i < 3; i++) {
    cloud.spawn({
      x: cx + (random() - 0.5) * 10,
      y: cy + (random() - 0.5) * 10,
      vx: fx * 26 + (random() - 0.5) * 24,
      vy: fy * 26 + (random() - 0.5) * 24,
      life: 0.18, maxLife: 0.18, color, size: 2, gravity: 0,
    }, 'spark');
  }
}
