import { PROJECTILE_TRAIL as trail, projectileKind, type Projectile } from '../../data';
import { bloom } from '../magic/radiance';

export type ProjectileView = Readonly<Pick<Projectile, 'x' | 'y' | 'vx' | 'vy' | 'owner' | 'kind'>>;

// The WebGPU sprite layer already owns the fireball sprite.
export function paintProjectiles(
  ctx: CanvasRenderingContext2D,
  shots: readonly ProjectileView[],
  time: number,
  camX: number,
  camY: number,
  overlay: boolean,
  worldLighting = false,
): void {
  if (!shots.length) return;
  ctx.save();
  try {
    for (const pr of shots) {
      const sx = pr.x - camX;
      const sy = pr.y - camY;
      const enemy = pr.owner === 'enemy';
      const fireball = projectileKind(pr) === 'fireball';
      if (!(overlay && worldLighting && fireball)) {
        bloom(ctx, sx, sy, trail.radius, enemy ? trail.enemyGlow : trail.heroGlow, trail.bloom);
      }
      const angle = Math.atan2(pr.vy, pr.vx);
      ctx.save();
      try {
        ctx.translate(sx, sy);
        ctx.rotate(angle);
        for (let i = 1; i <= trail.segments; i++) {
          ctx.globalAlpha = trail.opacity * (1 - i / (trail.segments + 1));
          ctx.fillStyle = enemy ? trail.enemyTrail : i > trail.coreLength ? trail.tail : trail.core;
          const w = trail.width - i * trail.taper;
          const wave = Math.sin(time * trail.frequency - i) * i * trail.amplitude;
          ctx.fillRect(-i * trail.spacing, wave - w / 2, 4, w);
        }
      } finally {
        ctx.restore();
      }
      if (overlay && fireball) continue;
      if (!fireball) {
        ctx.fillStyle = 'rgba(181,140,255,0.25)';
        ctx.fillRect(sx - 6, sy - 6, 12, 12);
        ctx.fillStyle = '#6a3fc0';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = '#c9b8ff';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#ff7ad9';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      } else {
        ctx.fillStyle = 'rgba(127,231,255,0.25)';
        ctx.fillRect(sx - 7, sy - 7, 14, 14);
        ctx.fillStyle = '#ff9a4a';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = '#ffd27a';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#fff6d8';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
    }
  } finally {
    ctx.restore();
  }
}
