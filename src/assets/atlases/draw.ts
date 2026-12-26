import type { AnimState, Monster } from '../../data';
import { ACTION_FRAMES, DIR_ROW, SPRITE_FEET_Y, SPRITE_H, SPRITE_W } from '../../data';

/**
 * 蓝斗篷只换「中低明度的青蓝衣料」色域：保留青色镶边/高光与 dawn-skill 里的青色光效，
 * 也不碰肤色、头发、金边与武器金属反光。
 */
function isCloakCloth(r: number, g: number, b: number): boolean {
  if (!(g > r + 10 && b > g && g > 40)) return false;
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b);
  if (mx <= 0 || mx === mn) return false;
  const v = mx / 255,
    s = (mx - mn) / mx;
  let h =
    mx === g
      ? 60 * ((b - r) / (mx - mn)) + 120
      : mx === b
        ? 60 * ((r - g) / (mx - mn)) + 240
        : 60 * ((g - b) / (mx - mn)) + 360;
  h = (h + 360) % 360;
  return h >= 183 && h <= 216 && s >= 0.33 && v <= 0.6;
}
// 蓝斗篷沿用同一组关键帧，只替换衣料色阶，保留青色高光、肤色、头发和金边。
export function royalSheet(source: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const c = canvas.getContext('2d')!;
  c.drawImage(source, 0, 0);
  const pixels = c.getImageData(0, 0, 384, 384);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    if (isCloakCloth(d[i], d[i + 1], d[i + 2])) {
      d[i + 1] *= 0.67;
      d[i + 2] *= 1.55;
    }
  }
  c.putImageData(pixels, 0, 0);
  return canvas;
}

/**
 * 底部带（y 72–94）里双腿是否真的分成两只靴：中间列存在连续透明间隙才算可分片抬脚。
 * 长裙/长袍/长发/披风连成一片时返回 null（整格一起小幅起伏，避免横向劈开）。
 */
function legSplitRow(source: HTMLImageElement, x: number, y: number): number | null {
  try {
    const probe = document.createElement('canvas');
    probe.width = probe.height = 96;
    const g = probe.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(source, x, y, 96, 96, 0, 0, 96, 96);
    const d = g.getImageData(0, 0, 96, 96).data;
    const solid = (px: number, py: number) => d[(py * 96 + px) * 4 + 3] > 110;
    let bottom = -1;
    for (let py = 95; py >= 0 && bottom < 0; py--)
      for (let px = 0; px < 96; px++)
        if (solid(px, py)) {
          bottom = py;
          break;
        }
    if (bottom < 0) return null;
    let gapTop = -1;
    for (let py = bottom; py >= 60; py--) {
      let left = false,
        right = false,
        mid = false;
      for (let px = 0; px < 96; px++)
        if (solid(px, py)) {
          if (px < 46) left = true;
          else if (px > 50) right = true;
          else mid = true;
        }
      if (left && right && !mid) gapTop = py;
      else break;
    }
    if (gapTop < 72 || bottom - gapTop + 1 < 5) return null;
    let leftPx = 0,
      rightPx = 0;
    for (let py = gapTop; py <= bottom; py++)
      for (let px = 0; px < 96; px++)
        if (solid(px, py)) {
          if (px < 48) leftPx++;
          else rightPx++;
        }
    return leftPx >= 25 && rightPx >= 25 ? gapTop : null;
  } catch {
    return null;
  }
}

export function townWalk(source: HTMLImageElement): HTMLCanvasElement {
  const strip = document.createElement('canvas');
  strip.width = 768;
  strip.height = 1536;
  const c = strip.getContext('2d')!;
  // 每人八步，相位与 playFrames 的 animT 一致（stride 0..1，sin）。
  // 只有底部带确实分成两只靴（中间透明间隙连续 ≥5 行）的格才分片抬脚/横移；
  // 长裙/长袍/长发/披风连成一片的格整格小幅起伏，不横向劈开接缝。
  for (let i = 2; i < 16; i++) {
    const x = (i % 4) * 96,
      y = (i >> 2) * 96,
      v = i * 96;
    const split = legSplitRow(source, x, y);
    for (let k = 0; k < 8; k++) {
      const u = k * 96;
      const stride = Math.sin((k * Math.PI) / 4);
      const bob = Math.round(Math.abs(stride) * 2);
      if (split === null) {
        c.drawImage(source, x, y, 96, 96, u, v - bob, 96, 96);
        continue;
      }
      const legH = 96 - split;
      for (let j = 0; j < 2; j++) {
        const step = stride * (j ? 1 : -1);
        c.drawImage(
          source,
          x + 48 * j,
          y + split,
          48,
          legH,
          u + j * 48 + Math.round(step * 2),
          v + split - bob - Math.round(Math.max(0, step) * 6),
          48,
          legH,
        );
      }
      // 上半身最后绘制，盖住抬脚起点，接缝列本身透明不会切到衣料。
      c.drawImage(source, x, y, 96, split, u, v - bob, 96, split);
    }
  }
  return strip;
}

export interface SpriteDrawOpts {
  time: number;
  camX: number;
  camY: number;
  /** 攻击/施法动作总时长，用于把计时器映射到 4 帧 */
  attackDuration?: number;
  castDuration?: number;
  hurtDuration?: number;
  /** 9 帧/秒的行走动画速度 */
  walkRate?: number;
  shadow?: boolean;
  /** 体型缩放（像素整数倍），默认 1 */
  hasOwnShadow?: boolean;
}

export function entityFrameCol(e: AnimState, time: number, opts: SpriteDrawOpts): number {
  const atkDur = opts.attackDuration ?? 0.36;
  const castDur = opts.castDuration ?? 0.36;
  const hurtDur = opts.hurtDuration ?? 0.24;
  if (e.attackT > 0) {
    const p = 1 - e.attackT / atkDur;
    return ACTION_FRAMES.attack + Math.max(0, Math.min(3, Math.floor(p * 4)));
  }
  if (e.castT > 0) {
    const p = 1 - e.castT / castDur;
    return ACTION_FRAMES.cast + Math.max(0, Math.min(3, Math.floor(p * 4)));
  }
  if (e.hurtT > 0) {
    return ACTION_FRAMES.hurt + (e.hurtT / hurtDur > 0.5 ? 0 : 1);
  }
  if (e.moving) {
    return ACTION_FRAMES.walk + (Math.floor(e.animT * (opts.walkRate ?? 9)) % 4);
  }
  return ACTION_FRAMES.idle + (Math.floor(time * 1.5 + e.phase) % 2);
}

/**
 * 精灵表源帧尺寸：AI 高清表 1152×384（72×96/帧），程序化回退表 384×128（24×32/帧）。
 * 逻辑绘制尺寸恒为 24×32；在 ctx 的 R 倍变换下，R=3 时 HD 源 1:1 输出。
 */
function spriteSourceFrame(img: HTMLImageElement): { w: number; h: number } {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (w >= 16 * 2 && h >= 4 * 2) return { w: w / 16, h: h / 4 };
  return { w: SPRITE_W, h: SPRITE_H };
}

export function drawSpriteFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  col: number,
  row: number,
  dx: number,
  dy: number,
  dstW: number,
  dstH: number,
): void {
  const src = spriteSourceFrame(img);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, col * src.w, row * src.h, src.w, src.h, dx, dy, dstW, dstH);
}

export function drawEntitySprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  e: AnimState,
  opts: SpriteDrawOpts,
): void {
  const sx = e.x - opts.camX;
  const sy = e.y - opts.camY;

  if (opts.shadow !== false) {
    ctx.fillStyle = 'rgba(4,6,16,0.42)';
    ctx.fillRect(sx - 6, sy - 2, 12, 3);
    ctx.fillRect(sx - 4, sy + 1, 8, 1);
  }
  const col = entityFrameCol(e, opts.time, opts);
  const row = DIR_ROW[e.dir];
  const dx = sx - SPRITE_W / 2;
  const step = (e.animT * (opts.walkRate ?? 9) * Math.PI) / 2;
  const rise =
    e.attackT > 0
      ? 3 * Math.sin((Math.PI * e.attackT) / (opts.attackDuration ?? 0.4))
      : e.moving
        ? Math.abs(Math.sin(step)) * 1.8
        : Math.sin(opts.time * 3 + e.phase) * 0.45;
  const dy = sy - SPRITE_FEET_Y - rise;
  if (e.flashT > 0) {
    const prev = ctx.filter;
    ctx.filter = 'brightness(2.6) saturate(0.4)';
    drawSpriteFrame(ctx, img, col, row, dx, dy, SPRITE_W, SPRITE_H);
    ctx.filter = prev;
  } else {
    drawSpriteFrame(ctx, img, col, row, dx, dy, SPRITE_W, SPRITE_H);
  }
}

export interface MonsterDrawOpts {
  width?: number;
  height?: number;
  time: number;
  camX: number;
  camY: number;
  /** 夜晚系数（0..1）：>0.2 时给普通魔物加暖色轮廓光 */
  night?: number;
}

/**
 * 统一的魔物绘制入口：史莱姆 / 哥布林使用精灵表；擦除团（eraser）与哥布林王（goblin_king）
 * 为运行时程序化像素绘制（无新增图片文件）。
 */
export function drawMonsterSprite(
  ctx: CanvasRenderingContext2D,
  sprites: Record<'slime' | 'goblin', HTMLImageElement>,
  m: Monster,
  opts: MonsterDrawOpts,
): void {
  const sx = Math.round(m.x - opts.camX);
  const sy = Math.round(m.y - opts.camY);
  if (sx < -56 || sy < -80 || sx > (opts.width ?? 480) + 56 || sy > (opts.height ?? 270) + 80) return;
  const night = opts.night ?? 0;
  if (m.kind === 'eraser') {
    drawEraser(ctx, m, sx, sy, opts.time, night);
    return;
  }
  if (m.kind === 'goblin_king') {
    drawGoblinKing(ctx, sprites, m, sx, sy, opts.time, night);
    return;
  }
  const frameOpts = {
    time: opts.time,
    camX: opts.camX,
    camY: opts.camY,
    attackDuration: 0.4,
    castDuration: 0.4,
    hurtDuration: 0.22,
    walkRate: m.kind === 'slime' ? 6 : 9,
  };
  if (night > 0.2) {
    ctx.save();
    ctx.shadowColor = `rgba(255,228,150,${(0.55 * night).toFixed(2)})`;
    ctx.shadowBlur = 5;
    ctx.filter = `brightness(${(1 + night * 0.3).toFixed(2)}) saturate(1.15)`;
    drawEntitySprite(ctx, sprites[m.kind], m, frameOpts);
    ctx.restore();
  } else {
    drawEntitySprite(ctx, sprites[m.kind], m, frameOpts);
  }
  if ((m.stunT ?? 0) > 0) drawStunStars(ctx, sx, sy - 40, opts.time);
}

function drawStunStars(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  for (let i = 0; i < 3; i++) {
    const a = time * 4 + (i / 3) * Math.PI * 2;
    const px = Math.round(x + Math.cos(a) * 11);
    const py = Math.round(y + Math.sin(a) * 4);
    ctx.fillStyle = '#ffe25a';
    ctx.fillRect(px - 1, py - 2, 3, 1);
    ctx.fillRect(px - 2, py - 1, 5, 2);
    ctx.fillRect(px - 1, py + 1, 3, 1);
  }
}

/** 擦除团（夜潮小怪）：白灰橡皮块 + 品红/青色故障像素，盯着墨锚啃 */
function drawEraser(
  ctx: CanvasRenderingContext2D,
  m: Monster,
  sx: number,
  sy: number,
  time: number,
  night: number,
): void {
  const bob = Math.round(Math.sin(time * 5 + m.phase) * 1.5);
  const y = sy + bob;
  // 影子
  ctx.fillStyle = 'rgba(4,6,16,0.42)';
  ctx.fillRect(sx - 10, sy - 2, 20, 4);
  // 故障拖尾
  for (let i = 0; i < 4; i++) {
    const ph = (time * 2.2 + i * 0.27 + m.phase) % 1;
    const gx = sx - 14 + Math.floor(Math.sin(i * 7.1 + time * 9) * 6) - Math.floor(ph * 8);
    const gy = y - 22 + i * 5;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,122,217,0.55)' : 'rgba(127,231,255,0.5)';
    ctx.fillRect(gx, gy, 4 + (i % 2) * 2, 2);
  }
  const flash = m.flashT > 0 || m.hurtT > 0;
  const body = flash ? '#ffffff' : '#d9dcf0';
  const top = flash ? '#ffffff' : '#f6f8ff';
  const side = flash ? '#e6e8ff' : '#a9aed2';
  // 橡皮主体（略呈方块）
  ctx.fillStyle = '#22243d';
  ctx.fillRect(sx - 11, y - 23, 22, 18);
  ctx.fillStyle = body;
  ctx.fillRect(sx - 10, y - 22, 20, 16);
  ctx.fillStyle = top;
  ctx.fillRect(sx - 10, y - 22, 20, 7);
  ctx.fillStyle = '#ff7ad9';
  ctx.fillRect(sx - 10, y - 12, 20, 4);
  ctx.fillStyle = side;
  ctx.fillRect(sx - 10, y - 8, 20, 2);
  // 擦除缺角
  ctx.fillStyle = 'rgba(12,11,26,0.9)';
  ctx.fillRect(sx + 6, y - 22, 4, 4);
  ctx.fillRect(sx - 9, y - 9, 3, 3);
  // 眼睛
  ctx.fillStyle = '#1b1730';
  ctx.fillRect(sx - 6, y - 18, 4, 4);
  ctx.fillRect(sx + 2, y - 18, 4, 4);
  ctx.fillStyle = '#ff5fd2';
  ctx.fillRect(sx - 5, y - 17, 2, 2);
  ctx.fillRect(sx + 3, y - 17, 2, 2);
  if (night > 0.2) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(sx - 12, y - 24, 24, 20);
  }
  if ((m.stunT ?? 0) > 0) drawStunStars(ctx, sx, y - 34, time);
}

/** 哥布林王：哥布林精灵 2× 放大 + 猩红披风 + 金冠（运行时程序化绘制） */
function drawGoblinKing(
  ctx: CanvasRenderingContext2D,
  sprites: Record<'slime' | 'goblin', HTMLImageElement>,
  m: Monster,
  sx: number,
  sy: number,
  time: number,
  night: number,
): void {
  // 影子
  ctx.fillStyle = 'rgba(4,6,16,0.48)';
  ctx.fillRect(sx - 22, sy - 4, 44, 7);
  ctx.fillRect(sx - 16, sy + 3, 32, 3);
  // 披风（在身后摆动）
  const sway = Math.round(Math.sin(time * 4 + m.phase) * 2);
  ctx.fillStyle = '#3a1020';
  ctx.fillRect(sx - 20 + sway, sy - 44, 40, 40);
  ctx.fillStyle = '#7a1c34';
  ctx.fillRect(sx - 16 + sway, sy - 40, 32, 34);
  ctx.fillStyle = '#c02a4a';
  ctx.fillRect(sx - 14 + sway, sy - 38, 4, 26);
  // 身体（哥布林精灵 2×）
  const col = entityFrameCol(m, time, {
    time,
    camX: 0,
    camY: 0,
    attackDuration: 0.45,
    castDuration: 0.45,
    hurtDuration: 0.24,
    walkRate: 8,
  });
  const row = DIR_ROW[m.dir];
  const img = sprites.goblin;
  const dx = sx - 24;
  const dy = sy - 56;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (m.flashT > 0) ctx.filter = 'brightness(2.4) saturate(0.5)';
  else if (m.bossTelegraph && m.bossTelegraph > 0)
    ctx.filter = `brightness(${(1.25 + 0.2 * Math.sin(time * 24)).toFixed(2)}) saturate(1.3)`;
  else if (night > 0.2) ctx.filter = 'brightness(1.12) saturate(1.1)';
  drawSpriteFrame(ctx, img, col, row, dx, dy, SPRITE_W * 2, SPRITE_H * 2);
  ctx.restore();
  // 金冠
  const cy = dy + 1;
  ctx.fillStyle = '#6b4a10';
  ctx.fillRect(sx - 13, cy - 1, 26, 8);
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(sx - 12, cy, 24, 5);
  ctx.fillRect(sx - 12, cy - 5, 5, 6);
  ctx.fillRect(sx - 3, cy - 7, 6, 8);
  ctx.fillRect(sx + 7, cy - 5, 5, 6);
  ctx.fillStyle = '#fff2b0';
  ctx.fillRect(sx - 11, cy, 8, 2);
  ctx.fillStyle = '#ff5f7a';
  ctx.fillRect(sx - 1, cy + 1, 3, 3);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(sx - 10, cy + 2, 2, 2);
  // 红眼怒光
  if (m.bossTelegraph && m.bossTelegraph > 0) {
    ctx.fillStyle = '#ff4a5a';
    ctx.fillRect(sx - 2, cy + 18, 4, 2);
  }
  if ((m.stunT ?? 0) > 0) drawStunStars(ctx, sx, sy - 70, time);
}
