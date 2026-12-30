import { paintProtection } from '../overworld/protection';
import { paintDeparture, paintMonsterAction } from '../../animation';
import { creatureSkin } from '../../assets';
import { bossChargePreview, bossMoveEffect, bossSlamHitRadius, volleyOrb } from '../../combat';

type Monster = Readonly<Parameters<typeof paintMonsterAction>[2]>;
type Lamp = Readonly<{
  x: number;
  y: number;
  r: number;
  color: readonly number[];
  intensity: number;
}>;

export type DungeonLevelView = Readonly<{
  camX: number;
  camY: number;
  viewW: number;
  viewH: number;
  portrait: boolean;
  time: number;
  overlay: boolean;
  hudOnly?: boolean;
  width?: number;
  height: number;
  staticCanvas: () => CanvasImageSource;
  lamps: readonly Lamp[];
  player: Readonly<{ x: number; y: number; barrierT: number }>;
  boss: Monster | null;
  monsters: readonly Monster[];
  motionTime?: number;
  exits?: import('../overworld/snapshot').SceneSnapshot['exits'];
  sprites: Readonly<NonNullable<Parameters<typeof paintMonsterAction>[1]>>;
}>;

export function drawDungeonLevel(
  ctx: CanvasRenderingContext2D,
  view: DungeonLevelView,
  drawHero: () => void,
): void {
  const {
    camX,
    camY,
    viewW,
    viewH,
    width = Infinity,
    time,
    overlay,
    height,
    staticCanvas,
    lamps,
    player,
    boss,
    monsters,
    sprites,
  } = view;
  // Short rooms may expose both axes. Clip to the exterior so HUD compositing
  // never paints bricks over terrain, characters or telegraphs.
  if (viewW > width || viewH > height) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, viewW, viewH);
    ctx.rect(-camX, -camY, Number.isFinite(width) ? width : viewW + camX, height);
    ctx.clip('evenodd');
    ctx.fillStyle = '#101025';
    ctx.fillRect(0, 0, viewW, viewH);
    for (let row = Math.floor(camY / 12); row * 12 < camY + viewH; row++) {
      for (let x = Math.floor(camX / 24) * 24 - 24 + (row & 1) * 12; x < camX + viewW; x += 24) {
        if (x >= 0 && x + 24 <= width && row >= 0 && row * 12 + 12 <= height) continue;
        ctx.fillStyle = (row + Math.floor(x / 24)) % 3 === 0 ? '#22213d' : '#191932';
        ctx.fillRect(x - camX, row * 12 - camY, 23, 11);
      }
    }
    ctx.restore();
  }
  if (!view.hudOnly) {
  if (!overlay) ctx.drawImage(staticCanvas(), -camX, -camY);
  // GPU 场景已在底层画好角色，玩家附近为战斗保留明度。
  const shade = ctx.createRadialGradient(
    player.x - camX,
    player.y - camY - 12,
    16,
    player.x - camX,
    player.y - camY - 12,
    110,
  );
  shade.addColorStop(0, 'rgba(4,6,18,0.05)');
  shade.addColorStop(1, 'rgba(4,6,18,0.38)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lamps) {
    const lx = l.x - camX;
    const ly = l.y - camY;
    if (lx < -l.r || ly < -l.r || lx > viewW + l.r || ly > viewH + l.r) continue;
    const flick = 0.86 + 0.14 * Math.sin(time * 9 + l.x * 0.13);
    const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, l.r);
    const [cr, cg, cb] = l.color;
    g.addColorStop(0, `rgba(${cr},${cg},${cb},${(0.34 * l.intensity * flick).toFixed(3)})`);
    g.addColorStop(0.5, `rgba(${cr},${cg},${cb},${(0.13 * l.intensity * flick).toFixed(3)})`);
    g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(lx - l.r, ly - l.r, l.r * 2, l.r * 2);
    // 每盏灯的火星错开相位，不占用战斗粒子配额。
    for (let i = 0; i < 3; i++) {
      const t = (time * 0.65 + i / 3 + Math.abs(l.x + l.y) * 0.017) % 1;
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${0.78 * Math.sin(Math.PI * t)})`;
      ctx.fillRect(
        Math.round(lx + Math.sin(i * 2 + time * 2 + t * 4) * 5),
        Math.round(ly - 4 - 19 * t),
        1,
        2,
      );
    }
  }
  {
    const px = Math.round(player.x - camX);
    const py = Math.round(player.y - camY - 12);
    const g = ctx.createRadialGradient(px, py, 1, px, py, 36);
    g.addColorStop(0, 'rgba(120,225,255,0.045)');
    g.addColorStop(1, 'rgba(100,180,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - 36, py - 36, 72, 72);
  }
  ctx.globalCompositeOperation = 'source-over';

  const chargePreview = boss?.bossMove === 'charge' && !boss.dead && (boss.bossTelegraph ?? 0) > 0
    ? bossChargePreview(boss, width, height) : undefined;
  drawWarning(ctx, { boss, player, time, camX, camY, chargePreview });
  }
  // 深度排序实体
  type Drawable = { y: number; draw: () => void };
  const list: Drawable[] = [];
  if (!view.overlay) for (const exit of view.exits ?? []) {
    list.push({ y: exit.y, draw: () => paintDeparture(ctx, sprites, exit, camX, camY) });
  }
  for (const m of monsters) {
    if (m.dead) continue;
    list.push({
      y: m.y,
      draw: () => {
        // WebGPU renders every monster kind as depth sprites; only the Canvas fallback draws them.
        paintMonsterAction(ctx, overlay ? null : sprites, m, {
          width: viewW,
          height: viewH,
          time: view.motionTime ?? time,
          camX,
          camY,
          night: 0.25,
        }, overlay && m.kind === 'goblin_king' ? creatureSkin(sprites, m.kind) : undefined);
        if (m.kind !== 'goblin_king' && m.hp < m.maxHp) {
          const sx = Math.round(m.x - camX) - 11;
          const sy = Math.round(m.y - camY) - 38;
          ctx.fillStyle = 'rgba(8,9,20,0.85)';
          ctx.fillRect(sx - 1, sy - 1, 24, 5);
          ctx.fillStyle = '#4a1f26';
          ctx.fillRect(sx, sy, 22, 3);
          ctx.fillStyle = m.role === 'summon' ? '#ff9a6a' : '#ff6b6b';
          ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 3);
        }
      },
    });
  }
  list.push({
    y: player.y,
    draw: () => !overlay && drawHero(),
  });
  list.sort((a, b) => a.y - b.y);
  for (const it of list) it.draw();
}

type ChargePreview = ReturnType<typeof bossChargePreview>;

// Nonzero fill over independent, equally wound subpaths paints the union once.
// Using a stroke for each sample would overpaint the interior and suggest
// phantom boundaries. The outer colour reaches the real hit perimeter; the
// inset layer creates a rim *inside* it, without adding apparent hit radius.
function paintChargeWarning(ctx: CanvasRenderingContext2D, preview: ChargePreview,
  camX: number, camY: number, pulse: number) {
  const { radius, centers } = preview;
  if (!centers.length) return;
  const union = (r: number, fill: string) => {
    ctx.beginPath();
    for (const [i, p] of centers.entries()) {
      const prev = centers[i - 1];
      if (prev?.x === p.x && prev.y === p.y) continue;
      const x = p.x - camX, y = p.y - camY;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = fill;
    ctx.fill();
  };
  union(radius, `rgba(255,150,90,${(0.36 + pulse * 0.45).toFixed(2)})`);
  union(radius - 1.5, `rgba(178,52,24,${(0.22 + pulse * 0.32).toFixed(2)})`);

  // A thin directional guide follows the locked, wall-clamped post-move
  // centers. Its endpoint is the last actual simulation step, not speed*.42.
  ctx.strokeStyle = 'rgba(255,224,159,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centers[0]!.x - camX, centers[0]!.y - camY);
  for (const p of centers.slice(1)) ctx.lineTo(p.x - camX, p.y - camY);
  ctx.stroke();
  const end = centers[centers.length - 1]!;
  ctx.fillStyle = 'rgba(255,190,120,0.85)';
  ctx.fillRect(Math.round(end.x - camX) - 3, Math.round(end.y - camY) - 3, 6, 6);
}

// A scatter volley is a burst from the chest, not an area hit. Each shard
// indicates the short possible launch sector, never a predicted flight lane.
// Sampling the pure owner query does not reserve or consume combat RNG.
function paintVolleyWarning(ctx: CanvasRenderingContext2D, boss: Monster,
  player: DungeonLevelView['player'], camX: number, camY: number) {
  const effect = bossMoveEffect('volley', boss.bossPhase ?? 1, boss, player);
  if (effect?.kind !== 'volley') return;
  // The final fixed-tick remainder may stay positive while the pool is full.
  // Reach a stable ready pose there rather than animating a phantom release.
  const ready = Math.max(0, Math.min(1, (0.5 - (boss.bossTelegraph ?? 0)) / 0.48));
  const reach = 16 + ready * 6; // beyond the actual 16px spawn radius
  const point = (index: number, roll: number, distance: number) => {
    const shot = volleyOrb(boss, index, effect.count, roll);
    const speed = Math.hypot(shot.vx, shot.vy);
    return [shot.x - camX + shot.vx / speed * distance,
      shot.y - camY + shot.vy / speed * distance] as const;
  };
  // Separate chevrons preserve negative space even in the twelve-shot phase.
  // Both edges sample the actual jitter bounds; the tip lies halfway between.
  ctx.fillStyle = `rgba(255,122,217,${(0.78 + ready * 0.22).toFixed(2)})`;
  ctx.beginPath();
  for (let i = 0; i < effect.count; i++) {
    ctx.moveTo(...point(i, 0, reach - 12));
    ctx.lineTo(...point(i, 0.5, reach));
    ctx.lineTo(...point(i, 1, reach - 12));
    ctx.lineTo(...point(i, 0.5, reach - 7));
    ctx.closePath();
  }
  ctx.fill();
  // Bright tips remain readable against dark terrain without adding a ring.
  ctx.beginPath();
  for (let i = 0; i < effect.count; i++) {
    ctx.moveTo(...point(i, 0, reach - 12));
    ctx.lineTo(...point(i, 0.5, reach));
    ctx.lineTo(...point(i, 1, reach - 12));
  }
  ctx.strokeStyle = '#50254d';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,177,232,${(0.95 + ready * 0.05).toFixed(2)})`;
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawWarning(ctx: CanvasRenderingContext2D,
  { boss, player, time, camX, camY, chargePreview }:
    Pick<DungeonLevelView, 'boss' | 'player' | 'time' | 'camX' | 'camY'> & { chargePreview?: ChargePreview }) {
  // Boss 蓄力预警
  if (boss && !boss.dead && (boss.bossTelegraph ?? 0) > 0) {
    const b = boss;
    const bx = b.x - camX;
    const by = b.y - camY;
    const ph = b.bossPhase ?? 1;
    const pulse = 0.3 + 0.22 * Math.sin(time * 20);
    if (b.bossMove === 'slam') {
      // Use the exact center-distance hit radius (already includes the margin).
      const r = bossSlamHitRadius(ph);
      ctx.fillStyle = `rgba(255,80,80,${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,120,0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (b.bossMove === 'volley') {
      paintVolleyWarning(ctx, b, player, camX, camY);
    } else if (b.bossMove === 'charge' && chargePreview) {
      paintChargeWarning(ctx, chargePreview, camX, camY, pulse);
    }
  }
  paintProtection(ctx,player,time,camX,camY);
}
