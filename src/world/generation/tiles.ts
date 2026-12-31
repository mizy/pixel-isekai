import type {
  Building,
  Interactable,
  Lamp,
  MonsterSpawn,
  NpcSpawn,
  Stall,
  TileKind,
  WorldProp,
} from '../../data';
import { MAP_TILES, TILE } from '../../data';
import { type TerrainChunkHandle } from '../chunks/terrain';

export const T = {
  GRASS: 0,
  GRASS_TUFT: 1,
  GRASS_FLOWER: 2,
  FOREST: 3,
  DIRT: 4,
  DIRT_DARK: 5,
  COBBLE: 6,
  COBBLE_DARK: 7,
  STONE: 8,
  STONE_DARK: 9,
  WATER: 10,
  WATER_DEEP: 11,
  BRIDGE: 12,
  SAND: 13,
  HERB_SOIL: 14,
  HERB_CROP: 15,
  RUIN_FLOOR: 16,
  WOOD: 17,
  VOID_A: 18,
  VOID_B: 19,
  CROP: 20,
  FLOWERS: 21,
  RUNE: 22,
  VOID_EDGE: 23,
} as const;

export const NS = MAP_TILES;

export function tileKind(g: number): TileKind {
  if (g === T.WATER || g === T.WATER_DEEP) return 'water';
  if (g === T.BRIDGE) return 'bridge';
  if (g === T.SAND) return 'sand';
  if (g === T.DIRT || g === T.DIRT_DARK) return 'dirt';
  if (g === T.COBBLE || g === T.COBBLE_DARK) return 'cobble';
  if (g === T.STONE || g === T.STONE_DARK || g === T.RUNE) return 'stone';
  if (g === T.VOID_A || g === T.VOID_B || g === T.VOID_EDGE) return 'void';
  if (g === T.RUIN_FLOOR) return 'ruin';
  if (g === T.FOREST) return 'forest';
  return 'grass';
}

export function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * 图集每格底部常留几行半透明羽化/淡影。按矩形底边硬落位会露出一截空隙，建筑看起来悬空。
 * 量出“最后一行较实像素”距格底的行数，绘制时把整张精灵往下挪同样比例，实体底边就贴地了。
 */
export const solidBottomPad = (() => {
  const solidPadCache = new WeakMap<object, Map<string, number>>();
  return function solidBottomPad(
    img: HTMLImageElement | HTMLCanvasElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
  ): number {
    if (sw <= 0 || sh <= 0) return 0;
    let byRect = solidPadCache.get(img);
    if (!byRect) solidPadCache.set(img, (byRect = new Map()));
    const key = `${sx},${sy},${sw},${sh}`;
    const hit = byRect.get(key);
    if (hit !== undefined) return hit;
    let pad = 0;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const g = canvas.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const alpha = g.getImageData(0, 0, sw, sh).data;
      scan: for (let y = sh - 1; y >= 0; y--)
        for (let x = 0; x < sw; x++)
          if (alpha[(y * sw + x) * 4 + 3] > 90) {
            pad = sh - 1 - y;
            break scan;
          }
    } catch {
      pad = 0;
    }
    byRect.set(key, pad);
    return pad;
  };
})();

export function tileToWorld(t: number): number {
  return t * TILE + TILE / 2;
}

export interface DepthLayer {
  y: number;
  draw: () => void;
}

export function drawShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  sun: number,
): void {
  x = Math.round(x);
  y = Math.round(y);
  const reach = Math.min(26, Math.round(r * 1.5));
  ctx.fillStyle = 'rgba(18,21,48,.25)';
  const steps = r > 10 ? 5 : 3;
  for (let i = 0; i < steps; i++) {
    const w = Math.round(r * (1 - i * 0.09));
    ctx.fillRect(x - w + Math.round((sun * reach * (i + 1)) / steps), y + 2 * i - 1, w * 2, 2);
  }
  ctx.fillStyle = 'rgba(8,12,31,.36)';
  ctx.fillRect(x - r, y - 2, r * 2, 3);
}

export interface World {
  surfaceAt?: (x:number,z:number)=>number;
  reliefAt?: (x:number,z:number)=>number;
  /** Local 8px glyph coordinates. The caller owns placement and texture lifetime. */
  visitMotion?(
    emit: (x: number, y: number, id: number) => void, camX: number, camY: number,
    time: number, low: boolean, width?: number, height?: number,
  ): void;
  drawMotion: (
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    time: number,
    low: boolean,
    width?: number,
    height?: number,
  ) => void;
  clearDecorationFrames?(): void;
  visibleDecorations(
    x: number,
    y: number,
    width: number,
    height: number,
    actors: readonly { x: number; y: number }[],
    time?: number,
    lowDetail?: boolean,
  ): readonly {
    motion?: 'wheel' | 'laundry' | 'town';
    id: string;
    source: HTMLCanvasElement;
    x: number;
    y: number;
    width: number;
    height: number;
    sortY: number;
    alpha: number;
  }[];
  scenery: (
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    sun: number,
    actors: readonly { x: number; y: number }[],
    width?: number,
    height?: number,
    time?: number,
  ) => readonly DepthLayer[];
  readonly cachedChunks: number;
  clearTerrain(): void;
  disposeTerrain(): void;

  lamps: readonly Lamp[];
  buildings: readonly Building[];
  stalls: readonly Stall[];
  props: readonly WorldProp[];
  objectInteractables: readonly Interactable[];
  npcSpawns: readonly NpcSpawn[];
  monsterSpawns: readonly MonsterSpawn[];
  playerSpawn: { x: number; y: number };
  /** 绘制可见的 HD 静态世界分块（逻辑坐标；内部 3× 预渲染缓存） */
  drawStatic: (
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    width?: number,
    height?: number,
  ) => void;
  /** 可见地形分块只读句柄（世界坐标；缓存由 terrain-chunks 模块管理） */
  visibleTerrainChunks: (
    camX: number,
    camY: number,
    width?: number,
    height?: number,
  ) => readonly TerrainChunkHandle[];
  miniCanvas: HTMLCanvasElement;
  portal: { x: number; y: number };
  tower: { x: number; y: number };
  navigation: ReturnType<typeof import('../navigation/destinations').createNavigation>;
  isSolidAt: (px: number, py: number) => boolean;
  circleBlocked: (cx: number, cy: number, r: number) => boolean;
  moveWithCollision: (e: { x: number; y: number }, dx: number, dy: number, r: number) => void;
  tileKindAt: (tx: number, tz: number) => TileKind;
}
