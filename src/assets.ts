import { ACTION_FRAMES, DIR_ROW, SPRITE_FEET_Y, SPRITE_H, SPRITE_W } from './config';
import type { AnimState, Monster, SpriteName } from './types';

export interface Assets {
  sprites: Record<SpriteName, HTMLImageElement>;
  panel: HTMLImageElement;
  icons: HTMLImageElement;
  portraits: HTMLImageElement;
  tileset: HTMLImageElement;
}

const SPRITE_NAMES: SpriteName[] = ['hero', 'villager', 'guard', 'merchant', 'mage', 'innkeeper', 'awakened', 'slime', 'goblin'];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image load failed: ${src}`));
    img.src = src;
  });
}

export async function loadAssets(): Promise<Assets> {
  const base = `${import.meta.env.BASE_URL}assets/`;
  const [panel, icons, portraits, tileset, ...spriteImgs] = await Promise.all([
    loadImage(`${base}ui/panel.png`),
    loadImage(`${base}ui/icons.png`),
    loadImage(`${base}ui/portraits.png`),
    loadImage(`${base}tiles/tileset.png`),
    ...SPRITE_NAMES.map((n) => loadImage(`${base}sprites/${n}.png`)),
  ]);
  const sprites = {} as Record<SpriteName, HTMLImageElement>;
  SPRITE_NAMES.forEach((n, i) => {
    sprites[n] = spriteImgs[i]!;
  });
  return { sprites, panel, icons, portraits, tileset };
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

export function drawEntitySprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  e: AnimState,
  opts: SpriteDrawOpts
): void {
  const sx = Math.round(e.x - opts.camX);
  const sy = Math.round(e.y - opts.camY);
  if (sx < -32 || sy < -48 || sx > 480 + 32 || sy > 270 + 48) return;
  if (opts.shadow !== false) {
    ctx.fillStyle = 'rgba(4,6,16,0.42)';
    ctx.fillRect(sx - 6, sy - 2, 12, 3);
    ctx.fillRect(sx - 4, sy + 1, 8, 1);
  }
  const col = entityFrameCol(e, opts.time, opts);
  const row = DIR_ROW[e.dir];
  const dx = sx - SPRITE_W / 2;
  const dy = sy - SPRITE_FEET_Y;
  if (e.flashT > 0) {
    const prev = ctx.filter;
    ctx.filter = 'brightness(2.6) saturate(0.4)';
    ctx.drawImage(img, col * SPRITE_W, row * SPRITE_H, SPRITE_W, SPRITE_H, dx, dy, SPRITE_W, SPRITE_H);
    ctx.filter = prev;
  } else {
    ctx.drawImage(img, col * SPRITE_W, row * SPRITE_H, SPRITE_W, SPRITE_H, dx, dy, SPRITE_W, SPRITE_H);
  }
}

export interface MonsterDrawOpts {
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
  sprites: Record<SpriteName, HTMLImageElement>,
  m: Monster,
  opts: MonsterDrawOpts
): void {
  const sx = Math.round(m.x - opts.camX);
  const sy = Math.round(m.y - opts.camY);
  if (sx < -56 || sy < -80 || sx > 480 + 56 || sy > 270 + 80) return;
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
function drawEraser(ctx: CanvasRenderingContext2D, m: Monster, sx: number, sy: number, time: number, night: number): void {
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
  sprites: Record<SpriteName, HTMLImageElement>,
  m: Monster,
  sx: number,
  sy: number,
  time: number,
  night: number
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
  const col = entityFrameCol(m, time, { time, camX: 0, camY: 0, attackDuration: 0.45, castDuration: 0.45, hurtDuration: 0.24, walkRate: 8 });
  const row = DIR_ROW[m.dir];
  const img = sprites.goblin;
  const dx = sx - 24;
  const dy = sy - 56;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (m.flashT > 0) ctx.filter = 'brightness(2.4) saturate(0.5)';
  else if (m.bossTelegraph && m.bossTelegraph > 0) ctx.filter = `brightness(${(1.25 + 0.2 * Math.sin(time * 24)).toFixed(2)}) saturate(1.3)`;
  else if (night > 0.2) ctx.filter = 'brightness(1.12) saturate(1.1)';
  ctx.drawImage(img, col * SPRITE_W, row * SPRITE_H, SPRITE_W, SPRITE_H, dx, dy, SPRITE_W * 2, SPRITE_H * 2);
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

/** 头像 40x40，索引 0-7，4 列 2 行 */
export function drawPortrait(ctx: CanvasRenderingContext2D, img: HTMLImageElement, index: number, x: number, y: number): void {
  const col = index % 4;
  const row = Math.floor(index / 4);
  ctx.drawImage(img, col * 40, row * 40, 40, 40, x, y, 40, 40);
}

/** 图标 16x16，8 列 2 行；size 可指定整数缩放后的显示尺寸 */
export function drawIcon(ctx: CanvasRenderingContext2D, img: HTMLImageElement, index: number, x: number, y: number, scale = 1): void {
  const col = index % 8;
  const row = Math.floor(index / 8);
  const s = 16 * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, col * 16, row * 16, 16, 16, Math.round(x), Math.round(y), s, s);
}
