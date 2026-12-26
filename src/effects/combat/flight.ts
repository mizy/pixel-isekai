import { PROJECTILE_TRAIL as trail, projectileKind, type Projectile } from '../../data';
import { bloom } from '../magic/radiance';

export type ProjectileView = Readonly<Pick<Projectile, 'x' | 'y' | 'vx' | 'vy' | 'owner' | 'kind' | 'element'>>;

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
      const ice = pr.element === 'ice';
      const enemy = pr.owner === 'enemy';
      const fireball = projectileKind(pr) === 'fireball';
      if (!(overlay && worldLighting && fireball)) {
        bloom(ctx, sx, sy, trail.radius, enemy ? trail.enemyGlow : ice ? '#62cfff' : trail.heroGlow, trail.bloom);
      }
      const angle = Math.atan2(pr.vy, pr.vx);
      ctx.save();
      try {
        ctx.translate(sx, sy);
        ctx.rotate(angle);
        const alpha = ctx.globalAlpha;
        const phase = time * trail.frequency;
        for (let i = 1; i <= trail.segments; i++) {
          const wave = Math.sin(phase - i) * i * trail.amplitude;
          const hot = i <= trail.coreLength;
          // 根部连成亮带，末端交错成两股跳动的火舌。
          const fork = hot ? 0 : (i % 2 ? 1 : -1);
          const height = Math.max(1, Math.round(trail.width - i * trail.taper) - Math.abs(fork));
          ctx.globalAlpha = alpha * trail.opacity * (1 - i / (trail.segments + 1));
          if (enemy) ctx.fillStyle = hot ? '#c9b8ff' : trail.enemyTrail;
          else if (ice) ctx.fillStyle = hot ? '#d2ffff' : '#63acff';
          else if (hot) ctx.fillStyle = i === 1 ? '#fff6d8' : trail.core;
          else ctx.fillStyle = fork > 0 ? trail.tail : '#ff9a4a';
          ctx.fillRect(-i * trail.spacing, Math.round(wave - height / 2) + fork, 4, height);
        }
        if (fireball && !overlay) {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#ff6e35';
          ctx.fillRect(-5, -3, 9, 6);
          ctx.fillStyle = '#ff9a4a';
          ctx.fillRect(-3, -4, 6, 8);
          ctx.fillStyle = '#ffd27a';
          ctx.fillRect(-3, -3, 6, 6);
          ctx.fillStyle = '#fff6d8';
          ctx.fillRect(-2, -2, 5, 4);
        }
      } finally {
        ctx.restore();
      }
      if (!fireball) {
        ctx.fillStyle = 'rgba(181,140,255,0.25)';
        ctx.fillRect(sx - 6, sy - 6, 12, 12);
        ctx.fillStyle = '#6a3fc0';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = '#c9b8ff';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#ff7ad9';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
    }
  } finally {
    ctx.restore();
  }
}
