import { ACTION_FRAMES, DIR_ROW, PORTRAIT_HD_SIZE, SPRITE_FEET_Y, SPRITE_H, SPRITE_W } from './config';
import type { AnimState, Monster } from './types';

export interface EnvSprite {
  img: HTMLImageElement;
  /** 相对锚点的绘制偏移（世界坐标直接加） */
  ox: number;
  oy: number;
}

/**
 * AI 环境美术（public/assets/ai/env/，由 scripts/ai-art/env-build.mjs 从豆包部件/材质拼装）：
 * 注意：所有 env 图只换外观，不改建筑占地、碰撞、NPC 坐标、门位与交互点。
 */
export interface EnvAssets {
  title: HTMLImageElement | null;
  buildings: Record<string, EnvSprite>;
  houses: EnvSprite[];
  stalls: EnvSprite[];
  props: Record<string, EnvSprite[]>;
  lamp: EnvSprite | null;
  portal: EnvSprite | null;
  /** 环境资产存储倍率（3 = 3× 高清；运行时按 naturalWidth / hdScale 还原逻辑尺寸） */
  hdScale: number;
}

export const CAST_CELL: Record<number, number> = {
  16:0, 0:1, 8:2, 2:3, 1:4, 4:5, 5:6, 6:7, 9:8, 10:9, 17:10, 18:11, 19:12, 20:13, 21:14, 22:15,
};
/** 对话头像索引 → portraits-hd 文件 id（0/16 主角与 14 位 NPC + 场景徽记 12/13）。 */
const PORTRAIT_ID_BY_INDEX: Record<number, string> = {
  0: 'hero', 1: 'geln', 2: 'roland', 4: 'luna', 5: 'rosa', 6: 'aila',
  8: 'mira', 9: 'balo', 10: 'lily', 12: 'scene-12', 13: 'scene-13',
  16: 'hero-civil', 17: 'vera', 18: 'ranger', 19: 'tom', 20: 'pip', 21: 'nico', 22: 'bain',
};
const PORTRAIT_HD_SCENE_IDS = ['scene-12','scene-13'] as const;
/** 与 CAST_CELL 同序的 16 位角色半身像（scene-12/13 另载，保持程序化徽记）。 */
const PORTRAIT_HD_CHAR_IDS = [
  'hero-civil', 'hero', 'mira', 'roland', 'geln', 'luna', 'rosa', 'aila',
  'balo', 'lily', 'vera', 'ranger', 'tom', 'pip', 'nico', 'bain',
] as const;
const PORTRAIT_HD_IDS = [...PORTRAIT_HD_SCENE_IDS, ...PORTRAIT_HD_CHAR_IDS] as const;

/** 第一幕 · 现代《没画完的稿》高清美术（public/assets/ai/modern/，豆包 Seedream 5.0 Flash 生成） */
export interface ModernAssets {
  /** 1920×1080 现代画室 key art（可叠热点描边与清晰文字） */
  keyart: HTMLImageElement | null;
  /** 可选的手机消息特写 / 画中画特写（由 keyart 裁切或单独生成） */
  phone: HTMLImageElement | null;
  canvas: HTMLImageElement | null;
  window: HTMLImageElement | null;
}

export interface ActorSheets {
  cast: HTMLImageElement;
  hero: HTMLImageElement;
  skill: HTMLImageElement;
  royal: HTMLCanvasElement;
  royalSkill: HTMLCanvasElement;
  walk: HTMLCanvasElement;
  /** 背面（朝上走）的 16 格立绘与 8 步行走条；缺图时回退到正面 */
  castBack?: HTMLImageElement | null;
  walkBack?: HTMLCanvasElement | null;
}

/**
 * 蓝斗篷只换「中低明度的青蓝衣料」色域：保留青色镶边/高光与 dawn-skill 里的青色光效，
 * 也不碰肤色、头发、金边与武器金属反光。
 */
function isCloakCloth(r: number, g: number, b: number): boolean {
  if (!(g > r + 10 && b > g && g > 40)) return false;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx <= 0 || mx === mn) return false;
  const v = mx / 255, s = (mx - mn) / mx;
  let h = mx === g ? 60 * ((b - r) / (mx - mn)) + 120
    : mx === b ? 60 * ((r - g) / (mx - mn)) + 240
    : 60 * ((g - b) / (mx - mn)) + 360;
  h = (h + 360) % 360;
  return h >= 183 && h <= 216 && s >= 0.33 && v <= 0.6;
}
// 蓝斗篷沿用同一组关键帧，只替换衣料色阶，保留青色高光、肤色、头发和金边。
function royalSheet(source: HTMLImageElement) {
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
      for (let px = 0; px < 96; px++) if (solid(px, py)) { bottom = py; break; }
    if (bottom < 0) return null;
    let gapTop = -1;
    for (let py = bottom; py >= 60; py--) {
      let left = false, right = false, mid = false;
      for (let px = 0; px < 96; px++) if (solid(px, py)) {
        if (px < 46) left = true; else if (px > 50) right = true; else mid = true;
      }
      if (left && right && !mid) gapTop = py;
      else break;
    }
    if (gapTop < 72 || bottom - gapTop + 1 < 5) return null;
    let leftPx = 0, rightPx = 0;
    for (let py = gapTop; py <= bottom; py++)
      for (let px = 0; px < 96; px++) if (solid(px, py)) { if (px < 48) leftPx++; else rightPx++; }
    return leftPx >= 25 && rightPx >= 25 ? gapTop : null;
  } catch {
    return null;
  }
}

function townWalk(source: HTMLImageElement) {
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

export interface Assets {
  actors: ActorSheets | null;
  paving: HTMLImageElement | null;
  guild: HTMLImageElement | null;
  lanes: HTMLImageElement | null;
  decor: HTMLImageElement | null;
  sprites: Record<'slime' | 'goblin', HTMLImageElement>;
  panel: HTMLImageElement;
  icons: HTMLImageElement;
  /** 旧版 40×40 小头像表（仅小图标 / 场景特殊头像回退；对话不得使用） */
  portraits: HTMLImageElement;
  /** 高清对话头像 512×512（按角色 id） */
  portraitsHd: Record<string, HTMLImageElement>;
  cast: HTMLImageElement | null;
  /** 第一幕现代高清美术；缺失时回退程序化出租屋 */
  modern: ModernAssets | null;
  tileset: HTMLImageElement;
  /** AI 环境美术；缺省时世界/标题回退程序化绘制 */
  env: EnvAssets | null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = window.setTimeout(() => {
      img.src = '';
      reject(new Error(`image timeout: ${src}`));
    }, 15000);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); reject(new Error(`image load failed: ${src}`)); };
    img.src = src;
  });
}

async function loadFirst(srcs: string[]): Promise<HTMLImageElement> {
  let lastErr: unknown = null;
  for (const src of srcs) {
    try {
      return await loadImage(src);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`image load failed: ${srcs.join(', ')}`);
}

async function loadOptional(src: string): Promise<HTMLImageElement | null> {
  try {
    return await loadImage(src);
  } catch {
    return null;
  }
}

interface EnvFileRef { file: string; ox?: number; oy?: number }
interface EnvRuntimeManifest {
  hdScale?: number;
  title?: string;
  tileset?: string;
  buildings?: Record<string, EnvFileRef>;
  houses?: EnvFileRef[];
  stalls?: EnvFileRef[];
  props?: Record<string, EnvFileRef[]>;
  lamp?: EnvFileRef | null;
  portal?: EnvFileRef | null;
}

/** 读取 AI 环境清单并加载图片；缺失/失败时返回 null（世界与标题回退程序化绘制）。 */
async function loadEnvAssets(base: string): Promise<EnvAssets | null> {
  let manifest: EnvRuntimeManifest;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(`${base}ai/env/env.json`, { signal: controller.signal });
      if (!res.ok) return null;
      manifest = (await res.json()) as EnvRuntimeManifest;
    } finally { clearTimeout(timer); }
  } catch {
    return null;
  }
  const cache = new Map<string, Promise<HTMLImageElement>>();
  const load = (file: string): Promise<HTMLImageElement> => {
    let p = cache.get(file);
    if (!p) {
      p = loadImage(`${base}ai/env/${file}`);
      cache.set(file, p);
    }
    return p;
  };
  const spr = async (ref: EnvFileRef | null | undefined): Promise<EnvSprite | null> => {
    if (!ref || typeof ref.file !== 'string') return null;
    try {
      const img = await load(ref.file);
      return { img, ox: ref.ox ?? 0, oy: ref.oy ?? 0 };
    } catch {
      return null;
    }
  };
  // 各类别彼此独立，不能让每组道具再等一次网络往返。
  const group = async (refs: EnvFileRef[] = []) =>
    (await Promise.all(refs.map(spr))).filter((s): s is EnvSprite => !!s);
  const [title, buildingPairs, houses, stalls, propPairs, lamp, portal] = await Promise.all([
    manifest.title === 'title.png' ? loadOptional(`${base}web/title.webp`)
      : manifest.title ? load(manifest.title).catch(() => null) : null,
    Promise.all(Object.entries(manifest.buildings ?? {}).map(async ([key, ref]) => [key, await spr(ref)] as const)),
    group(manifest.houses), group(manifest.stalls),
    Promise.all(Object.entries(manifest.props ?? {}).map(async ([key, refs]) => [key, await group(refs)] as const)),
    spr(manifest.lamp), spr(manifest.portal),
  ]);
  const buildings: Record<string, EnvSprite> = {};
  for (const [key, sprite] of buildingPairs) if (sprite) buildings[key] = sprite;
  const props = Object.fromEntries(propPairs.filter(([, list]) => list.length));
  return { title, buildings, houses, stalls, props, lamp, portal, hdScale: manifest.hdScale ?? 3 };
}

export async function loadAssets(): Promise<Assets> {
  const base = `${import.meta.env.BASE_URL}assets/`;
  const [panel, icons, portraits, tileset, env, cast, modernKeyart, modernPhone, modernCanvas, modernWindow, slime, goblin, people, hero, skill, decor, lanes, guild, paving, castBack, ...hdImgs] = await Promise.all([
    loadImage(`${base}ui/panel.png`),
    loadImage(`${base}ui/icons.png`),
    // 旧 16 格小头像表（仅小图标 / 场景特殊头像回退；对话走 portraits-hd）
    loadFirst([`${base}ai/portraits.png`, `${base}ui/portraits.png`]),
    // AI 地形 tileset（豆包图块 48×48 HD 拼装）优先；缺失时回退程序化 tileset
    loadFirst([`${base}ai/env/tileset.png`, `${base}tiles/tileset.png`]),
    // AI 环境清单：建筑/道具/标题全景；缺失时世界与标题回退程序化绘制
    loadEnvAssets(base),
    loadOptional(`${base}web/cast.webp`),
    loadOptional(`${base}web/keyart.webp`),
    loadOptional(`${base}web/phone.webp`),
    loadOptional(`${base}web/canvas.webp`),
    loadOptional(`${base}web/window.webp`),
    loadImage(`${base}sprites/slime.png`),
    loadImage(`${base}sprites/goblin.png`),
    loadOptional(base+'web/dawn-cast.webp'),
    loadOptional(base+'web/dawn-hero.webp'),
    loadOptional(base+'web/dawn-skill.webp'),
    loadOptional(base+'web/dawn-decor.webp'),
    loadOptional(base+'web/lanes.webp'),
    loadOptional(base+'web/guild.webp'),
    loadOptional(base+'web/paving.webp'),
    loadOptional(base+'web/dawn-cast-back.webp'),
    ...PORTRAIT_HD_IDS.map((id) => loadOptional(`${base}ai/portraits-hd/${id}.png`)),
  ]);
  const sprites = {slime, goblin};
  const portraitsHd: Record<string, HTMLImageElement> = {};
  PORTRAIT_HD_IDS.forEach((id, i) => {
    const img = hdImgs[i];
    if (img) portraitsHd[id] = img;
  });
  const modern: ModernAssets | null = modernKeyart
    ? { keyart: modernKeyart, phone: modernPhone, canvas: modernCanvas, window: modernWindow }
    : null;
  return {
    actors: people && hero && skill ? {
      cast:people, hero, skill, royal:royalSheet(hero), royalSkill:royalSheet(skill), walk:townWalk(people),
      castBack:castBack ?? null, walkBack:castBack ? townWalk(castBack) : null,
    } : null,
    decor, lanes, guild, paving,
    sprites,
    panel,
    icons,
    portraits,
    portraitsHd,
    cast,
    modern,
    tileset,
    env,
  };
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
  dstH: number
): void {
  const src = spriteSourceFrame(img);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, col * src.w, row * src.h, src.w, src.h, dx, dy, dstW, dstH);
}

export function drawEntitySprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  e: AnimState,
  opts: SpriteDrawOpts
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
  const step = e.animT * (opts.walkRate ?? 9) * Math.PI / 2;
  const rise = e.attackT > 0 ? 3 * Math.sin(Math.PI * e.attackT / (opts.attackDuration ?? .4))
    : e.moving ? Math.abs(Math.sin(step)) * 1.8 : Math.sin(opts.time*3 + e.phase)*.45;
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
  opts: MonsterDrawOpts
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
  sprites: Record<'slime' | 'goblin', HTMLImageElement>,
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

/** 旧版小头像 40x40，索引 0-15，4 列 4 行（仅小图标 / 场景特殊头像回退） */
export function drawPortrait(ctx: CanvasRenderingContext2D, img: HTMLImageElement, index: number, x: number, y: number, size = 40): void {
  const col = index % 4;
  const row = Math.floor(index / 4);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, col * 40, row * 40, 40, 40, x, y, size, size);
}

/** 按对话头像索引取高清头像；特殊剧情索引（旧卷轴/行商等）返回 null 走旧表回退 */
export function portraitHdImage(a: Assets, index: number): HTMLImageElement | null {
  const id = PORTRAIT_ID_BY_INDEX[index];
  return id ? a.portraitsHd[id] ?? null : null;
}

/** 高清对话头像：512 源图缩放显示，开启高质量平滑避免 nearest 丢笔画；不改动全局画布设置 */
export function drawHdPortrait(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  size: number
): void {
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, img.naturalWidth || PORTRAIT_HD_SIZE, img.naturalHeight || PORTRAIT_HD_SIZE, x, y, size, size);
  ctx.imageSmoothingEnabled = prevSmooth;
}

/** 图标 16x16，8 列 2 行；size 可指定整数缩放后的显示尺寸 */
export function drawIcon(ctx: CanvasRenderingContext2D, img: HTMLImageElement, index: number, x: number, y: number, scale = 1): void {
  const col = index % 8;
  const row = Math.floor(index / 8);
  const s = 16 * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, col * 16, row * 16, 16, 16, Math.round(x), Math.round(y), s, s);
}
