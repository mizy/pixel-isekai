// 剑与魔法异世界 · 王都边境「晨星镇」世界生成与静态预渲染
import { H as BASE_H, MAP_TILES, TILE, W as BASE_W, WORLD } from './config';
import { createPaving } from './paving';
import { STRONGHOLDS } from './strongholds';
import { PLACES } from './places';
import { POIS, type PoiKind } from './pois';
import type { Building, Interactable, Lamp, MonsterSpawn, NpcSpawn, Stall, TileKind, WorldProp } from './types';
import type { Assets, EnvAssets, EnvSprite } from './assets';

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

const NS = MAP_TILES;

function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * 图集每格底部常留几行半透明羽化/淡影。按矩形底边硬落位会露出一截空隙，建筑看起来悬空。
 * 量出“最后一行较实像素”距格底的行数，绘制时把整张精灵往下挪同样比例，实体底边就贴地了。
 */
const solidPadCache = new WeakMap<object, Map<string, number>>();
function solidBottomPad(img: HTMLImageElement | HTMLCanvasElement, sx: number, sy: number, sw: number, sh: number): number {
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
}

function tileToWorld(t: number): number {
  return t * TILE + TILE / 2;
}

export interface DepthLayer { y: number; draw: () => void }

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, sun: number): void {
  x = Math.round(x);
  y = Math.round(y);
  const reach = Math.min(26, Math.round(r * 1.5));
  ctx.fillStyle = 'rgba(18,21,48,.25)';
  const steps = r > 10 ? 5 : 3;
  for (let i = 0; i < steps; i++) {
    const w = Math.round(r * (1 - i * .09));
    ctx.fillRect(x - w + Math.round(sun * reach * (i + 1) / steps), y + 2 * i - 1, w * 2, 2);
  }
  ctx.fillStyle = 'rgba(8,12,31,.36)';
  ctx.fillRect(x - r, y - 2, r * 2, 3);
}

export interface World {
  drawMotion: (ctx: CanvasRenderingContext2D, camX: number, camY: number, time: number, low: boolean, width?: number, height?: number) => void;
  scenery: (ctx: CanvasRenderingContext2D, camX: number, camY: number, sun: number, actors: { x: number; y: number }[], width?: number, height?: number) => DepthLayer[];
  readonly cachedChunks: number;
  ground: Uint8Array;
  solid: Uint8Array;
  lamps: Lamp[];
  buildings: Building[];
  stalls: Stall[];
  props: WorldProp[];
  objectInteractables: Interactable[];
  npcSpawns: NpcSpawn[];
  monsterSpawns: MonsterSpawn[];
  playerSpawn: { x: number; y: number };
  /** 绘制可见的 HD 静态世界分块（逻辑坐标；内部 3× 预渲染缓存） */
  drawStatic: (ctx: CanvasRenderingContext2D, camX: number, camY: number, width?: number, height?: number) => void;
  miniCanvas: HTMLCanvasElement;
  portal: { x: number; y: number };
  tower: { x: number; y: number };
  isSolidAt: (px: number, py: number) => boolean;
  circleBlocked: (cx: number, cy: number, r: number) => boolean;
  moveWithCollision: (e: { x: number; y: number }, dx: number, dy: number, r: number) => void;
  tileKindAt: (tx: number, tz: number) => TileKind;
}

export function createWorld(tileset: HTMLImageElement, env: EnvAssets | null = null, art?: Pick<Assets,'decor'|'lanes'|'guild'|'paving'>): World {
  const {decor,lanes,guild,paving} = art ?? {};
  const ground = new Uint8Array(NS * NS).fill(T.GRASS);
  const solid = new Uint8Array(NS * NS);
  const lamps: Lamp[] = [];
  const buildings: Building[] = [];
  const stalls: Stall[] = [];
  const props: WorldProp[] = [];
  const objectInteractables: Interactable[] = [];

  const setG = (tx: number, tz: number, v: number): void => {
    if (tx < 0 || tz < 0 || tx >= NS || tz >= NS) return;
    ground[tz * NS + tx] = v;
  };
  const getG = (tx: number, tz: number): number => {
    if (tx < 0 || tz < 0 || tx >= NS || tz >= NS) return T.VOID_A;
    return ground[tz * NS + tx]!;
  };
  const fillG = (x0: number, z0: number, w: number, h: number, v: number): void => {
    for (let z = z0; z < z0 + h; z++) for (let x = x0; x < x0 + w; x++) setG(x, z, v);
  };
  const markSolid = (tx: number, tz: number, tw = 1, th = 1): void => {
    for (let z = tz; z < tz + th; z++) for (let x = tx; x < tx + tw; x++) {
      if (x >= 0 && z >= 0 && x < NS && z < NS) solid[z * NS + x] = 1;
    }
  };
  const clearSolid = (tx: number, tz: number, tw = 1, th = 1): void => {
    for (let z = tz; z < tz + th; z++) for (let x = tx; x < tx + tw; x++) {
      if (x >= 0 && z >= 0 && x < NS && z < NS) solid[z * NS + x] = 0;
    }
  };
  const addLamp = (x: number, y: number, kind: Lamp['kind'] = 'lamp', color: [number, number, number] = [255, 205, 122], r = 34, intensity = 1): void => {
    lamps.push({ x, y, r, color, intensity, kind });
  };
  const addObj = (id: string, tx: number, tz: number, r: number, label: string): void => {
    objectInteractables.push({ id, kind: 'object', x: tileToWorld(tx), y: tileToWorld(tz), r, label });
  };

  // ---------- 1. 世界边缘：未加载的像素格子（最外 4 格） ----------
  for (let z = 0; z < NS; z++) {
    for (let x = 0; x < NS; x++) {
      const edge = Math.min(x, z, NS - 1 - x, NS - 1 - z);
      if (edge < 3) {
        setG(x, z, hash2(x, z) < 0.5 ? T.VOID_A : T.VOID_B);
        markSolid(x, z);
      } else if (edge === 3) {
        setG(x, z, T.VOID_EDGE);
        markSolid(x, z);
      }
    }
  }

  // ---------- 2. 水系：月影河（南）+ 月影湖（北）+ 西北溪流 ----------
  const creekTiles: [number, number][] = [];
  // 月影河（南侧边界，东西横贯）
  for (let x = 4; x < NS - 4; x++) {
    const zc = PLACES.river.tz - 4 + Math.round(Math.sin(x * 0.05) * 3 + Math.sin(x * 0.018) * 2);
    for (let dz = -4; dz <= 4; dz++) {
      const z = zc + dz;
      if (Math.abs(dz) <= 1) {
        setG(x, z, T.WATER_DEEP);
        markSolid(x, z);
      } else if (Math.abs(dz) === 2) {
        setG(x, z, T.WATER);
        markSolid(x, z);
      } else if (getG(x, z) !== T.VOID_EDGE) {
        setG(x, z, T.SAND);
      }
    }
  }
  // 月影湖（椭圆，约 290m×180m）
  {
    const { tx: cx, tz: cz, rx, rz } = PLACES.lake;
    for (let z = Math.floor(cz - rz * 1.35); z <= Math.ceil(cz + rz * 1.35); z++) {
      for (let x = Math.floor(cx - rx * 1.35); x <= Math.ceil(cx + rx * 1.35); x++) {
        const d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
        if (d < 0.62) {
          setG(x, z, T.WATER_DEEP);
          markSolid(x, z);
        } else if (d < 1.0) {
          setG(x, z, T.WATER);
          markSolid(x, z);
        } else if (d < 1.3) {
          setG(x, z, T.SAND);
          clearSolid(x, z);
        }
      }
    }
  }
  // 西北溪流（遗迹与镇之间的缓冲，小径上架桥）
  {
    const cx = PLACES.creek.tx;
    for (let z = 20; z <= 134; z++) {
      const xc = cx + Math.round(Math.sin(z * 0.11) * 4 + Math.sin(z * 0.04) * 2);
      for (let dx = -2; dx <= 2; dx++) {
        const x = xc + dx;
        if (Math.abs(dx) <= 1) {
          setG(x, z, T.WATER_DEEP);
          markSolid(x, z);
        } else {
          setG(x, z, T.WATER);
          markSolid(x, z);
        }
        creekTiles.push([x, z]);
      }
    }
  }

  // ---------- 3. 森林地表 ----------
  {
    const f = PLACES.forest;
    for (let z = f.tz; z < f.tz + f.th; z++) {
      for (let x = f.tx; x < f.tx + f.tw; x++) {
        if (getG(x, z) === T.GRASS && hash2(x * 3, z * 5) < 0.55) setG(x, z, T.FOREST);
      }
    }
    // 西北丘陵疏林（遗迹与湖周围）
    for (let z = 28; z < 124; z++) {
      for (let x = 24; x < 156; x++) {
        if (getG(x, z) === T.GRASS && hash2(x * 7, z * 3) < 0.2) setG(x, z, T.FOREST);
      }
    }
  }

  // ---------- 4. 道路：官道 + 南北主路 + 区域支路 ----------
  // 东西官道（y 160..162；镇内石板，其余土路，向东穿过农田进入森林）
  for (let x = 4; x < NS - 4; x++) {
    for (let z = 160; z <= 162; z++) {
      if (getG(x, z) === T.WATER || getG(x, z) === T.WATER_DEEP) continue;
      const inTown = x >= 128 && x <= 190;
      setG(x, z, inTown ? T.COBBLE : T.DIRT);
    }
  }
  // 南北主路（x 158..160；镇内石板，其余土路，北通湖/遗迹方向，南通月影河桥）
  for (let z = 4; z < NS - 4; z++) {
    for (let x = 158; x <= 160; x++) {
      if (getG(x, z) === T.WATER || getG(x, z) === T.WATER_DEEP) continue;
      const inTown = z >= 131 && z <= 185;
      setG(x, z, inTown ? T.COBBLE : T.DIRT);
    }
  }
  // 跨月影河木桥
  {
    let hasBridge = false;
    for (let x = 153; x <= 165; x++) {
      for (let z = 304; z <= 330; z++) {
        const cur = getG(x, z);
        if (cur === T.WATER || cur === T.WATER_DEEP || cur === T.SAND) {
          setG(x, z, T.BRIDGE);
          clearSolid(x, z);
          hasBridge = true;
        }
      }
    }
    if (hasBridge) {
      addLamp(tileToWorld(152), tileToWorld(305), 'lamp');
      addLamp(tileToWorld(166), tileToWorld(305), 'lamp');
    }
  }

  // 旧官道在镇里转成三条街，西侧水庭和东市间留出贯通的石路。
  fillG(146, 155, 33, 14, T.GRASS);
  fillG(151, 154, 6, 6, T.COBBLE);
  fillG(155, 155, 12, 2, T.COBBLE);
  fillG(153, 162, 5, 5, T.STONE);
  fillG(150, 163, 4, 2, T.DIRT);
  fillG(161, 157, 11, 5, T.COBBLE);
  fillG(166, 153, 3, 6, T.STONE);
  fillG(168, 157, 9, 2, T.COBBLE);
  fillG(146, 160, 9, 3, T.COBBLE);
  fillG(154, 159, 8, 4, T.COBBLE);
  fillG(161, 160, 18, 3, T.COBBLE);
  fillG(158, 155, 3, 14, T.COBBLE);
  fillG(160, 162, 3, 6, T.COBBLE);
  fillG(163, 163, 4, 3, T.COBBLE);
  fillG(166, 162, 2, 18, T.STONE);
  fillG(151, 167, 16, 2, T.DIRT);
  fillG(151, 165, 2, 9, T.DIRT);
  fillG(143, 155, 3, 7, T.COBBLE);
  fillG(134, 154, 12, 2, T.DIRT);
  fillG(141, 162, 2, 15, T.DIRT);
  fillG(142, 166, 11, 2, T.DIRT);
  fillG(140, 175, 14, 2, T.DIRT);
  fillG(167, 165, 6, 2, T.COBBLE);

  // 磨坊蓄水渠，南街与酒馆小径各保留一处过水通道。
  for (let x = 151; x <= 167; x++) {
    const edge = x === 151 || x === 167;
    for (let z = edge ? 174 : 173; z <= (edge ? 175 : 176); z++) {
      if ((x >= 158 && x <= 160) || x === 166 || x === 167) setG(x, z, T.BRIDGE);
      else {
        setG(x, z, z === 174 || z === 175 ? T.WATER_DEEP : T.WATER);
        markSolid(x, z);
      }
    }
  }
  fillG(151, 177, 15, 2, T.DIRT);
  fillG(161, 166, 4, 1, T.COBBLE);
  fillG(154, 166, 4, 1, T.STONE);
  fillG(157, 163, 1, 3, T.STONE);
  fillG(149, 169, 2, 6, T.DIRT);
  fillG(153, 171, 4, 2, T.DIRT);
  fillG(150, 155, 1, 3, T.DIRT);
  fillG(157, 155, 1, 5, T.COBBLE);
  fillG(161, 157, 2, 2, T.STONE);
  fillG(164, 154, 2, 2, T.DIRT);
  fillG(161, 152, 3, 3, T.DIRT);
  fillG(162, 168, 3, 1, T.GRASS_TUFT);
  fillG(159, 167, 2, 2, T.COBBLE);
  fillG(158, 177, 3, 2, T.COBBLE);

  // 镇内支路（石板 / 土路）
  fillG(149, 153, 10, 2, T.COBBLE); // 公会门前 → 广场
  fillG(168, 151, 10, 3, T.COBBLE); // 广场 → 铁匠铺
  fillG(170, 167, 3, 3, T.STONE); // 酒馆北侧卸货巷
  fillG(167, 179, 18, 2, T.STONE); // 酒馆 / 民居门前
  fillG(145, 167, 3, 12, T.STONE); // 广场 → 魔法塔
  fillG(142, 178, 8, 2, T.STONE); // 塔前
  fillG(182, 143, 3, 18, T.COBBLE); // 传送门 → 东西官道
  fillG(160, 140, 18, 2, T.DIRT);
  fillG(169, 141, 2, 13, T.DIRT);
  fillG(143, 137, 16, 2, T.DIRT);
  fillG(143, 138, 2, 10, T.DIRT);
  fillG(144, 145, 2, 8, T.DIRT);
  fillG(141, 136, 5, 2, T.DIRT);
  fillG(146, 135, 5, 2, T.HERB_CROP);
  fillG(148, 136, 1, 2, T.DIRT);
  fillG(144, 153, 7, 2, T.DIRT);
  fillG(172, 166, 2, 4, T.DIRT);
  fillG(173, 153, 2, 4, T.DIRT);
  fillG(161, 178, 6, 2, T.DIRT);
  fillG(152, 179, 4, 1, T.DIRT);
  fillG(161, 147, 8, 2, T.COBBLE);
  // 镇北山道 → 月影湖
  fillG(161, 94, 27, 3, T.DIRT);
  fillG(186, 70, 3, 25, T.DIRT);
  // 镇东农田：田埂土路（与东西官道、南北田道分开）
  fillG(219, 146, 5, 62, T.DIRT);
  fillG(190, 174, 62, 3, T.DIRT);
  fillG(190, 189, 62, 2, T.DIRT);
  // 药草园 → 南北主路
  fillG(150, 188, 9, 2, T.DIRT);
  // 南北主路 → 森林营地（林道）
  fillG(270, 162, 3, 39, T.DIRT);
  // 农田地块（田埂与土路分开，麦田/菜畦相间）
  {
    const plots: [number, number, number, number][] = [
      [194, 148, 25, 10],
      [224, 148, 25, 10],
      [194, 164, 25, 9],
      [224, 164, 25, 9],
      [194, 178, 25, 10],
      [224, 178, 25, 10],
      [194, 192, 25, 10],
      [224, 192, 25, 10],
    ];
    for (const [x0, z0, w, h] of plots) {
      for (let z = z0; z < z0 + h; z++) {
        for (let x = x0; x < x0 + w; x++) {
          const border = x === x0 || x === x0 + w - 1 || z === z0 || z === z0 + h - 1;
          if (border) setG(x, z, T.DIRT_DARK);
          else if ((z - z0) % 2 === 0) setG(x, z, T.CROP);
          else setG(x, z, T.HERB_SOIL);
        }
      }
    }
  }

  // ---------- 5. 西北遗迹 ----------
  {
    const { tx: cx, tz: cz, rx, rz } = PLACES.ruins;
    for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
        if (d < 0.95 && hash2(x * 3, z * 9) < 0.9) setG(x, z, T.RUIN_FLOOR);
      }
    }
    // 遗迹 → 南北主路的小径（跨溪处铺木板）
    fillG(78, 70, 82, 2, T.DIRT);
    fillG(72, 72, 8, 2, T.DIRT);
  }
  // 被小径覆盖的溪流格改铺木桥
  for (const [x, z] of creekTiles) {
    const cur = getG(x, z);
    if (cur === T.DIRT || cur === T.COBBLE || cur === T.STONE) {
      setG(x, z, T.BRIDGE);
      clearSolid(x, z);
    }
  }

  // ---------- 6. 建筑 ----------
  const addBuilding = (
    tx: number,
    tz: number,
    tw: number,
    th: number,
    kind: Building['kind'],
    roof: string,
    roofLight: string,
    roofDark: string,
    wall: string,
    wallDark: string,
    accent: string
  ): void => {
    const b: Building = {
      tx, tz, tw, th, kind, roof, roofLight, roofDark, wall, wallDark, accent,
      doorX: tileToWorld(tx + Math.floor(tw / 2) - 0.5),
      doorY: (tz + th) * TILE,
    };
    buildings.push(b);
    markSolid(tx, tz, tw, th);
  };

  const G = PLACES.guild;
  const S = PLACES.smithy;
  const TV = PLACES.tavern;
  const TW = PLACES.tower;
  const DG = PLACES.dungeon;
  // 冒险者公会
  addBuilding(G.tx, G.tz, G.tw, G.th, 'guild', '#3d568f', '#6c8cc8', '#273a63', '#8a8fa8', '#565b74', '#f0c75a');
  // 铁匠铺
  addBuilding(S.tx, S.tz, S.tw, S.th, 'smithy', '#7a4634', '#a8664c', '#4f2a1e', '#6e6470', '#48414f', '#ff9a4a');
  // 醉月鹿酒馆
  addBuilding(TV.tx, TV.tz, TV.tw, TV.th, 'tavern', '#8a5a2e', '#bd8646', '#5a381c', '#c9b78f', '#8f7f60', '#e2513f');
  // 星辉魔法塔
  addBuilding(TW.tx, TW.tz, TW.tw, TW.th, 'tower', '#4b3a8f', '#7f6ad0', '#2c2160', '#7d84a6', '#4d5370', '#7fe7ff');
  // 民居（六栋，绕镇分布）
  addBuilding(132, 139, 7, 7, 'house', '#6b3b5e', '#965a84', '#45243c', '#cbb994', '#93846a', '#8be88f');
  addBuilding(172, 133, 7, 7, 'house', '#3f6250', '#63907a', '#2a4436', '#cbb994', '#93846a', '#f0c75a');
  addBuilding(162, 133, 7, 6, 'house', '#3d4a7a', '#5f73ad', '#283254', '#cbb994', '#93846a', '#ff9a4a');
  addBuilding(130, 166, 7, 7, 'house', '#7a4634', '#a8664c', '#4f2a1e', '#cbb994', '#93846a', '#8be88f');
  addBuilding(130, 175, 7, 7, 'house', '#5f4a7a', '#8a72ad', '#3f3054', '#cbb994', '#93846a', '#f0c75a');
  addBuilding(180, 171, 6, 6, 'house', '#4a5a6b', '#6f8499', '#303c49', '#cbb994', '#93846a', '#ff9a4a');
  // 腐朽地牢入口（岩丘 + 石拱，藏在东部森林深处）
  addBuilding(DG.tx, DG.tz, DG.tw, DG.th, 'dungeon', '#4a4f66', '#6b7190', '#2d3145', '#565b74', '#33374a', '#a06bff');

  // 塔前符文圈
  for (let z = 180; z <= 181; z++) for (let x = 145; x <= 147; x++) setG(x, z, T.RUNE);
  // 传送门石台
  {
    const cx = PLACES.portal.tx;
    const cz = PLACES.portal.tz;
    for (let z = cz - 3; z <= cz + 3; z++) {
      for (let x = cx - 3; x <= cx + 3; x++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d < 2.9) setG(x, z, d < 2.1 ? T.RUNE : T.STONE);
      }
    }
    markSolid(cx - 2, cz - 2);
    markSolid(cx + 2, cz - 2);
    markSolid(cx - 2, cz + 2);
    markSolid(cx + 2, cz + 2);
  }

  // ---------- 7. 集市摊位 ----------
  stalls.push(
    { tx: 150, tz: 157, color: '#c94a4a', colorDark: '#8c2f2f' },
    { tx: 162, tz: 157, color: '#6644b8', colorDark: '#28437a' },
    { tx: 163, tz: 163, color: '#4a8f52', colorDark: '#2f5d36' },
    { tx: 171, tz: 155, color: '#c99a3f', colorDark: '#8c6a26' }
  );


  // ---------- 8. 道具与地标 ----------
  const addProp = (kind: WorldProp['kind'], tx: number, tz: number, extra: Partial<WorldProp> = {}): void => {
    props.push({ kind, x: tileToWorld(tx), y: tileToWorld(tz) + TILE / 2, ...extra });
  };
  // 广场喷泉（3x3 石台）
  props.push({ kind: 'fountain', x: tileToWorld(PLACES.fountain.tx), y: tileToWorld(PLACES.fountain.tz), w: 48, h: 48 });

  // 委托告示板
  props.push({ kind: 'board', x: tileToWorld(155), y: tileToWorld(158.5) });

  // 水井（镇西草地）
  props.push({ kind: 'well', x: tileToWorld(150), y: tileToWorld(163) });
  markSolid(150, 163);
  // 铁匠铺铁砧
  props.push({ kind: 'anvil', x: tileToWorld(172.5), y: tileToWorld(152.9) });
  // 酒馆周边木桶与货箱
  addProp('barrel', 170.8, 179.2, { variant: 0 });
  addProp('barrel', 171.8, 179.5, { variant: 1 });
  addProp('crate', 176.5, 179.2, { variant: 0 });
  addProp('crate', 177.5, 179.5, { variant: 1 });
  addProp('barrel', 176, 169.7, { variant: 0 });
  // 市场货箱
  addProp('crate', 170, 156, { variant: 0 });
  addProp('crate', 164, 154.7, { variant: 1 });
  addProp('barrel', 164, 167.2, { variant: 0 });
  addProp('barrel', 171.5, 166.4, { variant: 1 });
  // 公会门前木箱
  addProp('crate', 148.5, 153.4, { variant: 0 });
  // 遗迹断柱
  const pillarTiles: [number, number][] = [
    [66, 66], [71, 63], [79, 62], [87, 65], [68, 73], [74, 77], [86, 77], [88, 71], [78, 78],
  ];
  for (const [tx, tz] of pillarTiles) {
    props.push({ kind: 'pillar', x: tileToWorld(tx), y: tileToWorld(tz) + 6, variant: Math.floor(hash2(tx, tz) * 3) });
    markSolid(tx, tz);
  }
  // 古代石碑
  props.push({ kind: 'grave', x: tileToWorld(PLACES.stele.tx), y: tileToWorld(PLACES.stele.tz) + 6, variant: 2 });
  markSolid(PLACES.stele.tx, PLACES.stele.tz);
  // 药草园围栏（x140..150 / y184..194，南侧留门，东侧通往土路）
  {
    const gx = PLACES.herbGarden.tx;
    const gz = PLACES.herbGarden.tz;
    const fence = (tx: number, tz: number): void => {
      props.push({ kind: 'fence', x: tileToWorld(tx), y: tileToWorld(tz), variant: Math.round(hash2(tx, tz) * 2) });
      markSolid(tx, tz);
    };
    for (let x = gx; x <= gx + 10; x++) {
      fence(x, gz);
      if (x < gx + 5 || x > gx + 6) fence(x, gz + 10);
      else if (x === gx + 5) props.push({ kind: 'fence', x: tileToWorld(x), y: tileToWorld(gz + 10), variant: 2 });
    }
    for (let z = gz + 1; z <= gz + 9; z++) {
      fence(gx, z);
      if (z < gz + 4 || z > gz + 5) fence(gx + 10, z);
    }
    // 园内药草田
    for (let z = gz + 1; z <= gz + 9; z++) {
      for (let x = gx + 1; x <= gx + 9; x++) {
        if (z === gz + 2 || z === gz + 4 || z === gz + 6 || z === gz + 8) {
          setG(x, z, x >= gx + 2 && x <= gx + 8 ? T.HERB_CROP : T.HERB_SOIL);
        } else {
          setG(x, z, T.DIRT_DARK);
        }
      }
    }
  }
  // 路牌
  addProp('sign', 161.6, 166.3, { variant: 0 });
  addProp('sign', 162.5, 128, { variant: 1 });
  addProp('sign', 190.5, 163.2, { variant: 2 });
  addProp('sign', 161.5, 210, { variant: 3 });

  // ---------- 9. 树木 ----------
  const isTreeAllowed = (tx: number, tz: number): boolean => {
    const g = getG(tx, tz);
    if (!(g === T.GRASS || g === T.FOREST || g === T.GRASS_TUFT || g === T.GRASS_FLOWER || g === T.FLOWERS)) return false;
    if (solid[tz * NS + tx] === 1) return false;
    // 镇区 / 农田+药草园 / 遗迹 / 湖岸 / 传送门 / 地牢 / 营地留空
    if (tx >= 126 && tx <= 192 && tz >= 133 && tz <= 186) return false;
    if (tx >= 137 && tx <= 253 && tz >= 146 && tz <= 207) return false;
    if (((tx - PLACES.ruins.tx) / 17) ** 2 + ((tz - PLACES.ruins.tz) / 13) ** 2 < 1.0) return false;
    if (((tx - PLACES.lake.tx) / 22) ** 2 + ((tz - PLACES.lake.tz) / 16) ** 2 < 1.2) return false;
    if (tx >= 178 && tx <= 190 && tz >= 133 && tz <= 147) return false;
    if (tx >= 309 && tx <= 327 && tz >= 144 && tz <= 164) return false;
    if (Math.hypot(tx - PLACES.forestCamp.tx, tz - PLACES.forestCamp.tz) <= 5) return false;
    return true;
  };
  const addTree = (tx: number, tz: number): void => {
    const r = 6 + Math.floor(hash2(tx * 7, tz * 13) * 4);
    props.push({ kind: 'tree', x: tileToWorld(tx) + Math.round((hash2(tx, tz) - 0.5) * 6), y: tileToWorld(tz) + 4, r });
    markSolid(tx, tz);
  };
  // 东部大森林
  {
    const f = PLACES.forest;
    for (let z = f.tz; z < f.tz + f.th; z++) {
      for (let x = f.tx; x < f.tx + f.tw; x++) {
        if (hash2(x * 11, z * 17) < 0.14 && isTreeAllowed(x, z)) addTree(x, z);
      }
    }
  }
  // 西北丘陵疏林
  for (let z = 28; z < 124; z++) {
    for (let x = 24; x < 156; x++) {
      if (hash2(x * 19, z * 23) < 0.1 && isTreeAllowed(x, z)) addTree(x, z);
    }
  }
  // 南部原野零星树丛
  for (let z = 210; z < 306; z++) {
    for (let x = 20; x < 245; x++) {
      if (hash2(x * 29, z * 31) < 0.035 && isTreeAllowed(x, z)) addTree(x, z);
    }
  }

  // ---------- 10. 魔法灯（夜晚发光） ----------
  const lampTile = (tx: number, tz: number, kind: Lamp['kind'] = 'lamp'): void => {
    addLamp(tileToWorld(tx), tileToWorld(tz) - 6, kind);
  };
  // 广场
  for (const [x, z] of [[152, 159], [165, 156], [153, 165], [168, 167], [157, 158], [161, 170], [157, 176], [165, 165]] as [number, number][]) {
    lampTile(x, z);
  }
  // 官道 / 主路路灯
  for (const x of [24, 48, 72, 96, 120, 134, 142, 148, 171, 178, 198, 220, 244, 260, 276, 292, 308, 324, 342, 360]) lampTile(x, 163);
  for (const z of [24, 48, 104, 124, 188, 208, 232, 256, 280, 300, 340]) lampTile(161, z);
  // 地标门前
  for (const [x, z] of [[149, 154], [157, 154], [172, 152], [178, 152], [168, 180], [176, 180], [144, 179], [150, 179], [134, 147], [174, 141], [164, 140], [132, 174], [132, 183], [182, 178]] as [number, number][]) {
    lampTile(x, z);
  }
  for(const s of stalls){
    addLamp((s.tx+1.5)*TILE,(s.tz+.8)*TILE,'torch',s===stalls[1]?[182,131,255]:[255,162,65],32,.63);
  }
  addLamp(tileToWorld(177),tileToWorld(152),'torch',[255,98,27],41,.9);
  if(lanes){
    addLamp(tileToWorld(172),tileToWorld(177),'torch',[255,145,59],52,.74);
    addLamp(tileToWorld(175),tileToWorld(177),'torch',[255,145,59],42,.67);
  }
  // 传送门：魔法蓝灯 + 石柱
  addLamp(tileToWorld(183), tileToWorld(139), 'magic', [120, 225, 255], 44, 1);
  addLamp(tileToWorld(185), tileToWorld(141), 'magic', [255, 122, 217], 38, 0.9);
  for (const [x, z] of [[182, 138], [186, 138], [182, 142], [186, 142]] as [number, number][]) {
    props.push({ kind: 'pillar', x: tileToWorld(x), y: tileToWorld(z) + 6, variant: 3 });
  }
  // 地牢火把 + 拱门幽光
  addLamp(tileToWorld(316), tileToWorld(157.4), 'torch', [255, 150, 86], 52, 1.05);
  addLamp(tileToWorld(320), tileToWorld(157.4), 'torch', [255, 150, 86], 52, 1.05);
  addLamp(tileToWorld(318), tileToWorld(156), 'magic', [170, 120, 255], 46, 0.8);
  // 遗迹魔法火盆
  addLamp(tileToWorld(70), tileToWorld(66), 'magic', [140, 220, 255], 30, 0.8);
  addLamp(tileToWorld(82), tileToWorld(68), 'magic', [200, 140, 255], 30, 0.8);
  // 塔顶魔光
  const towerCx = tileToWorld(147) - 8;
  const towerCy = 170 * TILE - 46;
  addLamp(towerCx, towerCy, 'magic', [150, 200, 255], 52, 0.9);

  // ---------- 11. 交互物件 ----------
  addObj('fountain', PLACES.fountain.tx, PLACES.fountain.tz, 40, '晨星喷泉');
  addObj('board', 155, 158.5, 24, '委托告示板');
  addObj('guild_door', 151.2, 154.4, 20, '冒险者公会');
  addObj('anvil', 172.5, 152.9, 22, '铁匠铺熔炉');
  addObj('tavern_door', 172.5, 179.6, 20, '醉月鹿酒馆');
  addObj('tower_door', 146.6, 178.6, 20, '星辉魔法塔');
  addObj('portal', 184, 141.2, 30, '星界传送门');
  addObj('dungeon', 318, 157.9, 26, '腐朽地牢入口');
  addObj('stele', 72, 69.4, 24, '古代石碑');
  addObj('pond', 188, 68, 26, '月影池塘');
  addObj('edge_rift_w', 5.5, 162, 26, '世界边缘裂隙');
  addObj('edge_rift_n', 160, 5.5, 26, '世界边缘裂隙');
  addObj('herb_garden', 145, 188, 44, '药草园');
  // 沿路发现点（v1.4）：宝箱 / 营地 / 钓鱼点 / 断碑 / 迷路旅人（由 game.ts 动态绘制，支持开启状态）
  for (const poi of POIS) {
    objectInteractables.push({
      id: `poi_${poi.id}`,
      kind: 'object',
      x: tileToWorld(poi.tx),
      y: tileToWorld(poi.tz),
      r: 26,
      label: poi.name,
    });
  }
  // 可采集月光草
  const herbSpots: [number, number][] = [[143, 186], [146, 188], [144, 190]];
  herbSpots.forEach(([tx, tz], i) => {
    objectInteractables.push({
      id: `herb_${i}`,
      kind: 'herb',
      x: tileToWorld(tx),
      y: tileToWorld(tz) + 2,
      r: 16,
      label: '月光草',
      herbActive: true,
      herbTimer: 0,
    });
  });

  // ---------- 12. NPC 与魔物出生点 ----------
  const npcSpawns: NpcSpawn[] = [
    { id: 'mira', name: '接待员·米拉', sprite: 'mira', portrait: 8, tx: 154, tz: 155.2, wander: false, range: 0, speed: 0 },
    { id: 'roland', name: '卫兵·罗兰', sprite: 'guard', portrait: 2, tx: 161, tz: 155.5, wander: false, range: 0, speed: 0 },
    { id: 'balo', name: '行商·巴洛', sprite: 'balo', portrait: 9, tx: 163, tz: 159.5, wander: true, range: 0, speed: 20 },
    { id: 'geln', name: '铁匠·格伦', sprite: 'villager', portrait: 1, tx: 174.5, tz: 152.4, wander: false, range: 0, speed: 0 },
    { id: 'rosa', name: '老板娘·罗莎', sprite: 'innkeeper', portrait: 5, tx: 175.8, tz: 179.6, wander: false, range: 0, speed: 0 },
    { id: 'luna', name: '学徒法师·露娜', sprite: 'mage', portrait: 4, tx: 151, tz: 179.2, wander: false, range: 0, speed: 0 },
    { id: 'vera', name: '草药师·薇拉', sprite: 'villager', portrait: 17, tx: 151.8, tz: 190.2, wander: false, range: 0, speed: 0 },
    { id: 'aila', name: '觉醒者·艾拉', sprite: 'awakened', portrait: 6, tx: 74, tz: 71.7, wander: false, range: 0, speed: 0 },
    { id: 'ranger', name: '巡林客·芬', sprite: 'guard', portrait: 18, tx: 272, tz: 197, wander: false, range: 0, speed: 0 },
    { id: 'tom', name: '镇民·托姆', sprite: 'villager', portrait: 19, tx: 166, tz: 160.5, wander: true, range: 52, speed: 18 },
    { id: 'lily', name: '杂货商·莉莉', sprite: 'lily', portrait: 10, tx: 164.5, tz: 165.5, wander: false, range: 0, speed: 0 },
    { id: 'pip', name: '酒客·老皮', sprite: 'innkeeper', portrait: 20, tx: 170.8, tz: 181, wander: true, range: 40, speed: 16 },
    { id: 'nico', name: '采药少女·妮可', sprite: 'villager', portrait: 21, tx: 147.5, tz: 192.5, wander: true, range: 28, speed: 16 },
    { id: 'bain', name: '守卫·贝恩', sprite: 'guard', portrait: 22, tx: 159.5, tz: 133, wander: true, range: 46, speed: 19 },
  ];

  const monsterSpawns: MonsterSpawn[] = [
    // 史莱姆：近郊练习点（农田边）与月影湖岸、森林外围
    { kind: 'slime', tx: 200, tz: 156 },
    { kind: 'slime', tx: 212, tz: 170 },
    { kind: 'slime', tx: 206, tz: 184 },
    { kind: 'slime', tx: 230, tz: 170 },
    { kind: 'slime', tx: 236, tz: 184 },
    { kind: 'slime', tx: 180, tz: 76 },
    { kind: 'slime', tx: 190, tz: 78 },
    { kind: 'slime', tx: 202, tz: 76 },
    { kind: 'slime', tx: 208, tz: 84 },
    { kind: 'slime', tx: 184, tz: 88 },
    { kind: 'slime', tx: 198, tz: 94 },
    { kind: 'slime', tx: 256, tz: 150 },
    { kind: 'slime', tx: 260, tz: 172 },
    { kind: 'slime', tx: 254, tz: 194 },
    { kind: 'slime', tx: 258, tz: 216 },
    // 哥布林：西北遗迹外围与东部森林（地牢周边）
    { kind: 'goblin', tx: 60, tz: 82 },
    { kind: 'goblin', tx: 74, tz: 84 },
    { kind: 'goblin', tx: 88, tz: 82 },
    { kind: 'goblin', tx: 68, tz: 56 },
    { kind: 'goblin', tx: 84, tz: 58 },
    { kind: 'goblin', tx: 56, tz: 68 },
    { kind: 'goblin', tx: 304, tz: 146 },
    { kind: 'goblin', tx: 310, tz: 162 },
    { kind: 'goblin', tx: 330, tz: 146 },
    { kind: 'goblin', tx: 332, tz: 162 },
    { kind: 'goblin', tx: 306, tz: 178 },
    { kind: 'goblin', tx: 328, tz: 180 },
    { kind: 'goblin', tx: 340, tz: 150 },
    { kind: 'goblin', tx: 338, tz: 188 },
    // 精英 / 头目（v1.4）：沿路小挑战，掉落更多墨
    { kind: 'goblin', tx: 300, tz: 180, elite: true, name: '山贼头目' },
    { kind: 'goblin', tx: 68, tz: 60, elite: true, name: '遗迹守卫' },
    { kind: 'goblin', tx: 336, tz: 172, elite: true, name: '森林巨哥布林' },
    { kind: 'slime', tx: 216, tz: 196, elite: true, name: '巨型史莱姆' },
  ];

  // 地牢入口前方清空树木（让石拱门在夜景里清晰可读）
  for (let i = props.length - 1; i >= 0; i--) {
    const p = props[i]!;
    if (p.kind !== 'tree') continue;
    const ptx = Math.floor(p.x / TILE);
    const ptz = Math.floor(p.y / TILE);
    if (ptx >= PLACES.dungeon.tx - 3 && ptx <= PLACES.dungeon.tx + PLACES.dungeon.tw + 2 && ptz >= PLACES.dungeon.tz - 5 && ptz <= PLACES.dungeon.tz + PLACES.dungeon.th + 7) {
      clearSolid(ptx, ptz);
      props.splice(i, 1);
    }
  }

  // 确保出生点 / 交互点附近没有树或杂物的碰撞
  const ensureOpen = (tx: number, tz: number, radius: number): void => {
    for (let z = Math.floor(tz - radius); z <= Math.ceil(tz + radius); z++) {
      for (let x = Math.floor(tx - radius); x <= Math.ceil(tx + radius); x++) {
        if (x < 4 || z < 4 || x >= NS - 4 || z >= NS - 4) continue;
        if (Math.hypot(x - tx, z - tz) > radius) continue;
        const g = getG(x, z);
        if (g === T.WATER || g === T.WATER_DEEP || g === T.VOID_A || g === T.VOID_B || g === T.VOID_EDGE) continue;
        if (solid[z * NS + x] === 1) {
          // 只清理树/栅栏/柱子类道具，不动建筑
          const idx = props.findIndex((p) => (p.kind === 'tree' || p.kind === 'pillar' || p.kind === 'fence') && Math.floor(p.x / TILE) === x && Math.floor(p.y / TILE) === z);
          const inBuilding = buildings.some((b) => x >= b.tx && x < b.tx + b.tw && z >= b.tz && z < b.tz + b.th);
          if (idx >= 0 && !inBuilding) {
            props.splice(idx, 1);
          }
          if (!inBuilding) clearSolid(x, z);
        }
      }
    }
  };
  for (const s of npcSpawns) ensureOpen(s.tx, s.tz, 1.2);
  for (const m of monsterSpawns) ensureOpen(m.tx, m.tz, 1.4);
  for (const o of objectInteractables) ensureOpen(o.x / TILE, o.y / TILE, 1.5);
  // 4 处据点墨锚：清空周边树木/断柱/栅栏，保证守卫与玩家都能靠近
  for (const sh of STRONGHOLDS) ensureOpen(sh.tx, sh.tz, 2.4);

  // 喷泉、告示板和摊位的实体底座在交互点清场后写入，避免被清空。
  for (const s of stalls) markSolid(s.tx,s.tz,3,2);
  markSolid(PLACES.fountain.tx-1,PLACES.fountain.tz-1,3,3);
  markSolid(155,158);

  // ---------- 13. 静态世界 HD 分块预渲染（3× 缓冲，按需渲染 + LRU 缓存） ----------
  // 单张 4608×4608 世界画布会在移动端爆内存；改为 16×16 瓦片分块（768×768 HD 缓冲，最多缓存 12 块）。
  const CHUNK_TILES = 16;
  const CHUNK_PX = CHUNK_TILES * TILE;
  const CHUNK_HD = 3;
  const WORLD_CHUNKS = Math.ceil(NS / CHUNK_TILES);
  const MAX_CHUNK_CACHE = 12;
  const chunkCache = new Map<string, HTMLCanvasElement>();
  const tileSrcPx = Math.max(1, Math.round((tileset.naturalWidth || 128) / 8));
  // 在 2×2 草纹里错位取样，打散大面积草地上每格同位置的深色斑点。
  const turf = document.createElement('canvas');
  turf.width = turf.height = tileSrcPx * 2;
  const turfCtx = turf.getContext('2d')!;
  for (const x of [0, tileSrcPx]) for (const y of [0, tileSrcPx]) {
    turfCtx.drawImage(tileset, 0, 0, tileSrcPx, tileSrcPx, x, y, tileSrcPx, tileSrcPx);
  }
  const envHd = env?.hdScale ?? 3;

  // AI 环境美术只替换外观：按原建筑顺序把 house 序号映射到 env.houses（占地/门位/碰撞不变）
  const houseIndexByBuilding = new Map<Building, number>();
  let houseCounter = 0;
  for (const b of buildings) if (b.kind === 'house') houseIndexByBuilding.set(b, houseCounter++);

  // 静态物件与角色按脚底 y 共同排序
  type DrawJob = { occlude?: number; radius?: number; x0: number; x1: number; y0: number; y1: number; y: number; draw: (c: CanvasRenderingContext2D) => void };
  const jobs: DrawJob[] = [];
  const entries: {x:number;y:number;width:number;door:number;guild:boolean}[]=[];
  let animationTime = 0;
  for (const b of buildings) {
    const x = b.tx * TILE, y = b.tz * TILE;
    const aiSprite = b.kind === 'house'
      ? env?.houses?.[(houseIndexByBuilding.get(b) ?? 0) % Math.max(1, env.houses.length)]
      : env?.buildings?.[b.kind];
    const sw = aiSprite && aiSprite.img.naturalWidth ? aiSprite.img.naturalWidth / envHd : b.tw * TILE;
    const sh = aiSprite && aiSprite.img.naturalHeight ? aiSprite.img.naturalHeight / envHd : b.th * TILE + 40;
    const ax = x + (aiSprite?.ox ?? 0), ay = y + (aiSprite?.oy ?? 0);
    const base=(b.tz+b.th)*TILE;
    const bw=b.tw*TILE;
    const center=x+bw/2;
    const house=b.kind==='house';
    const customH=b.kind==='tower'?200:house?Math.max(142,bw*1.28):b.kind==='smithy'?166:bw;
    const visualW=house?Math.max(126,bw*1.2):b.kind==='smithy'?bw+18:bw;
    const left=x+(bw-visualW)/2;
    const facade=guild && (b.kind==='guild'||b.kind==='tower'||b.kind==='smithy');
    const shop=lanes && (b.kind==='tavern'||b.kind==='house');
    // 立面/商铺/小屋只固定高度，宽度按原图格宽高比推出（不拉伸变形）；贴地 drop 按同一比例换算。
    const facadeCell: readonly [number, number, number, number] | null = facade
      ? (b.kind === 'tower' ? [86, 354, 222, 409] : [b.kind === 'guild' ? 10 : 396, 0, 370, 349])
      : null;
    const facadeH = customH;
    const facadeW = facadeCell ? facadeH * facadeCell[2] / facadeCell[3] : 0;
    const facadeDrop = facadeCell && guild
      ? solidBottomPad(guild, facadeCell[0], facadeCell[1], facadeCell[2], facadeCell[3]) * facadeH / facadeCell[3]
      : 0;
    const houseBlue = house && (houseIndexByBuilding.get(b) ?? 0) % 2 === 0;
    const shopCell: readonly [number, number, number, number] | null = shop && lanes
      ? (b.kind === 'tavern' ? [251, 495, 249, 255] : houseBlue ? [510, 28, 222, 225] : [265, 28, 225, 238])
      : null;
    const shopH = customH + (house ? 7 : 0);
    const shopW = shopCell ? shopH * shopCell[2] / shopCell[3] : 0;
    const shopDrop = shopCell && lanes
      ? solidBottomPad(lanes, shopCell[0], shopCell[1], shopCell[2], shopCell[3]) * shopH / shopCell[3]
      : 0;
    const atlasLeft = facadeCell ? center - facadeW / 2 : shopCell ? center - shopW / 2 : left;
    const atlasW = facadeCell ? facadeW : shopCell ? shopW : visualW;
    if (shop || facade) {
      const offset=house && !houseBlue ? shopW*.23 : 0;
      entries.push({x:center,y:base,width:bw,door:center+offset,guild:b.kind==='guild'});
    }
    jobs.push({
      x0: Math.min(atlasLeft, ax), x1: Math.max(atlasLeft + atlasW, ax + sw),
      y0: Math.min(y, ay, facadeCell ? base - facadeH + facadeDrop : shopCell ? base - shopH + shopDrop : y),
      y1: Math.max(base + 12, ay + sh, facadeCell ? base + facadeDrop : shopCell ? base + shopDrop : 0),
      y: (b.tz + b.th) * TILE, radius: b.tw * TILE / 2,
      draw: (c) => {
        if (facadeCell && guild) {
          c.imageSmoothingEnabled=true;
          c.drawImage(guild,facadeCell[0],facadeCell[1],facadeCell[2],facadeCell[3],
            atlasLeft,base-facadeH+facadeDrop,facadeW,facadeH);
        } else if(shopCell && lanes){
          c.imageSmoothingEnabled=true;
          if(b.kind==='tavern') c.drawImage(lanes,shopCell[0],shopCell[1],shopCell[2],shopCell[3],
            atlasLeft,base-shopH+shopDrop,shopW,shopH);
          else cottage(c,lanes,shopCell[0],shopCell[1],shopCell[2],shopCell[3],atlasLeft,base,shopW,shopH);
        }else drawBuilding(c, b, env, houseIndexByBuilding.get(b) ?? 0);
      },
    });
  }
  // 同一套坐标供遮挡排序、阴影和世界分块使用。装饰集中在广场边缘，给主路让行。
  function market(cell: number, x: number, y: number, w: number, h = w) {
    if (!decor) return;
    const img = decor;
    const sx = (cell % 4) * 160, sy = Math.floor(cell / 4) * 160;
    // 按每格实际的半透明底边量出下移量，树木/货车/花丛都不再悬空。
    const drop = (solidBottomPad(img, sx, sy, 160, 160) / 160) * h;
    jobs.push({
      x0: x - w / 2,
      x1: x + w / 2,
      y0: y - h + drop,
      y1: y + drop,
      y,
      radius: w * 0.34,
      draw(c) {
        c.imageSmoothingEnabled = true;
        c.drawImage(img, sx, sy, 160, 160, x - w / 2, y - h + drop, w, h);
      },
    });
  }
  // 建筑格号、中心列、门槛行、实体宽度、屋顶高度。北门两侧实心，门洞对准官道。
  // 固定门槛，只拉开底层檐口与地面的间距。屋顶、窗台和牌匾按原图高度绘制。
  function cottage(c:CanvasRenderingContext2D, atlas:HTMLImageElement, sx:number,sy:number,sw:number,sh:number,
     left:number,base:number,w:number,h:number){
    // 整张一次绘制：上下不再分段缩放，避免墙面在约 2/3 高处出现横向错位楞。
    // 底边半透明羽化按同一比例下移，墙脚/门槛仍落到地面锚点。
    const drop=solidBottomPad(atlas,sx,sy,sw,sh)*h/sh;
    c.drawImage(atlas,sx,sy,sw,sh,left,base-h+drop,w,h);
  }
  // 各正面格的高度；宽度一律由 lanes 原图格宽高比反推（不拉伸变形）。
  const frontHeights:Partial<Record<number,number>>={
    0:155,1:139,2:138,3:114,4:89,5:82,8:130
  };
  const fronts = [
    [0, 142, 153, 5, 7],
    [2, 142, 136, 5, 5],
    [1, 152, 170, 5, 5.6],
    [2, 154, 182, 5, 5.6],
    [3, 168, 159, 5, 4.6],
    [4, 176, 158, 5, 4.4],
    [5, 154, 174, 5, 4.2],
    [6, 159, 131, 9, 7.5],
    [8, 163, 153, 5, 5.3],
    [1, 143, 165, 5, 5.7],
  ];
  if (lanes) {
    for (const [cell, tx, tz, tiles, high] of fronts) {
      const gate = cell === 6;
      const start = tx - Math.floor(tiles / 2);
      if (gate) {
        markSolid(start, tz - 1, 3, 2);
        markSolid(start + 6, tz - 1, 3, 2);
      } else markSolid(start, tz - 1, tiles, 2);
      const x = tileToWorld(tx),
        y = (tz + 1) * TILE;
      const col = cell % 3,
        row = Math.floor(cell / 3);
      const sx = [0, 251, 500][col],
        sy = [0, 272, 495][row];
      const sw = [251, 249, 255][col],
        sh = [267, 211, 255][row];
      // 门槛固定。只定高度，宽度按原图格宽高比推出（北门 cell 6 也恢复原比例）。
      const height = frontHeights[cell] ?? high*TILE;
      const extra=cell===1?10:cell===2?5:cell===8?8:0;
      const totalH = height + extra;
      const width = totalH * sw / sh;
      if(!gate && cell!==4 && cell!==5) {
        const offset=cell===1?.21:cell===8?.23:cell===3?-.12:0;
        entries.push({x,y,width:tiles*TILE,door:x+offset*width,guild:false});
      }
      // 整张绘制的店面量出底边半透明行数，按同一比例把门槛落到地面。
      const drop = solidBottomPad(lanes,sx,sy,sw,sh)*totalH/sh;
      jobs.push({
        x0: x - width / 2,
        x1: x + width / 2,
        y0: y - totalH,
        y1: y + drop,
        y,
        radius: width * 0.42,
        occlude: tiles*TILE*.49,
        draw(c) {
          c.imageSmoothingEnabled = true;
          if(extra)cottage(c,lanes,sx,sy,sw,sh,x-width/2,y,width,totalH);
          else c.drawImage(lanes, sx, sy, sw, sh, x - width / 2, y - totalH + drop, width, totalH);
          if (cell === 5) {
            // 水轮的轮缘保留在原建筑上，转动轮芯和辐条（跟随整栋下移的落位与统一比例）。
            c.translate(x + width * 0.257, y - height * 0.302 + drop);
            c.save();
            c.scale(width / sw * 71 / 24, totalH / sh * 84 / 24);
            c.rotate(animationTime * 0.78);
            c.beginPath();
            c.arc(0,0,11.6,0,Math.PI*2);
            c.clip();
            c.drawImage(lanes,657,366,71,84,-12,-12,24,24);
            c.restore();
            for (let i = 0; i < 7; i++) {
              const t = (animationTime * 1.65 + i / 7) % 1;
              c.fillStyle = i % 2 ? '#89def5' : '#ddffff';
              c.fillRect(-7 - t * 10, height*.24 + t * 6 - 4 * Math.sin(t * Math.PI), 1.4, 1);
            }
          }
        },
      });
      // 火把跟随贴地下移量，保持在墙面同一位置。
      if (!gate) addLamp(x + width * 0.22, y - height * 0.27 + drop, 'torch', [255, 166, 64], 29, 0.52);
    }
  }
  if (guild && lanes) {
    for (const col of [137, 143, 149, 164, 170, 176]) {
      const x = col * TILE,
        y = 132 * TILE;
      markSolid(col, 131, 6, 1);
      const wallDrop = solidBottomPad(guild, 391, 606, 355, 137) * 36 / 137;
      jobs.push({
        x0: x,
        x1: x + 96,
        y0: y - 36 + wallDrop,
        y1: y + wallDrop,
        y: y - 1,
        radius: 40,
        draw(c) {
          c.imageSmoothingEnabled = true;
          c.drawImage(guild, 391, 606, 355, 137, x - 1, y - 36 + wallDrop, 98, 36);
        },
      });
    }
  }
  // 北街晾衣绳，衣料底边受风摆动。
  if (lanes) {
    const x = tileToWorld(168.5),
      y = tileToWorld(138.5);
    jobs.push({
      x0: x,
      x1: x + 78,
      y0: y - 26,
      y1: y,
      y,
      radius: 2,
      draw(c) {
        c.fillStyle = '#492b2a';
        for (const post of [x, x + 76]) c.fillRect(post, y - 24, 2, 24);
        c.strokeStyle = '#503334';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x, y - 23);
        c.quadraticCurveTo(x + 38, y - 16, x + 77, y - 23);
        c.stroke();
        for (const [i, color] of ['#fff5cf', '#7bb1bb', '#df8876', '#fff3d6'].entries()) {
          const left = x + 8 + i * 17,
            top = y - 20 - Math.abs(i - 1.5) * 1.5;
          const drift = Math.sin(animationTime * 2 + i) * 1.7;
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(left, top);
          c.lineTo(left + 12, top);
          c.lineTo(left + 12 + drift, top + 12);
          c.lineTo(left + drift, top + 12);
          c.fill();
          c.fillStyle = '#705348';
          c.fillRect(left + 2, top - 1, 1, 3);
          c.fillRect(left + 9, top - 1, 1, 3);
        }
      },
    });
  }
  // 桥栏位于桥面外侧，保留中间三格全宽通行。
  for (const [column, side] of [
    [158, -1],
    [161, 1],
    [166, -1],
    [168, 1],
  ]) {
    const x = column * TILE + side * 1.5,
      y = 173 * TILE;
    jobs.push({
      x0: x - 3,
      x1: x + 3,
      y0: y - 7,
      y1: y + 65,
      y: y + 64,
      radius: 1,
      draw(c) {
        c.fillStyle = '#3b2430';
        c.fillRect(x - 2, y - 6, 4, 70);
        c.fillStyle = '#ab6a3e';
        c.fillRect(x - 1, y - 6, 2, 70);
        for (let i = 0; i <= 4; i++) {
          const top = y + i * 16 - 8;
          c.fillStyle = '#4e2b26';
          c.fillRect(x - 3, top, 6, 9);
          c.fillStyle = '#c4874e';
          c.fillRect(x - 2, top + 1, 4, 6);
          c.fillStyle = '#f5c974';
          c.fillRect(x - 2, top, 4, 2);
        }
      },
    });
  }
  const districts: number[][] = [
    // 北墙树篱与住宅支路
    [6, 146, 137, 26],
    [13, 150, 137, 30],
    [12, 147, 135, 21],
    [4, 141, 137, 24],
    [14, 151, 140, 49],
    [7, 154, 140, 27],
    [12, 152, 136, 21],
    [4, 167, 144, 30],
    [8, 139, 132, 72],
    [9, 145, 133, 57],
    [8, 150, 132, 65],
    [8, 153.8, 133, 47],
    [4, 157, 133, 28],
    [8, 169.7, 133, 55],
    [9, 180, 132, 66],
    [8, 146, 142, 65],
    [8, 140, 144, 58],
    [9, 156, 140, 62],
    [15, 161, 140, 32],
    [4, 162, 139.7, 31],
    [4, 177, 140.4, 29],
    [8, 169.9, 143, 63],
    [8, 167, 149, 59],
    [5, 161, 146, 37],
    [8, 140, 160, 48],
    [9, 138, 166, 64],
    // 公会与西庭
    [4, 150, 153, 30],
    [15, 156.3, 155.7, 27],
    [9, 147.5, 159, 60],
    [9, 151.3, 164, 58],
    [4, 153.5, 166, 26],
    [5, 155.7, 166.5, 34],
    [12, 156, 165, 17],
    [4, 152, 156, 27],
    [4, 156.6, 163, 22],
    [4, 161.45, 158.3, 24],
    [8, 138.3, 157, 62],
    [4, 143, 154.5, 29],
    [5, 146, 156, 36],
    [9, 137, 151, 65],
    [5, 140, 154, 31],
    // 东市与工坊
    [6, 165.2, 158.4, 22],
    [7, 162.4, 164.5, 23],
    [8, 169.4, 154, 52],
    [15, 169, 164, 34],
    [14, 175, 166, 47],
    [6, 173, 166, 24],
    [8, 180, 167, 67],
    [7, 177, 152, 27],
    [7, 172, 152, 30],
    [14, 181, 158, 45],
    [7, 178, 180, 33],
    [5, 173.5, 181, 39],
    [6, 169, 179.5, 30],
    [4, 151, 178, 32],
    [5, 178, 181, 36],
    // 水渠与民居
    [4, 157.3, 166.5, 24],
    [9, 156.7, 171.5, 43],
    [8, 164.6, 171.8, 52],
    [13, 156.8, 172.4, 31],
    [5, 162.6, 172.4, 34],
    [12, 161.6, 172.5, 17],
    [9, 164, 179.2, 53],
    [8, 156.7, 186, 50],
    [14, 151.4, 184, 39],
    [4, 157, 179.4, 26],
    [5, 148, 185, 33],
    [0, 141, 187, 48],
    [6, 145, 191, 22],
    [9, 141, 192, 66],
  ];
  if (decor) {
    for (const [cell, tx, tz, size] of districts) {
      const tree = cell===8 || cell===9;
      market(cell,tileToWorld(tx),tileToWorld(tz),tree?size*1.26:size,tree?size*1.54:size);
    }
    for (let i = 0; i < 68; i++) {
      const tx = 160 + (i % 2 ? 1 : -1) * (2.1 + hash2(i, 45) * 6);
      const tz = 147 + hash2(i, 77) * 37;
      if (getG(Math.floor(tx), Math.floor(tz)) <= T.GRASS_FLOWER)
        market(12, tileToWorld(tx), tileToWorld(tz), 10 + hash2(i, 9) * 13);
    }
  }
  if (decor) {
    // 南街沿河彩旗。
    const x = tileToWorld(160),
      y = tileToWorld(170);
    jobs.push({
      x0: x - 65,
      x1: x + 65,
      y0: y - 18,
      y1: y + 3,
      y,
      radius: 0,
      draw(c) {
        c.strokeStyle = '#492735';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x - 65, y - 18);
        c.quadraticCurveTo(x, y + 9, x + 65, y - 18);
        c.stroke();
        for (let i = -5; i <= 5; i++) {
          const u = x + i * 11,
            v = y - 4.5 - 13.5 * ((i * 11) / 65) ** 2;
          c.fillStyle = ['#bc344f', '#195a89', '#eea634', '#188c87'][Math.abs(i) % 4];
          c.beginPath();
          c.moveTo(u - 4, v);
          c.lineTo(u + 4, v);
          c.lineTo(u, v + 9);
          c.fill();
          c.fillStyle = '#ffdc8a';
          c.fillRect(u - 1, v + 2, 2, 2);
        }
      },
    });
  }
  stalls.forEach((s, si) => {
    if(decor){
      market([0,1,6,14][si],(s.tx+1.5)*TILE,(s.tz+2)*TILE,si<2?59:51);
      return;
    }
    const sp = env?.stalls?.[si];
    const spr = sp?.img;
    const x = s.tx * TILE, y = s.tz * TILE;
    const sw = spr && spr.naturalWidth ? spr.naturalWidth / envHd : 48;
    const sh = spr && spr.naturalHeight ? spr.naturalHeight / envHd : 40;
    jobs.push({
      x0: x + (sp?.ox ?? 0), x1: x + (sp?.ox ?? 0) + sw,
      y0: y + (sp?.oy ?? 0), y1: y + (sp?.oy ?? 0) + sh,
      y: (s.tz + 2) * TILE, radius: 19,
      draw: (c) => drawStall(c, s, sp),
    });
  });
  for (const p of props) {
    if(decor && p.kind==='sign'){market(15,p.x,p.y,32);continue}
    if(decor && p.kind==='board'){market(2,p.x,p.y+5,32);continue}
    if(decor && p.kind==='fountain'){market(10,p.x,p.y+13,43);continue}
    const aiList = env?.props?.[p.kind];
    const spr = aiList?.length ? aiList[Math.abs(envPropVariant(p)) % aiList.length] : null;
    const sw = spr?.img?.naturalWidth ? spr.img.naturalWidth / envHd : 72;
    const sh = spr?.img?.naturalHeight ? spr.img.naturalHeight / envHd : 72;
    jobs.push({
      x0: p.x + (spr?.ox ?? -36) - 8, x1: p.x + (spr?.ox ?? -36) + sw + 8,
      y0: p.y + (spr?.oy ?? -58) - 12, y1: p.y + (spr?.oy ?? -58) + sh + 12,
      y: p.y, radius: p.kind === 'tree' ? 13 : 7,
      draw: (c) => drawProp(c, p, env),
    });
  }
  // 灯杆（静态部分，光晕由动态渲染叠加）
  for (const l of lamps) {
    if (l.kind !== 'lamp') continue;
    if(decor && Math.abs(l.x-tileToWorld(160))<480 && Math.abs(l.y-tileToWorld(160))<510){
      l.lightHeight=33;
      market(11,l.x,l.y+4,36,53);continue;
    }
    const s = env?.lamp;
    const sw = s?.img?.naturalWidth ? s.img.naturalWidth / envHd : 20;
    const sh = s?.img?.naturalHeight ? s.img.naturalHeight / envHd : 34;
    jobs.push({
      x0: l.x + (s?.ox ?? -10) - 8, x1: l.x + (s?.ox ?? -10) + sw + 8,
      y0: l.y + (s?.oy ?? -30) - 8, y1: l.y + (s?.oy ?? -30) + sh + 8,
      y: l.y + 8,
      draw: (c) => {
        if (s) drawEnvSprite(c, s, l.x, l.y, envHd);
        else drawLampPole(c, l.x, l.y);
      },
    });
  }
  // 传送门光柱（静态底座）
  {
    const px = tileToWorld(PLACES.portal.tx);
    const py = tileToWorld(PLACES.portal.tz);
    const s = env?.portal;
    const sw = s?.img?.naturalWidth ? s.img.naturalWidth / envHd : 64;
    const sh = s?.img?.naturalHeight ? s.img.naturalHeight / envHd : 44;
    jobs.push({
      x0: px + (s?.ox ?? -32), x1: px + (s?.ox ?? -32) + sw,
      y0: py + (s?.oy ?? -22), y1: py + (s?.oy ?? -22) + sh,
      y: py,
      draw: (c) => {
        if (s) drawEnvSprite(c, s, px, py, envHd);
        else drawPortalBase(c, px, py);
      },
    });
  }
  // 每个对象只加入相交的块。横跨多块的屋顶在同一帧只画一次。
  const buckets = new Map<number, DrawJob[]>();
  for (const job of jobs) {
    for (let z = Math.floor(job.y0 / CHUNK_PX); z <= Math.floor((job.y1 + 20) / CHUNK_PX); z++) {
      for (let x = Math.floor((job.x0 - 28) / CHUNK_PX); x <= Math.floor((job.x1 + 28) / CHUNK_PX); x++) {
        const key = z * WORLD_CHUNKS + x;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key)!.push(job);
      }
    }
  }
  const scenery: World['scenery'] = (ctx, camX, camY, sun, actors, W = BASE_W, H = BASE_H) => {
    const visible = new Set<DrawJob>();
    for (let z = Math.floor(camY / CHUNK_PX); z <= Math.ceil((camY + H) / CHUNK_PX) - 1; z++) {
      for (let x = Math.floor(camX / CHUNK_PX); x <= Math.ceil((camX + W) / CHUNK_PX) - 1; x++) {
        for (const j of buckets.get(z * WORLD_CHUNKS + x) ?? []) {
          if (j.x1 + 28 >= camX && j.x0 - 28 < camX + W && j.y1 + 20 >= camY && j.y0 < camY + H) visible.add(j);
        }
      }
    }
    const layers: DepthLayer[] = [];
    for (const j of visible) {
      const center = Math.round((j.x0 + j.x1) / 2);
      const radius = j.radius ?? 6;
      drawShadow(ctx, center - camX, j.y - camY, radius, sun);
      if (radius > 10) {
        ctx.save();
        ctx.translate(center - camX, j.y - camY);
        const length = Math.min(32, (j.y - j.y0) * 0.42);
        ctx.transform(1, 0, -sun * 1.15, 0.52, 0, 0);
        ctx.fillStyle = '#16102b44';
        ctx.beginPath();
        ctx.ellipse(0, length * 0.55, radius, length * 0.74, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const dim = actors.some((a,i) => a.y < j.y && a.y >= j.y0 + (j.occlude ? 12 : 0) && Math.abs(a.x - center) <= (i===0?radius+4:j.occlude??radius));
      layers.push({ y: j.y, draw: () => {
        ctx.save();
        ctx.translate(-camX, -camY);
        if (dim) ctx.globalAlpha = .48;
        j.draw(ctx);
        ctx.restore();
      } });
    }
    return layers;
  };

  const water = (t: number) => t === T.WATER || t === T.WATER_DEEP;
  const meadow = (t: number) => t <= T.FOREST || t === T.FLOWERS;
  const road = (t: number) => t >= T.DIRT && t <= T.STONE_DARK;
  const edges = [[0,-1], [1,0], [0,1], [-1,0]] as const;

  // 在块内沿边向内描画，用世界邻格决定边界。相邻块不需要先绘制。
  function paintDetail(c: CanvasRenderingContext2D, tx: number, tz: number, t: number): void {
    const x = tx * TILE, y = tz * TILE;
    const h = hash2(tx * 19, tz * 73);
    const u = x + 3 + Math.floor(hash2(tx * 13, tz * 17) * 9), v = y + 3 + Math.floor(hash2(tx, tz) * 10);
    const green = meadow(t);
    const wet = water(t);
    const sand = t === T.SAND;
    if (!green && !wet && !sand && !road(t)) return;
    if (green) {
      // 苔斑聚散随地势变化，碎花和石砾避免整格重复。
      const patch = Math.sin(tx * .65 + tz * .24) + Math.cos(tz * .81 - tx * .15);
      c.fillStyle = patch > 0 ? 'rgba(180,206,73,.13)' : 'rgba(12,63,54,.18)';
      c.fillRect(u - 5, v - 2, 9, 4);
      c.fillRect(u - 2, v - 4, 7, 6);
      if (h < .33 || patch > .9) {
        c.fillStyle = '#274831';
        c.fillRect(u - 3, v, 6, 1);
        c.fillRect(u - 1, v - 2, 1, 2);
        c.fillStyle = patch > 0 ? '#9db846' : '#658941';
        c.fillRect(u - 2, v - 2, 1, 2);
        c.fillRect(u + 1, v - 3, 1, 2);
      }
      if (h < .16 && patch > .2) {
        c.fillStyle = h < .055 ? '#ffa58e' : '#ffdc7b';
        c.fillRect(u - 3, v - 3, 2, 1);
        c.fillRect(u + 1, v - 4, 2, 1);
        c.fillStyle = '#fff5bf';
        c.fillRect(u, v - 2, 1, 1);
      }
    }
    if (!wet && h > (green ? .89 : .69)) {
      c.fillStyle = green ? '#283d32' : sand ? '#bb8555' : 'rgba(36,29,31,.48)';
      c.fillRect(u - 2, v, 5, 2);
      c.fillRect(u + 3, v - 2, 2, 1);
      c.fillStyle = sand ? '#ffe5ad' : green ? '#89a182' : 'rgba(246,222,177,.52)';
      c.fillRect(u - 2, v - 1, 4, 1);
      c.fillRect(u + 3, v - 3, 1, 1);
    }
    for (const [dx, dz] of edges) {
      const other = getG(tx + dx, tz + dz);
      const shore = wet && !water(other) && other !== T.BRIDGE;
      const shallows = t === T.WATER_DEEP && other === T.WATER;
      const verge = (road(t) || sand) && meadow(other);
      const fringe = green && (road(other) || other === T.SAND);
      const bank = sand && water(other);
      if (!shore && !shallows && !verge && !fringe && !bank) continue;
      for (let i = 0; i < TILE; i += 2) {
        const d = 1 + Math.floor(hash2(tx * 17 + i + dz, tz * 23 + i + dx) * 4);
        const strip = (offset: number, depth: number, color: string) => {
          c.fillStyle = color;
          const start = (dir: number) => dir < 0 ? offset : dir > 0 ? TILE - offset - depth : i;
          c.fillRect(x + start(dx), y + start(dz), dx ? depth : 2, dz ? depth : 2);
        };
        if (shore) {
          strip(0, d + 3, 'rgba(67,216,196,.52)');
          strip(0, 2, '#439998');
          strip(d, 1, d === 4 ? '#abf5ef' : '#e3ffe5');
        } else if (shallows) {
          strip(0, d + 5, 'rgba(68,157,202,.34)');
          strip(0, d + 1, 'rgba(112,207,224,.48)');
        } else if (bank) {
          strip(0, d + 1, '#cf9864');
          strip(d, 1, '#fbe6a8');
        } else if (verge) {
          strip(0, d + 1, 'rgba(74,62,30,.58)');
          strip(0, d, '#51682f');
          if (d >= 3) strip(d - 1, 1, '#8a993a');
        } else {
          strip(0, d, 'rgba(135,144,57,.35)');
          if (d === 1) strip(0, 1, '#b9b25a');
        }
      }
    }
  }

  const drawMotion: World['drawMotion'] = (ctx, camX, camY, time, low, W = BASE_W, H = BASE_H) => {
    animationTime = low ? Math.floor(time*10)/10 : time;
    const phase = Math.floor(time * (low ? 3 : 8));
    for (let tz = Math.max(0, Math.floor((camY - 4) / TILE)); tz <= Math.min(NS - 1, (camY + H + 4) / TILE); tz++) {
      for (let tx = Math.max(0, Math.floor(camX / TILE)); tx <= Math.min(NS - 1, (camX + W) / TILE); tx++) {
        const t = ground[tz * NS + tx]!;
        const h = hash2(tx * 11, tz * 7);
        const x = tx * TILE - camX, y = tz * TILE - camY;
        if (water(t) && h < (low ? .18 : .65)) {
          const wave = Math.sin(phase * .28 + tx * .7 + tz * 4);
          const u = x + 4 + Math.round(wave * 3);
          const v = y + 3 + Math.floor(h * 13);
          ctx.fillStyle = t === T.WATER ? '#56aeda' : '#2078a5';
          ctx.fillRect(u, v + 1, 7, 1);
          ctx.fillStyle = wave > .75 ? '#ddffff' : 'rgba(157,234,251,.66)';
          ctx.fillRect(u + 1, v, 3 + Math.round(wave * 2), 1);
          ctx.fillRect(u + 6, v - 1, 2, 1);
          if (wave > .93) ctx.fillRect(u + 3, v - 2, 1, 4);
        } else if ((meadow(t) || t === T.SAND && water(getG(tx, tz - 1))) && h < (low ? .06 : .24)) {
          const reed = t === T.SAND;
          const wind = Math.round(Math.sin(phase * .38 + tx * .58 + tz * .28));
          const u = x + 3 + Math.floor(h * 38), v = y + (reed ? 2 : 5 + (tz * 7 + tx) % 9);
          for (let i = -1; i <= 1; i++) {
            const len = (reed ? 6 : 3) - Math.abs(i);
            ctx.fillStyle = reed ? '#5c7941' : '#385a2b';
            ctx.fillRect(u + i * 2, v - len, 1, len);
            ctx.fillStyle = reed ? '#d8ae57' : '#a9c554';
            ctx.fillRect(u + i * 2 + wind, v - len - 1, 1, 2);
          }
        }
      }
    }
  };



  const trees = districts.filter(([id])=>id===8 || id===9)
    .map(([,tx,tz,size])=>({x:tileToWorld(tx),y:tileToWorld(tz),size}));
  const surface=paving ? createPaving(paving,(x,z)=>{
    const t=getG(x,z);
    if(t===T.BRIDGE)return 'bridge';
    if(water(t))return 'water';
    if(t<=T.GRASS_FLOWER||t===T.FLOWERS)return 'grass';
    if(t===T.DIRT||t===T.DIRT_DARK)return 'soil';
    if(t===T.STONE||t===T.STONE_DARK|| (x>=149&&x<=155&&z>=153&&z<=155&&road(t)))return 'slabs';
    if(t===T.COBBLE||t===T.COBBLE_DARK)return 'setts';
    return 'other';
  },hash2,entries,decor?trees:[]) : null;
  const paintChunk = (cx: number, cz: number): HTMLCanvasElement => {
    const cvs = document.createElement('canvas');
    cvs.width = CHUNK_PX * CHUNK_HD;
    cvs.height = CHUNK_PX * CHUNK_HD;
    const c = cvs.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    c.setTransform(CHUNK_HD, 0, 0, CHUNK_HD, 0, 0);
    const wx = cx * CHUNK_PX, wy = cz * CHUNK_PX;
    c.save();
    // 先平移到世界原点再 cliр：clip 路径同样受 CHUNK_HD 变换影响，
    // 若先 rect(wx,wy,…) 再 translate，块 (cx+cz>0) 的裁剪区会被放大到画布外，
    // 整块空白（v1.1 地图看不到地面的回归）。
    c.translate(-wx, -wy);
    c.beginPath();
    c.rect(wx, wy, CHUNK_PX, CHUNK_PX);
    c.clip();
    const tx0 = cx * CHUNK_TILES, tz0 = cz * CHUNK_TILES;
    const tx1 = Math.min(NS, tx0 + CHUNK_TILES), tz1 = Math.min(NS, tz0 + CHUNK_TILES);
    // 地面贴图（HD 48×48 → 逻辑 16×16，3× 下 1:1）
    for (let tz = tz0; tz < tz1; tz++) {
      for (let tx = tx0; tx < tx1; tx++) {
        const t = ground[tz * NS + tx]!;
        if(surface?.tile(c,tx,tz))continue;
        const tt = meadow(t) ? T.GRASS : t === T.COBBLE_DARK ? T.COBBLE : t === T.DIRT_DARK ? T.DIRT : t;
        const sx = (tt % 8) * tileSrcPx;
        const sy = Math.floor(tt / 8) * tileSrcPx;
        const px = tx * TILE, py = tz * TILE;
        const h = hash2(tx * 29, tz * 31);
        if (tt === T.GRASS) {
          const u = Math.floor(h * tileSrcPx);
          const v = Math.floor(hash2(tz * 17, tx * 7) * tileSrcPx);
          c.drawImage(turf, u, v, tileSrcPx, tileSrcPx, px, py, TILE, TILE);
        } else c.drawImage(tileset, sx, sy, tileSrcPx, tileSrcPx, px, py, TILE, TILE);
        let variant: number = t;
        if (t === T.GRASS && h < .25) variant = h < .13 ? T.GRASS_TUFT : T.GRASS_FLOWER;
        if (t === T.COBBLE && h < .24) variant = T.COBBLE_DARK;
        if (t === T.DIRT && h < .2) variant = T.DIRT_DARK;
        if (variant !== tt) {
          c.globalAlpha = variant === T.FOREST ? .42 : .31;
          c.drawImage(tileset, variant % 8 * tileSrcPx, Math.floor(variant / 8) * tileSrcPx, tileSrcPx, tileSrcPx, px, py, TILE, TILE);
          c.globalAlpha = 1;
        }
        paintDetail(c, tx, tz, t);
      }
    }
    if(surface){
      // 邻块草叶可以越过接缝，按相同世界坐标在两块内裁切。
      for(let z=tz0-1;z<=tz1;z++)for(let x=tx0-1;x<=tx1;x++)surface.trim(c,x,z);
      surface.steps(c,wx,wy,CHUNK_PX);
    }
    // 未加载格子的故障像素 + 符文微光
    for (let tz = tz0; tz < tz1; tz++) {
      for (let tx = tx0; tx < tx1; tx++) {
        const t = ground[tz * NS + tx]!;
        const px = tx * TILE;
        const py = tz * TILE;
        if (t === T.RUNE) {
          const pulse = hash2(tx, tz);
          c.fillStyle = `rgba(127,231,255,${0.12 + pulse * 0.15})`;
          c.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
        } else if (t === T.VOID_A || t === T.VOID_B || t === T.VOID_EDGE) {
          const h = hash2(tx * 41, tz * 37);
          if (h < 0.22) {
            c.fillStyle = h < 0.08 ? '#ff5fd2' : h < 0.15 ? '#7fe7ff' : '#3b3560';
            c.fillRect(px + Math.floor(h * 100) % 12 + 2, py + Math.floor(h * 57) % 12 + 2, 2, 2);
          }
          const nearWalk = [
            [tx + 1, tz], [tx - 1, tz], [tx, tz + 1], [tx, tz - 1],
          ].some(([nx, nz]) => {
            if (nx < 0 || nz < 0 || nx >= NS || nz >= NS) return false;
            const ng = ground[nz * NS + nx]!;
            return ng !== T.VOID_A && ng !== T.VOID_B && ng !== T.VOID_EDGE;
          });
          if (nearWalk) {
            c.fillStyle = 'rgba(255,95,210,0.75)';
            c.fillRect(px + 2, py + 7, 4, 1);
            c.fillStyle = 'rgba(127,231,255,0.65)';
            c.fillRect(px + 9, py + 10, 4, 1);
          }
        }
      }
    }
    c.restore();
    c.setTransform(1, 0, 0, 1, 0, 0);
    return cvs;
  };

  const drawStatic = (ctx: CanvasRenderingContext2D, camX: number, camY: number, W = BASE_W, H = BASE_H): void => {
    const cx0 = Math.max(0, Math.floor(camX / CHUNK_PX));
    const cx1 = Math.min(WORLD_CHUNKS - 1, Math.ceil((camX + W) / CHUNK_PX) - 1);
    const cz0 = Math.max(0, Math.floor(camY / CHUNK_PX));
    const cz1 = Math.min(WORLD_CHUNKS - 1, Math.ceil((camY + H) / CHUNK_PX) - 1);
    // 非整数 DPR 缩放时，独立 drawImage 的亚像素边缘会透出底色。
    // 先算相邻块共享的物理像素边界，再以整数矩形拼接。
    const transform = ctx.getTransform();
    const left = (cx: number) => Math.round((cx * CHUNK_PX - camX) * transform.a + transform.e);
    const top = (cz: number) => Math.round((cz * CHUNK_PX - camY) * transform.d + transform.f);
    ctx.save();
    ctx.resetTransform();
    ctx.imageSmoothingEnabled = false;
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = `${cx},${cz}`;
        let cv = chunkCache.get(key);
        if (cv) {
          chunkCache.delete(key);
          chunkCache.set(key, cv);
        } else {
          cv = paintChunk(cx, cz);
          chunkCache.set(key, cv);
          if (chunkCache.size > MAX_CHUNK_CACHE) {
            const oldest = chunkCache.keys().next().value as string | undefined;
            if (oldest !== undefined) chunkCache.delete(oldest);
          }
        }
        const x = left(cx), y = top(cz);
        ctx.drawImage(cv, x, y, left(cx + 1) - x, top(cz + 1) - y);
      }
    }
    ctx.restore();
  };

  // ---------- 14. 小地图 ----------
  const miniCanvas = document.createElement('canvas');
  miniCanvas.width = NS;
  miniCanvas.height = NS;
  const mctx = miniCanvas.getContext('2d')!;
  const miniColor: Record<number, string> = {
    [T.GRASS]: '#2c5b43',
    [T.GRASS_TUFT]: '#2c5b43',
    [T.GRASS_FLOWER]: '#356a4c',
    [T.FOREST]: '#214436',
    [T.DIRT]: '#705739',
    [T.DIRT_DARK]: '#5c4630',
    [T.COBBLE]: '#586079',
    [T.COBBLE_DARK]: '#434a63',
    [T.STONE]: '#666e8e',
    [T.STONE_DARK]: '#4c5370',
    [T.WATER]: '#2c6aa2',
    [T.WATER_DEEP]: '#1e4f80',
    [T.BRIDGE]: '#9a7446',
    [T.SAND]: '#bfa068',
    [T.HERB_SOIL]: '#5a3f2a',
    [T.HERB_CROP]: '#4f9f62',
    [T.RUIN_FLOOR]: '#555070',
    [T.WOOD]: '#7a5a3a',
    [T.VOID_A]: '#0c0b14',
    [T.VOID_B]: '#15131f',
    [T.VOID_EDGE]: '#2a2540',
    [T.CROP]: '#c9a53f',
    [T.FLOWERS]: '#4a7d54',
    [T.RUNE]: '#6fd8f2',
  };
  for (let tz = 0; tz < NS; tz++) {
    for (let tx = 0; tx < NS; tx++) {
      mctx.fillStyle = miniColor[ground[tz * NS + tx]!] ?? '#2c5b43';
      mctx.fillRect(tx, tz, 1, 1);
    }
  }
  if(guild && lanes){
    mctx.fillStyle='#80798a';
    mctx.fillRect(137,131,18,1);
    mctx.fillRect(164,131,18,1);
  }
  for (const b of buildings) {
    mctx.fillStyle = b.kind === 'dungeon' ? '#b79cff' : b.roof;
    mctx.fillRect(b.tx, b.tz, b.tw, b.th);
    mctx.fillStyle = b.roofLight;
    mctx.fillRect(b.tx, b.tz, b.tw, 1);
  }
  if (lanes)
    for (const [cell, x, z, w] of fronts) {
      mctx.fillStyle = cell === 3 ? '#d77948' : '#957059';
      mctx.fillRect(x - Math.floor(w / 2), z - 1, w, 2);
      if (cell === 6) {
        mctx.fillStyle = '#8a8896';
        mctx.fillRect(x - 1, z - 1, 3, 2);
      }
    }
  for (const s of stalls) {
    mctx.fillStyle = s.color;
    mctx.fillRect(s.tx, s.tz, 3, 2);
  }

  // ---------- 15. 碰撞查询 ----------
  const isSolidAt = (px: number, py: number): boolean => {
    if (px < 0 || py < 0 || px >= WORLD || py >= WORLD) return true;
    const tx = (px / TILE) | 0;
    const tz = (py / TILE) | 0;
    return solid[tz * NS + tx] === 1;
  };
  const circleBlocked = (cx: number, cy: number, r: number): boolean => {
    if (isSolidAt(cx - r, cy - r) || isSolidAt(cx + r, cy - r) || isSolidAt(cx - r, cy + r) || isSolidAt(cx + r, cy + r)) return true;
    return isSolidAt(cx, cy + r) || isSolidAt(cx, cy - r) || isSolidAt(cx - r, cy) || isSolidAt(cx + r, cy);
  };
  const moveWithCollision = (e: { x: number; y: number }, dx: number, dy: number, r: number): void => {
    if (dx !== 0 && !circleBlocked(e.x + dx, e.y, r)) e.x += dx;
    if (dy !== 0 && !circleBlocked(e.x, e.y + dy, r)) e.y += dy;
  };
  const tileKindAt = (tx: number, tz: number): TileKind => {
    const g = getG(tx, tz);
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
  };

  // 玩家出生点：广场南侧，喷泉下方
  const playerSpawn = { x: tileToWorld(PLACES.spawn.tx), y: tileToWorld(PLACES.spawn.tz) };

  return {
    ground,
    solid,
    lamps,
    buildings,
    stalls,
    props,
    objectInteractables,
    npcSpawns,
    monsterSpawns,
    playerSpawn,
    drawStatic,
    drawMotion,
    scenery,
    get cachedChunks() { return chunkCache.size; },
    miniCanvas,
    portal: { x: tileToWorld(PLACES.portal.tx), y: tileToWorld(PLACES.portal.tz) },
    tower: { x: towerCx, y: 170 * TILE - 34 },
    isSolidAt,
    circleBlocked,
    moveWithCollision,
    tileKindAt,
  };
}

// ======================= 静态绘制辅助 =======================

/**
 * 绘制 AI 环境精灵：env.json 的 ox/oy 为逻辑像素锚点；图片是 3× HD 像素，
 * 按 naturalWidth / hdScale 还原逻辑尺寸（在 3× ctx 变换下 1:1 输出）。
 */
function drawEnvSprite(ctx: CanvasRenderingContext2D, s: EnvSprite, x: number, y: number, hdScale = 3): void {
  const sw = s.img.naturalWidth || s.img.width;
  const sh = s.img.naturalHeight || s.img.height;
  const w = sw / hdScale;
  const h = sh / hdScale;
  ctx.imageSmoothingEnabled = false;
  // 高清素材底部的半透明羽化同样会显出浮空，按逻辑像素补回地面。
  const drop = solidBottomPad(s.img, 0, 0, sw, sh) / hdScale;
  ctx.drawImage(s.img, 0, 0, sw, sh, Math.round(x + s.ox), Math.round(y + s.oy + drop), w, h);
}

/** AI 场景道具变体选择：树按位置确定性取 3 种之一，其余按 p.variant */
function envPropVariant(p: WorldProp): number {
  if (p.kind === 'tree') {
    return Math.floor(hash2(Math.round(p.x), Math.round(p.y * 3)) * 3);
  }
  return p.variant ?? 0;
}

function drawBuilding(ctx: CanvasRenderingContext2D, b: Building, env: EnvAssets | null = null, houseIndex = 0): void {
  // AI 环境美术优先：只换皮（贴合原占地，门位/碰撞保持程序化数据）
  const aiSprite = b.kind === 'house'
    ? env?.houses?.[houseIndex % Math.max(1, env.houses.length)]
    : env?.buildings?.[b.kind];
  if (aiSprite) {
    drawEnvSprite(ctx, aiSprite, b.tx * TILE, b.tz * TILE, env?.hdScale ?? 3);
    return;
  }
  if (b.kind === 'tower') {
    drawTower(ctx, b);
    return;
  }
  if (b.kind === 'dungeon') {
    drawDungeon(ctx, b);
    return;
  }
  const x = b.tx * TILE;
  const y = b.tz * TILE;
  const w = b.tw * TILE;
  const h = b.th * TILE;
  // 阴影
  ctx.fillStyle = 'rgba(4,6,16,0.38)';
  ctx.fillRect(x + 6, y + 8, w, h);
  // 墙体
  ctx.fillStyle = b.wallDark;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = b.wall;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  const frontH = 13;
  const fy = y + h - frontH;
  // 正面墙（木骨架 + 灰泥）
  ctx.fillStyle = b.wall;
  ctx.fillRect(x + 2, fy, w - 4, frontH - 2);
  ctx.fillStyle = '#4a3524';
  const beamStep = 24;
  for (let bx = x + 2; bx < x + w - 2; bx += beamStep) ctx.fillRect(bx, fy, 2, frontH - 2);
  ctx.fillRect(x + 2, fy, w - 4, 2);
  ctx.fillStyle = b.wallDark;
  ctx.fillRect(x + 2, y + h - 3, w - 4, 3);
  ctx.fillStyle = '#6a6f88';
  ctx.fillRect(x + 2, y + h - 5, w - 4, 2);

  // 屋顶
  const roofY = y + 2;
  const roofH = h - frontH - 2;
  ctx.fillStyle = b.roofDark;
  ctx.fillRect(x + 1, roofY, w - 2, roofH);
  ctx.fillStyle = b.roof;
  ctx.fillRect(x + 4, roofY + 2, w - 8, roofH - 4);
  // 瓦片横纹
  for (let ry = roofY + 5; ry < roofY + roofH - 3; ry += 6) {
    ctx.fillStyle = b.roofDark;
    ctx.fillRect(x + 4, ry, w - 8, 1);
    ctx.fillStyle = b.roofLight;
    for (let rx = x + 6 + ((ry / 6) % 2) * 4; rx < x + w - 8; rx += 12) {
      ctx.fillRect(rx, ry - 2, 3, 1);
    }
  }
  // 屋脊与斜脊
  ctx.fillStyle = b.roofLight;
  ctx.fillRect(x + 4, roofY + roofH - 3, w - 8, 2);
  ctx.fillStyle = b.roofDark;
  ctx.fillRect(x + 4, roofY + roofH - 1, w - 8, 1);
  ctx.fillStyle = b.roofLight;
  ctx.fillRect(x + 8, roofY + 2, w - 16, 2);
  // 屋顶高光角
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x + 6, roofY + 4, w / 3, 2);
  // 烟囱
  const chx = x + w - 28;
  ctx.fillStyle = '#565b74';
  ctx.fillRect(chx, roofY - 8, 10, 16);
  ctx.fillStyle = '#7a819e';
  ctx.fillRect(chx, roofY - 8, 10, 3);
  ctx.fillStyle = '#2f3346';
  ctx.fillRect(chx + 2, roofY - 8, 6, 2);
  // 烟
  ctx.fillStyle = 'rgba(200,210,230,0.28)';
  ctx.fillRect(chx + 1, roofY - 14, 6, 4);
  ctx.fillStyle = 'rgba(200,210,230,0.18)';
  ctx.fillRect(chx + 4, roofY - 20, 8, 5);

  // 大门
  const doorW = 14;
  const doorX = Math.round(x + w / 2 - doorW / 2);
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(doorX - 2, fy + 1, doorW + 4, frontH);
  ctx.fillStyle = '#6b4226';
  ctx.fillRect(doorX, fy + 2, doorW, frontH);
  ctx.fillStyle = '#4a2c18';
  ctx.fillRect(doorX + doorW / 2 - 1, fy + 2, 2, frontH);
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(doorX + 3, fy + 7, 2, 2);
  ctx.fillRect(doorX + doorW - 5, fy + 7, 2, 2);
  // 门槛
  ctx.fillStyle = '#7a819e';
  ctx.fillRect(doorX - 3, y + h - 2, doorW + 6, 3);

  // 窗户
  const winY = fy + 3;
  const winPositions = [x + 10, x + w - 22];
  for (const wx of winPositions) {
    if (wx + 12 > doorX - 4 && wx < doorX + doorW + 4) continue;
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(wx - 1, winY - 1, 14, 9);
    ctx.fillStyle = b.kind === 'smithy' ? '#ff9a4a' : '#ffd98a';
    ctx.fillRect(wx, winY, 12, 7);
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(wx + 5, winY, 2, 7);
    ctx.fillRect(wx, winY + 3, 12, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(wx + 1, winY + 1, 3, 2);
  }
  if (b.tw >= 10) {
    const midW = x + w / 2;
    for (const wx of [midW - 34, midW + 22]) {
      if (wx + 12 > doorX - 4 && wx < doorX + doorW + 4) continue;
      ctx.fillStyle = '#3a2a20';
      ctx.fillRect(wx - 1, winY - 1, 14, 9);
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(wx, winY, 12, 7);
      ctx.fillStyle = '#3a2a20';
      ctx.fillRect(wx + 5, winY, 2, 7);
      ctx.fillRect(wx, winY + 3, 12, 1);
    }
  }

  // 屋顶上的地标装饰
  const rcx = x + w / 2;
  if (b.kind === 'guild') {
    // 公会蓝金旗帜 + 剑盾徽记
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(rcx - 15, roofY + 8, 30, 24);
    ctx.fillStyle = '#28437a';
    ctx.fillRect(rcx - 13, roofY + 10, 26, 20);
    ctx.fillStyle = '#f0c75a';
    ctx.fillRect(rcx - 13, roofY + 10, 26, 2);
    ctx.fillRect(rcx - 2, roofY + 13, 4, 12);
    ctx.fillRect(rcx - 6, roofY + 16, 12, 3);
    ctx.fillStyle = '#7fe7ff';
    ctx.fillRect(rcx - 1, roofY + 12, 2, 2);
    // 两面侧旗
    for (const fx of [x + 12, x + w - 20]) {
      ctx.fillStyle = '#283254';
      ctx.fillRect(fx, roofY + 6, 8, 16);
      ctx.fillStyle = '#3d568f';
      ctx.fillRect(fx + 1, roofY + 7, 6, 12);
      ctx.fillStyle = '#f0c75a';
      ctx.fillRect(fx + 3, roofY + 10, 2, 5);
    }
  } else if (b.kind === 'smithy') {
    // 铁砧招牌（屋顶前缘）
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(rcx - 14, fy - 12, 28, 14);
    ctx.fillStyle = '#4a3a30';
    ctx.fillRect(rcx - 12, fy - 10, 24, 10);
    ctx.fillStyle = '#c9d2e8';
    ctx.fillRect(rcx - 8, fy - 8, 14, 3);
    ctx.fillRect(rcx - 4, fy - 5, 4, 4);
    ctx.fillRect(rcx - 10, fy - 4, 14, 2);
    // 炉火外溢
    ctx.fillStyle = 'rgba(255,140,60,0.55)';
    ctx.fillRect(x + 8, y + h - 8, 10, 6);
  } else if (b.kind === 'tavern') {
    // 醉月鹿招牌：木牌 + 月牙 + 鹿角
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(rcx - 16, fy - 14, 32, 16);
    ctx.fillStyle = '#c9b78f';
    ctx.fillRect(rcx - 14, fy - 12, 28, 12);
    ctx.fillStyle = '#b8862f';
    ctx.fillRect(rcx - 14, fy - 12, 28, 2);
    ctx.fillStyle = '#8a5a2e';
    // 鹿头剪影
    ctx.fillRect(rcx - 2, fy - 8, 4, 6);
    ctx.fillRect(rcx - 5, fy - 9, 2, 2);
    ctx.fillRect(rcx + 3, fy - 9, 2, 2);
    ctx.fillRect(rcx - 6, fy - 11, 2, 2);
    ctx.fillRect(rcx + 4, fy - 11, 2, 2);
    ctx.fillStyle = '#f0c75a';
    ctx.fillRect(rcx - 10, fy - 9, 3, 3);
    // 门口灯笼
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(doorX - 6, fy + 2, 3, 4);
    ctx.fillRect(doorX + doorW + 3, fy + 2, 3, 4);
  } else {
    // 民居：花箱 / 小窗
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(rcx - 12, fy - 9, 24, 9);
    ctx.fillStyle = b.accent;
    ctx.fillRect(rcx - 10, fy - 7, 4, 3);
    ctx.fillRect(rcx - 4, fy - 7, 4, 3);
    ctx.fillRect(rcx + 2, fy - 7, 4, 3);
    ctx.fillStyle = '#6b4a2c';
    ctx.fillRect(rcx - 11, fy - 4, 22, 3);
  }
}

function drawTower(ctx: CanvasRenderingContext2D, b: Building): void {
  const x = b.tx * TILE;
  const y = b.tz * TILE;
  const w = b.tw * TILE;
  const h = b.th * TILE;
  // 阴影
  ctx.fillStyle = 'rgba(4,6,16,0.42)';
  ctx.fillRect(x + 6, y + 8, w, h);
  // 底座
  ctx.fillStyle = b.wallDark;
  ctx.fillRect(x, y + 16, w, h - 16);
  ctx.fillStyle = b.wall;
  ctx.fillRect(x + 3, y + 19, w - 6, h - 22);
  // 砖纹
  ctx.fillStyle = b.wallDark;
  for (let ry = y + 27; ry < y + h - 8; ry += 10) {
    ctx.fillRect(x + 3, ry, w - 6, 1);
    for (let rx = x + 8 + ((ry / 10) % 2) * 10; rx < x + w - 6; rx += 20) ctx.fillRect(rx, ry - 9, 1, 9);
  }
  // 正面符文环与门
  const doorX = Math.round(x + w / 2 - 7);
  ctx.fillStyle = '#1a1630';
  ctx.fillRect(doorX - 2, y + h - 22, 18, 22);
  ctx.fillStyle = '#4b3a8f';
  ctx.fillRect(doorX, y + h - 20, 14, 20);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(doorX + 5, y + h - 16, 4, 4);
  ctx.fillRect(doorX + 6, y + h - 10, 2, 5);
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(doorX + 11, y + h - 10, 2, 2);
  // 塔身（向上伸出 footprint）
  const bodyW = w - 20;
  const bx = x + 10;
  const topY = y - 44;
  const bodyBottom = y + 90;
  ctx.fillStyle = b.wallDark;
  ctx.fillRect(bx - 3, topY, bodyW + 6, bodyBottom - topY);
  ctx.fillStyle = b.wall;
  ctx.fillRect(bx, topY + 3, bodyW, bodyBottom - topY - 3);
  ctx.fillStyle = '#9299ba';
  ctx.fillRect(bx, topY + 3, 5, bodyBottom - topY - 3);
  ctx.fillStyle = b.wallDark;
  for (let ry = topY + 16; ry < bodyBottom - 6; ry += 12) {
    ctx.fillRect(bx, ry, bodyW, 1);
    for (let rx = bx + 8 + ((ry / 12) % 2) * 9; rx < bx + bodyW - 4; rx += 18) ctx.fillRect(rx, ry - 11, 1, 11);
  }
  // 塔身细窗（发光）
  for (const [wy, lit] of [[topY + 14, true], [topY + 42, false], [topY + 70, true]] as [number, boolean][]) {
    const wx = bx + bodyW / 2 - 4;
    ctx.fillStyle = '#1a1630';
    ctx.fillRect(wx - 1, wy - 1, 10, 16);
    ctx.fillStyle = lit ? '#ffd98a' : '#2a2f52';
    ctx.fillRect(wx, wy, 8, 14);
    ctx.fillStyle = '#1a1630';
    ctx.fillRect(wx + 3, wy, 2, 14);
  }
  // 城垛
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = b.wallDark;
    ctx.fillRect(x + 2 + i * 15, topY + 26, 10, 10);
  }
  // 锥形尖顶
  const roofBaseY = topY + 2;
  for (let i = 0; i < 10; i++) {
    const t = i / 10;
    const rw = Math.round((bodyW + 10) * (1 - t));
    const rx = x + w / 2 - rw / 2;
    ctx.fillStyle = i % 2 === 0 ? b.roof : b.roofDark;
    ctx.fillRect(Math.round(rx), roofBaseY - (i + 1) * 5, rw, 5);
  }
  ctx.fillStyle = b.roofLight;
  ctx.fillRect(x + w / 2 - 2, roofBaseY - 56, 4, 8);
  // 檐口
  ctx.fillStyle = b.roofLight;
  ctx.fillRect(x + 4, roofBaseY, w - 8, 3);
  ctx.fillStyle = b.roofDark;
  ctx.fillRect(x + 4, roofBaseY + 3, w - 8, 2);
  // 塔顶水晶
  const cx = x + w / 2;
  const cy = roofBaseY - 62;
  ctx.fillStyle = '#2c2160';
  ctx.fillRect(cx - 4, cy - 4, 8, 8);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(cx - 2, cy - 2, 4, 6);
  ctx.fillStyle = '#e8fdff';
  ctx.fillRect(cx - 1, cy - 1, 2, 3);
  // 顶部魔法光环
  ctx.strokeStyle = 'rgba(127,231,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - 7.5, cy - 7.5, 15, 15);
}

function drawDungeon(ctx: CanvasRenderingContext2D, b: Building): void {
  const x = b.tx * TILE;
  const y = b.tz * TILE;
  const w = b.tw * TILE;
  const h = b.th * TILE;
  // 阴影
  ctx.fillStyle = 'rgba(4,6,16,0.4)';
  ctx.fillRect(x + 6, y + 8, w, h);
  // 岩丘轮廓（分层大块像素）
  const layers: [number, number, number, number, string][] = [
    [x + 4, y + 22, w - 8, h - 22, '#2d3145'],
    [x + 10, y + 10, w - 20, h - 14, '#3a3f57'],
    [x + 20, y + 2, w - 40, h - 12, '#464c68'],
    [x + 12, y + 30, w - 24, h - 34, '#343950'],
  ];
  for (const [rx, ry, rw, rh, c] of layers) {
    ctx.fillStyle = c;
    ctx.fillRect(rx, ry, rw, rh);
  }
  // 岩面裂纹 / 高光
  ctx.fillStyle = '#5a6182';
  for (let i = 0; i < 14; i++) {
    const px = x + 14 + Math.floor(hash2(b.tx * 7 + i, i * 13) * (w - 28));
    const py = y + 8 + Math.floor(hash2(i * 5, b.tz + i) * (h - 30));
    ctx.fillRect(px, py, 6, 2);
  }
  ctx.fillStyle = '#1f2233';
  for (let i = 0; i < 10; i++) {
    const px = x + 12 + Math.floor(hash2(i * 3 + 2, b.tz * 3 + i) * (w - 24));
    const py = y + 20 + Math.floor(hash2(b.tx + i * 9, i * 7) * (h - 40));
    ctx.fillRect(px, py, 2, 8);
  }
  // 青苔
  ctx.fillStyle = '#3f6250';
  for (const [mx, my, mw] of [[x + 12, y + 24, 14], [x + w - 34, y + 16, 16], [x + 20, y + 44, 12]] as [number, number, number][]) {
    ctx.fillRect(mx, my, mw, 3);
    ctx.fillRect(mx + 3, my - 2, mw - 8, 2);
  }
  // 石拱门
  const cx = x + w / 2;
  const baseY = y + h - 2;
  const archW = 44;
  const archH = 46;
  const ax = cx - archW / 2;
  const ay = baseY - archH;
  ctx.fillStyle = '#141622';
  ctx.fillRect(ax - 6, ay + 10, archW + 12, archH - 10);
  // 拱顶石块
  const stones: [number, number, number, number][] = [
    [ax - 6, ay + 22, 12, 24], [ax + archW - 6, ay + 22, 12, 24],
    [ax - 2, ay + 10, 12, 14], [ax + archW - 10, ay + 10, 12, 14],
    [ax + 10, ay + 2, 12, 12], [ax + archW - 22, ay + 2, 12, 12],
    [ax + 20, ay - 2, 4, 10],
  ];
  for (const [sx, sy, sw, sh] of stones) {
    ctx.fillStyle = '#8088ab';
    ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = '#b0b8d8';
    ctx.fillRect(sx, sy, sw, 2);
    ctx.fillStyle = '#4c5270';
    ctx.fillRect(sx, sy + sh - 2, sw, 2);
  }
  // 门洞（阶梯向下）
  ctx.fillStyle = '#07060f';
  ctx.fillRect(ax + 8, ay + 20, archW - 16, archH - 20);
  ctx.fillStyle = '#1a1630';
  ctx.fillRect(ax + 12, ay + 26, archW - 24, 6);
  ctx.fillRect(ax + 15, ay + 33, archW - 30, 6);
  ctx.fillRect(ax + 18, ay + 40, archW - 36, 5);
  // 门洞幽光符文
  ctx.fillStyle = '#a06bff';
  const runes: [number, number][] = [[cx - 10, ay + 8], [cx + 6, ay + 12], [cx - 3, ay + 4], [cx + 11, ay + 22], [cx - 12, ay + 26]];
  for (const [rx, ry] of runes) {
    ctx.fillRect(rx, ry, 4, 2);
    ctx.fillRect(rx + 1, ry - 2, 2, 2);
  }
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(cx - 2, ay + 18, 4, 2);
  // 两侧火把
  for (const fx of [ax - 10, ax + archW + 2]) {
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(fx + 2, ay + 28, 3, 14);
    ctx.fillStyle = '#ffb04a';
    ctx.fillRect(fx, ay + 22, 7, 7);
    ctx.fillStyle = '#fff0a8';
    ctx.fillRect(fx + 2, ay + 24, 3, 3);
    ctx.fillStyle = '#ff7a3c';
    ctx.fillRect(fx + 1, ay + 20, 5, 2);
  }
  // 门前骸骨
  ctx.fillStyle = '#d8d2c0';
  ctx.fillRect(ax - 18, baseY - 6, 6, 5);
  ctx.fillRect(ax - 16, baseY - 3, 2, 2);
  ctx.fillStyle = '#141622';
  ctx.fillRect(ax - 17, baseY - 5, 1, 1);
  ctx.fillRect(ax - 15, baseY - 5, 1, 1);
  // 踏脚石
  ctx.fillStyle = '#565b74';
  ctx.fillRect(cx - 22, baseY - 2, 44, 4);
  ctx.fillStyle = '#7a819e';
  ctx.fillRect(cx - 18, baseY - 2, 36, 1);
}

function drawStall(ctx: CanvasRenderingContext2D, s: Stall, aiSprite?: EnvSprite | null): void {
  const x = s.tx * TILE;
  const y = s.tz * TILE;
  if (aiSprite) {
    drawEnvSprite(ctx, aiSprite, x, y);
    return;
  }
  const w = 48;
  const h = 32;
  ctx.fillStyle = 'rgba(4,6,16,0.36)';
  ctx.fillRect(x + 4, y + 6, w, h);
  // 立柱
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(x + 2, y + 8, 3, h - 12);
  ctx.fillRect(x + w - 5, y + 8, 3, h - 12);
  // 柜台
  ctx.fillStyle = '#5b3c22';
  ctx.fillRect(x + 2, y + 20, w - 4, 10);
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(x + 2, y + 19, w - 4, 3);
  ctx.fillStyle = '#3c2816';
  ctx.fillRect(x + 2, y + 26, w - 4, 1);
  for (let px = x + 10; px < x + w - 4; px += 12) ctx.fillRect(px, y + 21, 1, 8);
  // 商品：药水 / 卷轴 / 果实 / 面包
  const goods: [number, string, string][] = [
    [6, '#d63a4c', '#ffc4cc'], [12, '#4fa8f2', '#d8f2ff'], [19, '#e9dcc0', '#c8b896'],
    [26, '#f0c75a', '#fff0a8'], [33, '#6fd38a', '#d8ffd0'], [39, '#d67adf', '#ffe0ff'],
  ];
  for (const [gx, c, hi] of goods) {
    ctx.fillStyle = c;
    ctx.fillRect(x + gx, y + 15, 4, 5);
    ctx.fillStyle = hi;
    ctx.fillRect(x + gx, y + 15, 2, 2);
  }
  // 遮阳棚（条纹 + 波浪边）
  const rows = 8;
  for (let i = 0; i < rows; i++) {
    const stripe = i % 2 === 0 ? s.color : '#e9dcc0';
    ctx.fillStyle = stripe;
    ctx.fillRect(x + i * 6, y + 4, 6, 12);
  }
  ctx.fillStyle = s.colorDark;
  ctx.fillRect(x, y + 3, w, 2);
  for (let i = 0; i < rows; i++) {
    ctx.fillStyle = i % 2 === 0 ? s.colorDark : '#b8a888';
    ctx.fillRect(x + i * 6, y + 16, 6, 2);
    ctx.fillStyle = i % 2 === 0 ? s.color : '#e9dcc0';
    ctx.fillRect(x + i * 6 + 1, y + 18, 4, 2);
  }
}

function drawProp(ctx: CanvasRenderingContext2D, p: WorldProp, env: EnvAssets | null = null): void {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  const aiList = env?.props?.[p.kind];
  if (aiList && aiList.length) {
    const aiSprite = aiList[Math.abs(envPropVariant(p)) % aiList.length];
    if (aiSprite) {
      drawEnvSprite(ctx, aiSprite, x, y);
      return;
    }
  }
  switch (p.kind) {
    case 'tree': {
      const r = p.r ?? 8;
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - r, y - 2, r * 2, 5);
      ctx.fillStyle = '#3a2418';
      ctx.fillRect(x - 3, y - 8, 6, 10);
      ctx.fillStyle = '#5b3c26';
      ctx.fillRect(x - 2, y - 8, 3, 9);
      ctx.fillStyle = '#163a30';
      ctx.fillRect(x - r, y - 20, r * 2, r * 2);
      ctx.fillStyle = '#1e5741';
      ctx.fillRect(x - r + 2, y - 24, r * 2 - 4, r * 2 - 2);
      ctx.fillStyle = '#2d7a58';
      ctx.fillRect(x - r + 4, y - 26, r * 2 - 8, r * 2 - 8);
      ctx.fillStyle = '#48996f';
      ctx.fillRect(x - r + 4, y - 26, Math.max(4, r - 4), 4);
      ctx.fillRect(x - r + 12, y - 16, 4, 4);
      ctx.fillStyle = '#63b988';
      ctx.fillRect(x - r + 6, y - 24, 3, 3);
      ctx.fillRect(x + 2, y - 12, 3, 3);
      break;
    }
    case 'pillar': {
      const v = p.variant ?? 0;
      const height = v === 0 ? 22 : v === 1 ? 16 : v === 3 ? 26 : 12;
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - 8, y - 2, 16, 5);
      ctx.fillStyle = '#3a3550';
      ctx.fillRect(x - 7, y - 5, 14, 5);
      ctx.fillStyle = '#6a6490';
      ctx.fillRect(x - 5, y - height, 10, height - 4);
      ctx.fillStyle = '#8a84b0';
      ctx.fillRect(x - 5, y - height, 3, height - 4);
      ctx.fillStyle = '#4a4568';
      ctx.fillRect(x + 3, y - height, 2, height - 4);
      ctx.fillStyle = '#5c567e';
      ctx.fillRect(x - 7, y - height - 2, 14, 4);
      // 断口
      ctx.fillStyle = '#6a6490';
      if (v !== 3) {
        ctx.fillRect(x - 4, y - height - 5, 3, 3);
        ctx.fillRect(x + 1, y - height - 3, 2, 2);
      }
      // 青苔
      ctx.fillStyle = '#3f6250';
      ctx.fillRect(x - 5, y - 8, 4, 3);
      ctx.fillRect(x + 2, y - height + 4, 2, 3);
      if (v === 3) {
        // 传送门石柱顶端的魔晶
        ctx.fillStyle = '#2c2160';
        ctx.fillRect(x - 4, y - height - 8, 8, 8);
        ctx.fillStyle = '#7fe7ff';
        ctx.fillRect(x - 2, y - height - 6, 4, 5);
        ctx.fillStyle = '#e8fdff';
        ctx.fillRect(x - 1, y - height - 5, 2, 2);
      }
      break;
    }
    case 'fence': {
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 8, y - 9, 36, 2);
      ctx.fillRect(x - 8, y - 5, 36, 2);
      ctx.fillStyle = '#7a5634';
      ctx.fillRect(x - 7, y - 11, 4, 12);
      ctx.fillRect(x + 3, y - 11, 4, 12);
      ctx.fillStyle = '#9a7248';
      ctx.fillRect(x - 7, y - 11, 2, 2);
      ctx.fillRect(x + 3, y - 11, 2, 2);
      if (p.variant === 2) {
        ctx.fillStyle = '#5a3d26';
        ctx.fillRect(x - 3, y - 14, 6, 14);
        ctx.fillStyle = '#f0c75a';
        ctx.fillRect(x - 1, y - 12, 2, 3);
      }
      break;
    }
    case 'barrel': {
      ctx.fillStyle = 'rgba(4,6,16,0.3)';
      ctx.fillRect(x - 5, y + 1, 12, 3);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 5, y - 10, 10, 12);
      ctx.fillStyle = '#7a5634';
      ctx.fillRect(x - 4, y - 10, 8, 11);
      ctx.fillStyle = '#5c4028';
      ctx.fillRect(x - 4, y - 7, 8, 1);
      ctx.fillRect(x - 4, y - 2, 8, 1);
      ctx.fillStyle = '#a07a4e';
      ctx.fillRect(x - 3, y - 9, 2, 8);
      break;
    }
    case 'crate': {
      ctx.fillStyle = 'rgba(4,6,16,0.3)';
      ctx.fillRect(x - 6, y + 1, 14, 3);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 6, y - 10, 12, 12);
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(x - 5, y - 9, 10, 10);
      ctx.fillStyle = '#5c4028';
      ctx.fillRect(x - 5, y - 5, 10, 2);
      ctx.fillRect(x - 1, y - 9, 2, 10);
      ctx.fillStyle = '#b08a5a';
      ctx.fillRect(x - 4, y - 8, 4, 1);
      break;
    }
    case 'anvil': {
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - 8, y, 16, 4);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 6, y - 6, 12, 6);
      ctx.fillStyle = '#6b4a2c';
      ctx.fillRect(x - 5, y - 6, 10, 2);
      ctx.fillStyle = '#22243a';
      ctx.fillRect(x - 9, y - 13, 18, 4);
      ctx.fillRect(x - 5, y - 9, 10, 3);
      ctx.fillStyle = '#aab5cf';
      ctx.fillRect(x - 8, y - 13, 15, 2);
      ctx.fillStyle = '#5c6688';
      ctx.fillRect(x - 4, y - 8, 8, 1);
      // 火星
      ctx.fillStyle = '#ffb04a';
      ctx.fillRect(x + 8, y - 16, 2, 2);
      ctx.fillRect(x - 12, y - 18, 2, 2);
      break;
    }
    case 'fountain': {
      // 喷泉：石盆 + 中央水晶剑
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - 22, y + 6, 48, 10);
      const stone = '#7a819e', stoneL = '#a8b0cc', stoneD = '#4c5370';
      // 外圈石盆（阶梯像素椭圆）
      for (let i = 0; i < 8; i++) {
        const rw = [28, 38, 44, 46, 46, 44, 38, 28][i]!;
        ctx.fillStyle = i < 2 ? stoneL : i < 5 ? stone : stoneD;
        ctx.fillRect(x - rw / 2, y - 14 + i * 3, rw, 3);
      }
      // 水面
      ctx.fillStyle = '#2a5f9c';
      for (let i = 0; i < 4; i++) {
        const rw = [26, 34, 36, 30][i]!;
        ctx.fillRect(x - rw / 2, y - 9 + i * 3, rw, 3);
      }
      ctx.fillStyle = '#4f9fdc';
      ctx.fillRect(x - 14, y - 8, 10, 2);
      ctx.fillRect(x + 4, y - 5, 12, 2);
      ctx.fillStyle = '#b8ecff';
      ctx.fillRect(x - 10, y - 8, 4, 1);
      ctx.fillRect(x + 8, y - 4, 3, 1);
      // 中央基座
      ctx.fillStyle = stoneD;
      ctx.fillRect(x - 7, y - 16, 14, 10);
      ctx.fillStyle = stone;
      ctx.fillRect(x - 5, y - 26, 10, 14);
      ctx.fillStyle = stoneL;
      ctx.fillRect(x - 5, y - 26, 3, 14);
      ctx.fillStyle = stoneD;
      ctx.fillRect(x - 8, y - 28, 16, 3);
      // 水晶剑
      ctx.fillStyle = '#2b4a8c';
      ctx.fillRect(x - 2, y - 46, 4, 20);
      ctx.fillStyle = '#7fe7ff';
      ctx.fillRect(x - 1, y - 45, 2, 18);
      ctx.fillStyle = '#e8fdff';
      ctx.fillRect(x - 1, y - 44, 1, 10);
      ctx.fillStyle = '#f0c75a';
      ctx.fillRect(x - 6, y - 27, 12, 3);
      ctx.fillStyle = '#b8862f';
      ctx.fillRect(x - 2, y - 24, 4, 5);
      ctx.fillStyle = '#7fe7ff';
      ctx.fillRect(x + 7, y - 36, 2, 2);
      ctx.fillRect(x - 10, y - 32, 2, 2);
      break;
    }
    case 'board': {
      ctx.fillStyle = 'rgba(4,6,16,0.32)';
      ctx.fillRect(x - 9, y + 1, 20, 4);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 9, y - 12, 3, 16);
      ctx.fillRect(x + 6, y - 12, 3, 16);
      ctx.fillStyle = '#3a2418';
      ctx.fillRect(x - 12, y - 28, 24, 20);
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(x - 11, y - 27, 22, 18);
      ctx.fillStyle = '#e9dcc0';
      ctx.fillRect(x - 9, y - 25, 7, 9);
      ctx.fillRect(x - 1, y - 24, 8, 7);
      ctx.fillRect(x - 6, y - 15, 11, 5);
      ctx.fillStyle = '#7a6a52';
      ctx.fillRect(x - 8, y - 23, 5, 1);
      ctx.fillRect(x - 8, y - 21, 5, 1);
      ctx.fillRect(x - 8, y - 19, 4, 1);
      ctx.fillRect(x, y - 22, 5, 1);
      ctx.fillRect(x, y - 20, 5, 1);
      ctx.fillStyle = '#d63a4c';
      ctx.fillRect(x - 7, y - 26, 2, 2);
      ctx.fillRect(x + 4, y - 25, 2, 2);
      ctx.fillStyle = '#f0c75a';
      ctx.fillRect(x - 1, y - 26, 2, 2);
      break;
    }
    case 'sign': {
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 1, y - 14, 3, 16);
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(x - 8, y - 18, 16, 8);
      ctx.fillStyle = '#5c4028';
      ctx.fillRect(x - 8, y - 11, 16, 1);
      ctx.fillStyle = '#f0c75a';
      if (p.variant === 0) ctx.fillRect(x + 3, y - 16, 3, 2);
      else if (p.variant === 1) ctx.fillRect(x - 6, y - 16, 6, 2);
      else if (p.variant === 2) ctx.fillRect(x - 1, y - 17, 2, 4);
      else ctx.fillRect(x - 5, y - 15, 10, 1);
      break;
    }
    case 'well': {
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - 10, y, 22, 5);
      ctx.fillStyle = '#4c5370';
      ctx.fillRect(x - 10, y - 8, 20, 10);
      ctx.fillStyle = '#7a819e';
      ctx.fillRect(x - 10, y - 10, 20, 4);
      ctx.fillStyle = '#12243f';
      ctx.fillRect(x - 6, y - 9, 12, 3);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(x - 9, y - 24, 3, 16);
      ctx.fillRect(x + 7, y - 24, 3, 16);
      ctx.fillStyle = '#3a2418';
      ctx.fillRect(x - 12, y - 28, 24, 5);
      ctx.fillStyle = '#8a5a2e';
      ctx.fillRect(x - 10, y - 28, 20, 2);
      ctx.fillStyle = '#c9d2e8';
      ctx.fillRect(x - 1, y - 20, 3, 5);
      break;
    }
    case 'grave': {
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(x - 9, y, 18, 4);
      ctx.fillStyle = '#3a3550';
      ctx.fillRect(x - 8, y - 18, 16, 19);
      ctx.fillStyle = '#6a6490';
      ctx.fillRect(x - 6, y - 16, 12, 16);
      ctx.fillStyle = '#8a84b0';
      ctx.fillRect(x - 6, y - 16, 3, 16);
      // 发光符文
      ctx.fillStyle = '#7fe7ff';
      ctx.fillRect(x - 2, y - 12, 4, 2);
      ctx.fillRect(x - 1, y - 10, 2, 5);
      ctx.fillRect(x - 3, y - 4, 6, 1);
      ctx.fillStyle = '#ff7ad9';
      ctx.fillRect(x + 2, y - 13, 1, 2);
      ctx.fillStyle = '#3f6250';
      ctx.fillRect(x - 6, y - 3, 4, 3);
      break;
    }
  }
}

/** 沿路发现点的程序化精灵（动态绘制：宝箱开启后换外观、火堆随时间闪动） */
export function drawPoiSprite(
  ctx: CanvasRenderingContext2D,
  kind: PoiKind,
  x: number,
  y: number,
  opened: boolean,
  time: number
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.fillStyle = 'rgba(4,6,16,0.34)';
  ctx.fillRect(px - 10, py + 1, 22, 4);
  if (kind === 'chest') {
    ctx.fillStyle = '#3a2418';
    ctx.fillRect(px - 10, py - 12, 20, 13);
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(px - 9, py - 11, 18, 11);
    ctx.fillStyle = '#5c4028';
    ctx.fillRect(px - 9, py - 6, 18, 2);
    ctx.fillStyle = '#c9d2e8';
    ctx.fillRect(px - 4, py - 11, 2, 11);
    ctx.fillRect(px + 3, py - 11, 2, 11);
    ctx.fillStyle = '#f0c75a';
    ctx.fillRect(px - 2, py - 7, 4, 4);
    if (!opened) {
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(px - 11, py - 16, 22, 5);
      ctx.fillStyle = '#a07044';
      ctx.fillRect(px - 10, py - 15, 20, 2);
      ctx.fillStyle = '#3f7a4f';
      ctx.fillRect(px - 8, py - 18, 6, 3);
      ctx.fillRect(px + 2, py - 17, 7, 3);
      ctx.fillRect(px - 3, py - 20, 3, 5);
      const glint = 0.5 + 0.5 * Math.sin(time * 3);
      ctx.fillStyle = `rgba(255,232,154,${(0.35 + glint * 0.55).toFixed(2)})`;
      ctx.fillRect(px + 6, py - 19, 2, 2);
    } else {
      ctx.fillStyle = '#2a1a10';
      ctx.fillRect(px - 9, py - 12, 18, 5);
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(px - 11, py - 20, 22, 4);
      ctx.fillStyle = '#7a5634';
      ctx.fillRect(px - 10, py - 19, 20, 2);
      ctx.fillStyle = '#3f7a4f';
      ctx.fillRect(px - 7, py - 16, 4, 3);
      ctx.fillRect(px + 4, py - 15, 3, 3);
    }
    return;
  }
  if (kind === 'camp') {
    // 帐篷
    ctx.fillStyle = '#4a3a2e';
    ctx.fillRect(px - 22, py - 14, 18, 14);
    ctx.fillStyle = '#6e5a44';
    ctx.beginPath();
    ctx.moveTo(px - 13, py - 30);
    ctx.lineTo(px - 4, py - 14);
    ctx.lineTo(px - 22, py - 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(px - 15, py - 17, 5, 17);
    ctx.fillStyle = '#8a724f';
    ctx.fillRect(px - 22, py - 14, 18, 2);
    // 火塘
    ctx.fillStyle = '#5a5f7c';
    ctx.fillRect(px + 2, py - 3, 12, 3);
    ctx.fillStyle = '#7a819e';
    ctx.fillRect(px + 4, py - 5, 3, 2);
    ctx.fillRect(px + 9, py - 5, 3, 2);
    const f = Math.floor(time * 8) % 3;
    ctx.fillStyle = 'rgba(255,154,74,0.22)';
    ctx.fillRect(px + 1, py - 18, 14, 14);
    ctx.fillStyle = '#ff9a4a';
    ctx.fillRect(px + 5, py - 10 - f, 6, 7);
    ctx.fillStyle = '#ffd45a';
    ctx.fillRect(px + 7, py - 8 - f, 2, 4);
    return;
  }
  if (kind === 'fishing') {
    // 木桩 + 钓竿 + 鱼漂
    ctx.fillStyle = '#4a3220';
    ctx.fillRect(px - 12, py - 12, 4, 14);
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(px - 11, py - 12, 2, 14);
    ctx.fillStyle = '#6e5a44';
    ctx.fillRect(px - 14, py - 22, 3, 12);
    ctx.fillStyle = '#c9b78f';
    ctx.fillRect(px - 13, py - 22, 2, 4);
    ctx.fillStyle = 'rgba(230,240,255,0.75)';
    ctx.fillRect(px - 12, py - 22, 1, 8);
    ctx.fillRect(px - 6, py - 14, 1, 6);
    const bob = Math.round(Math.sin(time * 3) * 1);
    ctx.fillStyle = '#d63a4c';
    ctx.fillRect(px - 7, py - 8 + bob, 3, 3);
    ctx.fillStyle = '#f5f3ea';
    ctx.fillRect(px - 7, py - 5 + bob, 3, 2);
    return;
  }
  if (kind === 'stele') {
    // 断碑：半截石碑 + 断口 + 发光符文
    ctx.fillStyle = '#3a3550';
    ctx.fillRect(px - 8, py - 16, 16, 17);
    ctx.fillStyle = '#6a6490';
    ctx.fillRect(px - 6, py - 14, 12, 14);
    ctx.fillStyle = '#8a84b0';
    ctx.fillRect(px - 6, py - 14, 3, 14);
    ctx.fillStyle = '#4a4568';
    ctx.fillRect(px + 1, py - 19, 5, 4);
    ctx.fillRect(px - 7, py - 18, 4, 3);
    const glow = 0.45 + 0.35 * Math.sin(time * 2.4);
    ctx.fillStyle = `rgba(127,231,255,${glow.toFixed(2)})`;
    ctx.fillRect(px - 2, py - 11, 4, 2);
    ctx.fillRect(px - 1, py - 9, 2, 5);
    ctx.fillRect(px - 3, py - 3, 6, 1);
    ctx.fillStyle = '#3f6250';
    ctx.fillRect(px - 6, py - 3, 4, 3);
    return;
  }
  // traveler：背着行囊、戴破草帽的小人；未交谈时头顶浮着问号
  ctx.fillStyle = '#3b4a6b';
  ctx.fillRect(px - 5, py - 14, 10, 12);
  ctx.fillStyle = '#5a6a92';
  ctx.fillRect(px - 4, py - 13, 5, 9);
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(px - 5, py - 4, 4, 4);
  ctx.fillRect(px + 2, py - 4, 4, 4);
  ctx.fillStyle = '#e8c9a0';
  ctx.fillRect(px - 4, py - 21, 8, 7);
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(px - 2, py - 18, 1, 2);
  ctx.fillRect(px + 2, py - 18, 1, 2);
  ctx.fillStyle = '#c9a53f';
  ctx.fillRect(px - 8, py - 23, 16, 3);
  ctx.fillStyle = '#e0bd58';
  ctx.fillRect(px - 5, py - 27, 10, 4);
  ctx.fillStyle = '#7a5634';
  ctx.fillRect(px + 4, py - 15, 5, 9);
  ctx.fillStyle = '#a07044';
  ctx.fillRect(px + 5, py - 14, 3, 3);
  if (!opened) {
    const bob = Math.round(Math.sin(time * 3) * 2);
    ctx.fillStyle = '#0b0c1a';
    ctx.fillRect(px - 5, py - 40 + bob, 10, 12);
    ctx.fillStyle = '#ffd45a';
    ctx.fillRect(px - 4, py - 39 + bob, 8, 10);
    ctx.fillStyle = '#3a2a10';
    ctx.fillRect(px - 1, py - 37 + bob, 2, 4);
    ctx.fillRect(px - 1, py - 31 + bob, 2, 2);
  }
}

function drawLampPole(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = 'rgba(4,6,16,0.4)';
  ctx.fillRect(x - 3, y + 8, 8, 3);
  ctx.fillStyle = '#2f3346';
  ctx.fillRect(x - 3, y + 6, 8, 3);
  ctx.fillStyle = '#5a6182';
  ctx.fillRect(x - 1, y - 4, 2, 12);
  ctx.fillStyle = '#8a92b5';
  ctx.fillRect(x - 1, y - 4, 1, 12);
  ctx.fillStyle = '#2f3346';
  ctx.fillRect(x - 4, y - 9, 8, 6);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(x - 3, y - 8, 6, 4);
  ctx.fillStyle = '#fff6d8';
  ctx.fillRect(x - 2, y - 8, 2, 2);
  ctx.fillStyle = '#f0c75a';
  ctx.fillRect(x - 4, y - 11, 8, 2);
  ctx.fillRect(x - 2, y - 13, 4, 2);
}

function drawPortalBase(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  // 石台上悬浮的传送门符文（动态光效叠加在游戏渲染里）
  ctx.fillStyle = 'rgba(10,14,40,0.5)';
  ctx.fillRect(x - 22, y + 8, 44, 8);
  ctx.fillStyle = '#1a2548';
  ctx.fillRect(x - 26, y - 2, 52, 10);
  ctx.fillStyle = '#3d568f';
  ctx.fillRect(x - 22, y - 14, 44, 14);
  ctx.fillStyle = '#7fe7ff';
  ctx.fillRect(x - 18, y - 8, 4, 4);
  ctx.fillRect(x + 12, y - 10, 4, 4);
  ctx.fillStyle = '#ff7ad9';
  ctx.fillRect(x - 4, y - 6, 6, 6);
  ctx.fillRect(x + 6, y - 16, 4, 4);
  ctx.fillStyle = '#e8fdff';
  ctx.fillRect(x - 15, y - 12, 3, 3);
  ctx.fillRect(x + 9, y - 6, 3, 3);
}
