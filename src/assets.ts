import { ACTION_FRAMES, DIR_ROW, SPRITE_FEET_Y, SPRITE_H, SPRITE_W } from './config';
import type { AnimState, SpriteName } from './types';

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
