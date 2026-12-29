import { directLight, lighting, type MonsterSheets } from './monster-light';
import type { AnimState, Monster } from '../../data';
import { drawRegalia, drawMantle } from './goblin-king';
import { drawRift } from './eraser';
import { hammerStep, WILD, wildKind, type WildKind, FIELD_BOSSES, WOLF_POUNCE, MONSTER_FRAMES, ACTION_FRAMES, DIR_ROW, SPRITE_FEET_Y, SPRITE_H, SPRITE_W } from '../../data';

// Visual variant only. Keep forest_wolf as the combat and animation kind.
export function monsterSheetKey(kind: WildKind | 'slime' | 'goblin' | 'forest_wolf', wolfKing = false, fieldBoss?: Monster['fieldBoss']) {
  if (fieldBoss && FIELD_BOSSES[fieldBoss].kind === kind) return fieldBoss;
  return kind === 'forest_wolf' && wolfKing ? 'wolf_king' : kind;
}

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
      // 重心先向支撑脚移动，再回到中线。整像素取样避免小尺寸闪烁。
      const sway = [0, 1, 2, 2, 1, -1, -2, -2][k];
      const bob = [0, 1, 2, 1, 0, 1, 2, 1][k];
      c.save();
      c.beginPath();
      c.rect(u, v, 96, 96);
      c.clip();
      c.translate(sway, 0);
      if (split === null) {
        c.drawImage(source, x, y, 96, 96, u, v - bob, 96, 96);
        c.restore();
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
      c.restore();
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
  fixedFeet?: boolean;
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
  const dy = sy - SPRITE_FEET_Y - (opts.fixedFeet ? 0 : rise);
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
import { launchHeight } from '../../data';
export function drawMonsterSprite(
  ctx: CanvasRenderingContext2D,
  sprites: MonsterSheets,
  m: Monster,
  opts: MonsterDrawOpts,
): void {
  const sx = Math.round(m.x - opts.camX);
  const sy = Math.round(m.y - opts.camY) - launchHeight(m);
  if (sx < -56 || sy < -80 || sx > (opts.width ?? 480) + 56 || sy > (opts.height ?? 270) + 80) return;
  const night = opts.night ?? 0;
  if (m.kind === 'eraser') {
    drawEraser(ctx, m, sx, sy, opts.time, night, sprites[lighting]);
    return;
  }
  if (m.kind === 'goblin_king') {
    drawGoblinKing(ctx, sprites, m, sx, sy, opts.time, night);
    return;
  }
  const img = sprites[monsterSheetKey(m.kind, m.wolfKing, m.fieldBoss)] ?? sprites[m.kind];
  if (!img) return;
  const frameOpts = {
    fixedFeet: true,
    time: opts.time,
    camX: opts.camX,
    camY: opts.camY + launchHeight(m),
    attackDuration: 0.4,
    castDuration: m.fieldBoss ? FIELD_BOSSES[m.fieldBoss].windup : wildKind(m.kind) ? WILD[m.kind].windup : m.kind === 'forest_wolf' ? WOLF_POUNCE.windup : 0.4,
    hurtDuration: 0.22,
    walkRate: m.kind === 'slime' ? 6 : 9,
  };
  const halo = night > 0.2 ? night : 0;
  const filter = m.flashT > 0 ? (m.hurtT > 0.18 ? 'brightness(2.1) saturate(0.6)' : 'brightness(1.25)')
    : halo ? `brightness(${(1 + night * 0.3).toFixed(2)}) saturate(1.15)` : '';
  if (!filter) drawEntitySprite(ctx, img, m, frameOpts);
  else {
    const light = sprites[lighting] ?? directLight;
    light(ctx, sx, sy, filter, halo, (layer, x, y) => {
      drawEntitySprite(layer, img, m.flashT > 0 ? { ...m, flashT: 0 } : m, {
        ...frameOpts, camX: opts.camX + sx - x, camY: frameOpts.camY + sy - y,
      });
    });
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
  light = directLight,
): void {
  ctx.fillStyle = 'rgba(4,6,16,0.42)';
  ctx.fillRect(sx - 10, sy - 2, 20, 4);
  const col = entityFrameCol(m, time, { time, camX: 0, camY: 0, ...MONSTER_FRAMES.kingTiming });
  let y = sy;
  light(ctx, sx, sy, night > 0.2 ? 'brightness(1.1)' : '', 0, (layer, ax, ay) => {
    y += drawRift(layer, m, ax, ay, time, col) - ay;
  });
  if ((m.stunT ?? 0) > 0) drawStunStars(ctx, sx, y - 34, time);
}

/** 保留原图集的步态底层，按同一列装配王的护甲、头部与武器。 */
function drawGoblinKing(
  ctx: CanvasRenderingContext2D,
  sprites: MonsterSheets,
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
  const sway = Math.round(Math.sin(time * 4 + m.phase) * 2);
  const col = entityFrameCol(m, time, { time, camX: 0, camY: 0, ...MONSTER_FRAMES.kingTiming });
  const warning = m.flashT <= 0 && (m.bossTelegraph ?? 0) > 0;
  const filter = m.flashT > 0 ? 'brightness(2.4) saturate(0.5)'
    : warning ? 'brightness(1.25) saturate(1.3)'
    : night > 0.2 ? 'brightness(1.12) saturate(1.1)' : '';
  const light = sprites[lighting] ?? directLight;
  light(ctx, sx, sy, filter, 0, (ctx, sx, sy) => {
    if (m.dir !== 'up') drawMantle(ctx, sx, sy, m.dir, col, sway, warning, hammerStep(m.attackT));
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx - 12, sy - 31, 24, 30);
    ctx.clip();
    drawSpriteFrame(ctx, sprites.goblin, col, DIR_ROW[m.dir], sx - 24, sy - 56, SPRITE_W * 2, SPRITE_H * 2);
    ctx.restore();
    drawRegalia(ctx, sx, sy, m.dir, col, sway, warning, hammerStep(m.attackT));
  });
  if ((m.stunT ?? 0) > 0) drawStunStars(ctx, sx, sy - 70, time);
}
