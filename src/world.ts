// 剑与魔法异世界 · 王都边境「晨星镇」世界生成与静态预渲染
import { H, MAP_TILES, TILE, W, WORLD } from './config';
import { STRONGHOLDS } from './strongholds';
import type { Building, Interactable, Lamp, MonsterSpawn, NpcSpawn, Stall, TileKind, WorldProp } from './types';
import type { EnvAssets, EnvSprite } from './assets';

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

function tileToWorld(t: number): number {
  return t * TILE + TILE / 2;
}

export interface World {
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
  drawStatic: (ctx: CanvasRenderingContext2D, camX: number, camY: number) => void;
  miniCanvas: HTMLCanvasElement;
  portal: { x: number; y: number };
  tower: { x: number; y: number };
  isSolidAt: (px: number, py: number) => boolean;
  circleBlocked: (cx: number, cy: number, r: number) => boolean;
  moveWithCollision: (e: { x: number; y: number }, dx: number, dy: number, r: number) => void;
  tileKindAt: (tx: number, tz: number) => TileKind;
}

export function createWorld(tileset: HTMLImageElement, env: EnvAssets | null = null): World {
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

  // ---------- 1. 世界边缘：未加载的像素格子 ----------
  for (let z = 0; z < NS; z++) {
    for (let x = 0; x < NS; x++) {
      const edge = Math.min(x, z, NS - 1 - x, NS - 1 - z);
      if (edge < 2) {
        setG(x, z, hash2(x, z) < 0.5 ? T.VOID_A : T.VOID_B);
        markSolid(x, z);
      } else if (edge === 2) {
        setG(x, z, T.VOID_EDGE);
        markSolid(x, z);
      }
    }
  }

  // ---------- 2. 水系：月影河 + 月影池塘 ----------
  for (let x = 4; x < NS - 4; x++) {
    const zc = 81 + Math.round(Math.sin(x * 0.17) * 2 + Math.sin(x * 0.06) * 1.2);
    for (let dz = -3; dz <= 3; dz++) {
      const z = zc + dz;
      if (Math.abs(dz) <= 1) {
        setG(x, z, T.WATER_DEEP);
        markSolid(x, z);
      } else if (Math.abs(dz) === 2) {
        setG(x, z, T.WATER);
        markSolid(x, z);
      } else {
        if (getG(x, z) !== T.VOID_EDGE) setG(x, z, T.SAND);
      }
    }
  }
  // 池塘（椭圆）
  {
    const cx = 60, cz = 71.5, rx = 7, rz = 3.6;
    for (let z = 65; z <= 78; z++) {
      for (let x = 50; x <= 70; x++) {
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

  // ---------- 3. 森林地表 ----------
  for (let z = 5; z < 79; z++) {
    for (let x = 67; x < NS - 3; x++) {
      if (getG(x, z) === T.GRASS && hash2(x * 3, z * 5) < 0.55) setG(x, z, T.FOREST);
    }
  }
  for (let z = 4; z < 20; z++) {
    for (let x = 40; x < 70; x++) {
      if (getG(x, z) === T.GRASS && hash2(x * 7, z * 3) < 0.3) setG(x, z, T.FOREST);
    }
  }

  // ---------- 4. 道路：土路 + 石板路（无任何现代路面中线） ----------
  // 东西主路
  for (let x = 4; x < NS - 4; x++) {
    for (let z = 41; z <= 43; z++) {
      if (getG(x, z) === T.WATER || getG(x, z) === T.WATER_DEEP) continue;
      const inTown = x >= 11 && x <= 62;
      setG(x, z, inTown ? T.COBBLE : T.DIRT);
    }
  }
  // 南北主路
  for (let z = 4; z < NS - 4; z++) {
    for (let x = 37; x <= 39; x++) {
      const cur = getG(x, z);
      if (cur === T.WATER || cur === T.WATER_DEEP) continue;
      const inTown = z >= 20 && z <= 64;
      setG(x, z, inTown ? T.COBBLE : T.DIRT);
    }
  }
  // 桥：跨河处铺木板
  for (let x = 35; x <= 41; x++) {
    for (let z = 76; z <= 88; z++) {
      const cur = getG(x, z);
      if (cur === T.WATER || cur === T.WATER_DEEP || cur === T.SAND) {
        setG(x, z, T.BRIDGE);
        clearSolid(x, z);
      }
    }
  }
  if (getG(35, 76) === T.BRIDGE) {
    addLamp(tileToWorld(34), tileToWorld(76), 'lamp');
    addLamp(tileToWorld(42), tileToWorld(76), 'lamp');
  }

  // 广场（晨星广场）
  fillG(30, 35, 17, 14, T.COBBLE);
  for (let x = 30; x <= 46; x++) {
    setG(x, 35, T.COBBLE_DARK);
    setG(x, 48, T.COBBLE_DARK);
  }
  for (let z = 35; z <= 48; z++) {
    setG(30, z, T.COBBLE_DARK);
    setG(46, z, T.COBBLE_DARK);
  }
  // 广场装饰石带
  for (let x = 32; x <= 44; x++) {
    if (getG(x, 38) === T.COBBLE) setG(x, 38, T.STONE_DARK);
    if (getG(x, 45) === T.COBBLE) setG(x, 45, T.STONE_DARK);
  }

  // 支路（石板 / 土路）
  fillG(22, 36, 8, 2, T.COBBLE); // 公会门前 → 广场
  fillG(29, 36, 2, 2, T.COBBLE_DARK);
  fillG(46, 33, 11, 3, T.COBBLE); // 广场 → 铁匠铺
  fillG(51, 49, 3, 11, T.STONE); // 广场 → 酒馆
  fillG(27, 49, 3, 11, T.STONE); // 广场 → 魔法塔
  fillG(24, 66, 14, 2, T.DIRT); // 药草园 → 南北主路
  fillG(62, 32, 3, 9, T.COBBLE); // 广场东 → 传送门
  fillG(83, 39, 3, 3, T.DIRT); // 主路 → 地牢入口
  fillG(18, 14, 20, 2, T.DIRT); // 遗迹 → 南北主路
  fillG(4, 41, 8, 3, T.DIRT); // 东西主路向西延伸

  // 花朵草地
  for (let z = 46; z < 80; z++) {
    for (let x = 4; x < 36; x++) {
      if (getG(x, z) === T.GRASS) {
        const h = hash2(x * 13, z * 7);
        if (h < 0.07) setG(x, z, T.FLOWERS);
        else if (h < 0.18) setG(x, z, T.GRASS_FLOWER);
        else if (h < 0.3) setG(x, z, T.GRASS_TUFT);
      }
    }
  }
  for (let z = 22; z < 80; z++) {
    for (let x = 40; x < 67; x++) {
      if (getG(x, z) === T.GRASS) {
        const h = hash2(x * 5, z * 11);
        if (h < 0.06) setG(x, z, T.FLOWERS);
        else if (h < 0.16) setG(x, z, T.GRASS_FLOWER);
        else if (h < 0.28) setG(x, z, T.GRASS_TUFT);
      }
    }
  }

  // ---------- 5. 西北遗迹 ----------
  for (let z = 6; z <= 21; z++) {
    for (let x = 5; x <= 22; x++) {
      const d = ((x - 14) / 7.5) ** 2 + ((z - 13.5) / 6.5) ** 2;
      if (d < 0.95 && hash2(x * 3, z * 9) < 0.9) setG(x, z, T.RUIN_FLOOR);
    }
  }
  fillG(18, 14, 4, 2, T.DIRT);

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

  // 冒险者公会
  addBuilding(18, 25, 12, 11, 'guild', '#3d568f', '#6c8cc8', '#273a63', '#8a8fa8', '#565b74', '#f0c75a');
  // 铁匠铺
  addBuilding(48, 24, 9, 9, 'smithy', '#7a4634', '#a8664c', '#4f2a1e', '#6e6470', '#48414f', '#ff9a4a');
  // 醉月鹿酒馆
  addBuilding(47, 51, 11, 9, 'tavern', '#8a5a2e', '#bd8646', '#5a381c', '#c9b78f', '#8f7f60', '#e2513f');
  // 星辉魔法塔
  addBuilding(24, 50, 6, 8, 'tower', '#4b3a8f', '#7f6ad0', '#2c2160', '#7d84a6', '#4d5370', '#7fe7ff');
  // 民居
  addBuilding(13, 44, 7, 7, 'house', '#6b3b5e', '#965a84', '#45243c', '#cbb994', '#93846a', '#8be88f');
  addBuilding(10, 26, 7, 7, 'house', '#3f6250', '#63907a', '#2a4436', '#cbb994', '#93846a', '#f0c75a');
  addBuilding(68, 34, 7, 6, 'house', '#3d4a7a', '#5f73ad', '#283254', '#cbb994', '#93846a', '#ff9a4a');
  addBuilding(62, 50, 7, 7, 'house', '#7a4634', '#a8664c', '#4f2a1e', '#cbb994', '#93846a', '#8be88f');
  addBuilding(60, 19, 7, 6, 'house', '#5f4a7a', '#8a72ad', '#3f3054', '#cbb994', '#93846a', '#f0c75a');
  addBuilding(9, 52, 6, 6, 'house', '#4a5a6b', '#6f8499', '#303c49', '#cbb994', '#93846a', '#ff9a4a');
  // 腐朽地牢入口（岩丘 + 石拱）
  addBuilding(81, 33, 7, 6, 'dungeon', '#4a4f66', '#6b7190', '#2d3145', '#565b74', '#33374a', '#a06bff');

  // 塔前符文圈
  for (let z = 58; z <= 59; z++) for (let x = 26; x <= 28; x++) setG(x, z, T.RUNE);
  // 传送门石台
  {
    const cx = 63, cz = 29;
    for (let z = 26; z <= 32; z++) {
      for (let x = 60; x <= 66; x++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d < 2.9) setG(x, z, d < 2.1 ? T.RUNE : T.STONE);
      }
    }
    markSolid(61, 27);
    markSolid(65, 27);
    markSolid(61, 31);
    markSolid(65, 31);
  }

  // ---------- 7. 集市摊位 ----------
  stalls.push(
    { tx: 31, tz: 35, color: '#c94a4a', colorDark: '#8c2f2f' },
    { tx: 43, tz: 35, color: '#3f68b8', colorDark: '#28437a' },
    { tx: 43, tz: 46, color: '#4a8f52', colorDark: '#2f5d36' },
    { tx: 31, tz: 46, color: '#c99a3f', colorDark: '#8c6a26' }
  );
  for (const s of stalls) markSolid(s.tx, s.tz, 3, 2);

  // ---------- 8. 道具与地标 ----------
  const addProp = (kind: WorldProp['kind'], tx: number, tz: number, extra: Partial<WorldProp> = {}): void => {
    props.push({ kind, x: tileToWorld(tx), y: tileToWorld(tz) + TILE / 2, ...extra });
  };
  // 广场喷泉（3x3 石台）
  props.push({ kind: 'fountain', x: tileToWorld(38), y: tileToWorld(42), w: 48, h: 48 });
  markSolid(37, 41, 3, 3);
  // 委托告示板
  props.push({ kind: 'board', x: tileToWorld(33), y: tileToWorld(40) });
  markSolid(33, 40);
  // 水井（镇西草地）
  props.push({ kind: 'well', x: tileToWorld(27), y: tileToWorld(44) });
  markSolid(27, 44);
  // 铁匠铺铁砧
  props.push({ kind: 'anvil', x: tileToWorld(49.5), y: tileToWorld(34.6) });
  // 酒馆门口木桶与长凳
  addProp('barrel', 49, 60, { variant: 0 });
  addProp('barrel', 50, 60.4, { variant: 1 });
  addProp('crate', 57, 60, { variant: 0 });
  addProp('crate', 58, 60.3, { variant: 1 });
  addProp('barrel', 56, 50.7, { variant: 0 });
  // 市场货箱
  addProp('crate', 34, 35.6, { variant: 0 });
  addProp('crate', 42, 35.7, { variant: 1 });
  addProp('barrel', 42, 48.2, { variant: 0 });
  addProp('barrel', 34.6, 48.3, { variant: 1 });
  // 公会门前木箱
  addProp('crate', 20, 36.4, { variant: 0 });
  // 遗迹断柱
  const pillarTiles: [number, number][] = [
    [9, 9], [12, 8], [16, 9], [19, 10], [8, 13], [11, 16], [17, 17], [20, 14], [13, 18], [18, 6],
  ];
  for (const [tx, tz] of pillarTiles) {
    props.push({ kind: 'pillar', x: tileToWorld(tx), y: tileToWorld(tz) + 6, variant: Math.floor(hash2(tx, tz) * 3) });
    markSolid(tx, tz);
  }
  // 古代石碑
  props.push({ kind: 'grave', x: tileToWorld(14), y: tileToWorld(13) + 6, variant: 2 });
  markSolid(14, 13);
  // 农田外围栅栏（药草园 x13..23 z62..72，东侧留门 z66..67）
  {
    const fence = (tx: number, tz: number): void => {
      props.push({ kind: 'fence', x: tileToWorld(tx), y: tileToWorld(tz), variant: Math.round(hash2(tx, tz) * 2) });
      markSolid(tx, tz);
    };
    for (let x = 13; x <= 23; x++) {
      fence(x, 62);
      if (x < 18 || x > 19) fence(x, 72);
      else {
        // 南侧留个装饰门柱
        if (x === 18) props.push({ kind: 'fence', x: tileToWorld(x), y: tileToWorld(72), variant: 2 });
      }
    }
    for (let z = 63; z <= 71; z++) {
      fence(13, z);
      if (z < 66 || z > 67) fence(23, z);
    }
    // 园内药草田
    for (let z = 63; z <= 71; z++) {
      for (let x = 14; x <= 22; x++) {
        if (z === 64 || z === 66 || z === 68 || z === 70) {
          setG(x, z, x >= 15 && x <= 21 ? T.HERB_CROP : T.HERB_SOIL);
        } else {
          setG(x, z, T.DIRT_DARK);
        }
      }
    }
  }
  // 路牌
  addProp('sign', 40, 40.4, { variant: 0 });
  addProp('sign', 36, 47.2, { variant: 1 });
  addProp('sign', 66, 40.4, { variant: 2 });
  addProp('sign', 40, 70.6, { variant: 3 });

  // ---------- 9. 树木 ----------
  const isTreeAllowed = (tx: number, tz: number): boolean => {
    const g = getG(tx, tz);
    if (!(g === T.GRASS || g === T.FOREST || g === T.GRASS_TUFT || g === T.GRASS_FLOWER || g === T.FLOWERS)) return false;
    if (solid[tz * NS + tx] === 1) return false;
    // 药草园周边 / 广场周边 / 废墟核心 / 传送门 / 地牢门前留空
    if (tx >= 11 && tx <= 25 && tz >= 60 && tz <= 74) return false;
    if (tx >= 28 && tx <= 49 && tz >= 33 && tz <= 50) return false;
    if (tx >= 6 && tx <= 22 && tz >= 6 && tz <= 21) return false;
    if (tx >= 58 && tx <= 68 && tz >= 24 && tz <= 34) return false;
    if (tx >= 79 && tx <= 93 && tz >= 28 && tz <= 46) return false;
    if (tx >= 35 && tx <= 43 && tz >= 73 && tz <= 90) return false;
    return true;
  };
  const addTree = (tx: number, tz: number): void => {
    const r = 6 + Math.floor(hash2(tx * 7, tz * 13) * 4);
    props.push({ kind: 'tree', x: tileToWorld(tx) + Math.round((hash2(tx, tz) - 0.5) * 6), y: tileToWorld(tz) + 4, r });
    markSolid(tx, tz);
  };
  // 东部森林
  for (let z = 5; z < 80; z++) {
    for (let x = 67; x < NS - 3; x++) {
      if (hash2(x * 11, z * 17) < 0.2 && isTreeAllowed(x, z)) addTree(x, z);
    }
  }
  // 北部与西部疏林
  for (let z = 5; z < 80; z++) {
    for (let x = 4; x < 67; x++) {
      const h = hash2(x * 19, z * 23);
      const north = z < 22 && x >= 22 && x < 67;
      const west = x < 9 && z >= 22 && z < 80;
      const townEdge = (x < 12 || x > 59 || z < 19 || (z > 50 && z < 62)) && x >= 4;
      const p = north ? 0.14 : west ? 0.13 : townEdge ? 0.055 : 0;
      if (h < p && isTreeAllowed(x, z)) addTree(x, z);
    }
  }
  // 清理：若树占用了怪物出生点，则移除
  const clearAround = (tx: number, tz: number, rad: number): void => {
    props.forEach((p) => {
      if (p.kind !== 'tree') return;
      const ptx = Math.floor(p.x / TILE);
      const ptz = Math.floor(p.y / TILE);
      if (Math.hypot(ptx - tx, ptz - tz) <= rad && solid[ptz * NS + ptx] === 1) {
        // 清理标记由后续统一处理（见下方 spawn 位置调整）
      }
    });
  };
  void clearAround;

  // ---------- 10. 魔法灯（夜晚发光） ----------
  const lampTile = (tx: number, tz: number, kind: Lamp['kind'] = 'lamp'): void => {
    addLamp(tileToWorld(tx), tileToWorld(tz) - 6, kind);
  };
  // 广场
  for (const [x, z] of [[31, 37], [45, 37], [31, 47], [45, 47], [38, 38], [38, 46], [34, 41], [42, 41]] as [number, number][]) {
    lampTile(x, z);
  }
  // 街道
  for (const x of [12, 20, 28, 34, 44, 58, 68, 74, 80]) lampTile(x, 44);
  for (const z of [8, 16, 24, 32, 44, 52, 60, 70, 76]) lampTile(40, z);
  // 地标门前
  for (const [x, z] of [[21, 37], [28, 37], [50, 35], [55, 35], [50, 60], [56, 60], [25, 59], [30, 60], [11, 43], [19, 43], [15, 33], [22, 34], [67, 40], [72, 39], [61, 56], [70, 56], [66, 18], [59, 19], [8, 51], [16, 49]] as [number, number][]) {
    lampTile(x, z);
  }
  // 传送门：魔法蓝灯 + 石柱
  addLamp(tileToWorld(62), tileToWorld(28), 'magic', [120, 225, 255], 44, 1);
  addLamp(tileToWorld(64), tileToWorld(30), 'magic', [255, 122, 217], 38, 0.9);
  for (const [x, z] of [[61, 27], [65, 27], [61, 31], [65, 31]] as [number, number][]) {
    props.push({ kind: 'pillar', x: tileToWorld(x), y: tileToWorld(z) + 6, variant: 3 });
  }
  // 地牢火把 + 拱门幽光
  addLamp(tileToWorld(82), tileToWorld(38.4), 'torch', [255, 150, 86], 52, 1.05);
  addLamp(tileToWorld(86), tileToWorld(38.4), 'torch', [255, 150, 86], 52, 1.05);
  addLamp(tileToWorld(84), tileToWorld(37), 'magic', [170, 120, 255], 46, 0.8);
  // 遗迹魔法火盆
  addLamp(tileToWorld(11), tileToWorld(14), 'magic', [140, 220, 255], 30, 0.8);
  addLamp(tileToWorld(17), tileToWorld(13), 'magic', [200, 140, 255], 30, 0.8);
  // 塔顶魔光
  const towerCx = tileToWorld(27) - 8;
  const towerCy = 50 * TILE - 46;
  addLamp(towerCx, towerCy, 'magic', [150, 200, 255], 52, 0.9);

  // 地块上会被道具占用的草坪，统一成可读的装饰地块

  // ---------- 11. 交互物件 ----------
  addObj('fountain', 38, 42, 40, '晨星喷泉');
  addObj('board', 33, 40, 24, '委托告示板');
  addObj('guild_door', 23.2, 37.4, 20, '冒险者公会');
  addObj('anvil', 49.5, 34.9, 22, '铁匠铺熔炉');
  addObj('tavern_door', 52, 60.6, 20, '醉月鹿酒馆');
  addObj('tower_door', 26.6, 58.6, 20, '星辉魔法塔');
  addObj('portal', 63, 30.2, 30, '星界传送门');
  addObj('dungeon', 84, 39.9, 26, '腐朽地牢入口');
  addObj('stele', 14, 14.4, 24, '古代石碑');
  addObj('pond', 60, 67.2, 26, '月影池塘');
  addObj('edge_rift_w', 3.9, 46, 26, '世界边缘裂隙');
  addObj('edge_rift_n', 38, 5.2, 26, '世界边缘裂隙');
  addObj('herb_garden', 19, 66, 44, '药草园');
  // 可采集月光草
  const herbSpots: [number, number][] = [[16, 64], [19, 66], [17, 68]];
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
    { id: 'mira', name: '接待员·米拉', sprite: 'mira', portrait: 8, tx: 26, tz: 38, wander: false, range: 0, speed: 0 },
    { id: 'roland', name: '卫兵·罗兰', sprite: 'guard', portrait: 2, tx: 35, tz: 37, wander: false, range: 0, speed: 0 },
    { id: 'balo', name: '行商·巴洛', sprite: 'balo', portrait: 9, tx: 33.4, tz: 38.4, wander: false, range: 0, speed: 0 },
    { id: 'geln', name: '铁匠·格伦', sprite: 'villager', portrait: 1, tx: 52.4, tz: 34.6, wander: false, range: 0, speed: 0 },
    { id: 'rosa', name: '老板娘·罗莎', sprite: 'innkeeper', portrait: 5, tx: 55.4, tz: 60.6, wander: false, range: 0, speed: 0 },
    { id: 'luna', name: '学徒法师·露娜', sprite: 'mage', portrait: 4, tx: 30, tz: 60.6, wander: false, range: 0, speed: 0 },
    { id: 'vera', name: '草药师·薇拉', sprite: 'villager', portrait: 1, tx: 25.6, tz: 68.6, wander: false, range: 0, speed: 0 },
    { id: 'aila', name: '觉醒者·艾拉', sprite: 'awakened', portrait: 6, tx: 15.5, tz: 17.2, wander: false, range: 0, speed: 0 },
    { id: 'ranger', name: '巡林客·芬', sprite: 'guard', portrait: 2, tx: 78, tz: 40, wander: false, range: 0, speed: 0 },
    { id: 'tom', name: '镇民·托姆', sprite: 'villager', portrait: 1, tx: 40.5, tz: 39.5, wander: true, range: 52, speed: 18 },
    { id: 'lily', name: '杂货商·莉莉', sprite: 'lily', portrait: 10, tx: 41, tz: 46.8, wander: true, range: 44, speed: 17 },
    { id: 'pip', name: '酒客·老皮', sprite: 'innkeeper', portrait: 5, tx: 48.5, tz: 61.8, wander: true, range: 40, speed: 16 },
    { id: 'nico', name: '采药少女·妮可', sprite: 'villager', portrait: 1, tx: 20.5, tz: 70.5, wander: true, range: 28, speed: 16 },
    { id: 'bain', name: '守卫·贝恩', sprite: 'guard', portrait: 2, tx: 39, tz: 23, wander: true, range: 46, speed: 19 },
  ];

  const monsterSpawns: MonsterSpawn[] = [
    // 史莱姆：池塘与森林外围
    { kind: 'slime', tx: 55, tz: 66 },
    { kind: 'slime', tx: 64, tz: 66 },
    { kind: 'slime', tx: 69, tz: 70 },
    { kind: 'slime', tx: 72, tz: 75 },
    { kind: 'slime', tx: 75, tz: 63 },
    { kind: 'slime', tx: 72, tz: 56 },
    { kind: 'slime', tx: 71, tz: 49 },
    { kind: 'slime', tx: 76, tz: 45.5 },
    { kind: 'slime', tx: 66, tz: 59 },
    // 哥布林：遗迹外围与地牢附近
    { kind: 'goblin', tx: 12, tz: 21 },
    { kind: 'goblin', tx: 19, tz: 21 },
    { kind: 'goblin', tx: 22, tz: 17 },
    { kind: 'goblin', tx: 79, tz: 44 },
    { kind: 'goblin', tx: 86, tz: 41 },
    { kind: 'goblin', tx: 77, tz: 36 },
    { kind: 'goblin', tx: 75, tz: 32 },
    { kind: 'goblin', tx: 83, tz: 46 },
  ];

  // 地牢入口前方清空树木（让石拱门在夜景里清晰可读）
  for (let i = props.length - 1; i >= 0; i--) {
    const p = props[i]!;
    if (p.kind !== 'tree') continue;
    const ptx = Math.floor(p.x / TILE);
    const ptz = Math.floor(p.y / TILE);
    if (ptx >= 78 && ptx <= 91 && ptz >= 30 && ptz <= 47) {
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

  // ---------- 13. 静态世界 HD 分块预渲染（3× 缓冲，按需渲染 + LRU 缓存） ----------
  // 单张 4608×4608 世界画布会在移动端爆内存；改为 16×16 瓦片分块（768×768 HD 缓冲，最多缓存 12 块）。
  const CHUNK_TILES = 16;
  const CHUNK_PX = CHUNK_TILES * TILE;
  const CHUNK_HD = 3;
  const WORLD_CHUNKS = Math.ceil(NS / CHUNK_TILES);
  const MAX_CHUNK_CACHE = 12;
  const chunkCache = new Map<string, HTMLCanvasElement>();
  const tileSrcPx = Math.max(1, Math.round((tileset.naturalWidth || 128) / 8));
  const envHd = env?.hdScale ?? 3;

  // AI 环境美术只替换外观：按原建筑顺序把 house 序号映射到 env.houses（占地/门位/碰撞不变）
  const houseIndexByBuilding = new Map<Building, number>();
  let houseCounter = 0;
  for (const b of buildings) if (b.kind === 'house') houseIndexByBuilding.set(b, houseCounter++);

  // 所有静态对象：带世界坐标包围盒，供分块裁剪；按脚底 y 排序保证遮挡
  type DrawJob = { x0: number; x1: number; y0: number; y1: number; y: number; draw: (c: CanvasRenderingContext2D) => void };
  const jobs: DrawJob[] = [];
  for (const b of buildings) {
    const x = b.tx * TILE, y = b.tz * TILE;
    const aiSprite = b.kind === 'house'
      ? env?.houses?.[(houseIndexByBuilding.get(b) ?? 0) % Math.max(1, env.houses.length)]
      : env?.buildings?.[b.kind];
    const sw = aiSprite && aiSprite.img.naturalWidth ? aiSprite.img.naturalWidth / envHd : b.tw * TILE;
    const sh = aiSprite && aiSprite.img.naturalHeight ? aiSprite.img.naturalHeight / envHd : b.th * TILE + 40;
    const ax = x + (aiSprite?.ox ?? 0), ay = y + (aiSprite?.oy ?? 0);
    jobs.push({
      x0: Math.min(x, ax), x1: Math.max(x + b.tw * TILE, ax + sw),
      y0: Math.min(y, ay), y1: Math.max(y + b.th * TILE, ay + sh),
      y: (b.tz + b.th) * TILE,
      draw: (c) => drawBuilding(c, b, env, houseIndexByBuilding.get(b) ?? 0),
    });
  }
  stalls.forEach((s, si) => {
    const sp = env?.stalls?.[si];
    const spr = sp?.img;
    const x = s.tx * TILE, y = s.tz * TILE;
    const sw = spr && spr.naturalWidth ? spr.naturalWidth / envHd : 48;
    const sh = spr && spr.naturalHeight ? spr.naturalHeight / envHd : 40;
    jobs.push({
      x0: x + (sp?.ox ?? 0), x1: x + (sp?.ox ?? 0) + sw,
      y0: y + (sp?.oy ?? 0), y1: y + (sp?.oy ?? 0) + sh,
      y: (s.tz + 2) * TILE,
      draw: (c) => drawStall(c, s, sp),
    });
  });
  for (const p of props) {
    const aiList = env?.props?.[p.kind];
    const spr = aiList?.length ? aiList[Math.abs(envPropVariant(p)) % aiList.length] : null;
    const sw = spr?.img?.naturalWidth ? spr.img.naturalWidth / envHd : 72;
    const sh = spr?.img?.naturalHeight ? spr.img.naturalHeight / envHd : 72;
    jobs.push({
      x0: p.x + (spr?.ox ?? 0) - 8, x1: p.x + (spr?.ox ?? 0) + sw + 8,
      y0: p.y + (spr?.oy ?? 0) - 12, y1: p.y + (spr?.oy ?? 0) + sh + 12,
      y: p.y,
      draw: (c) => drawProp(c, p, env),
    });
  }
  // 灯杆（静态部分，光晕由动态渲染叠加）
  for (const l of lamps) {
    if (l.kind !== 'lamp') continue;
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
    const px = tileToWorld(63);
    const py = tileToWorld(29);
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
  jobs.sort((a, b) => a.y - b.y);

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
        let tt = t;
        if (t === T.GRASS) {
          const h = hash2(tx * 29, tz * 31);
          if (h < 0.12) tt = T.GRASS_TUFT;
          else if (h < 0.17) tt = T.GRASS_FLOWER;
        } else if (t === T.COBBLE) {
          if (hash2(tx * 7, tz * 19) < 0.24) tt = T.COBBLE_DARK;
        } else if (t === T.DIRT) {
          if (hash2(tx * 17, tz * 3) < 0.2) tt = T.DIRT_DARK;
        } else if (t === T.WATER_DEEP) {
          if (hash2(tx * 5, tz * 13) < 0.2) tt = T.WATER;
        }
        const sx = (tt % 8) * tileSrcPx;
        const sy = Math.floor(tt / 8) * tileSrcPx;
        c.drawImage(tileset, sx, sy, tileSrcPx, tileSrcPx, tx * TILE, tz * TILE, TILE, TILE);
      }
    }
    // 水岸白边 + 未加载格子的故障像素 + 符文微光
    for (let tz = tz0; tz < tz1; tz++) {
      for (let tx = tx0; tx < tx1; tx++) {
        const t = ground[tz * NS + tx]!;
        const px = tx * TILE;
        const py = tz * TILE;
        if (t === T.WATER || t === T.WATER_DEEP) {
          const up = tz > 0 ? ground[(tz - 1) * NS + tx]! : t;
          if (up !== T.WATER && up !== T.WATER_DEEP && up !== T.BRIDGE) {
            c.fillStyle = 'rgba(160,220,255,0.45)';
            c.fillRect(px, py, TILE, 1);
          }
        } else if (t === T.RUNE) {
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
    // 广场中央十字纹饰（外圈）——只落在包含它的分块里
    if (wx <= 616 + 96 && wx + CHUNK_PX >= 616 - 96 && wy <= 680 + 96 && wy + CHUNK_PX >= 680 - 96) {
      c.strokeStyle = 'rgba(127,231,255,0.18)';
      c.lineWidth = 2;
      c.strokeRect(616 - 92, 680 - 92, 184, 184);
      c.strokeStyle = 'rgba(240,199,90,0.2)';
      c.strokeRect(616 - 76, 680 - 76, 152, 152);
    }
    // 建筑 / 摊位 / 道具 / 灯杆 / 传送门（按 y 排序；只画与本块相交的）
    for (const j of jobs) {
      if (j.x1 < wx || j.x0 > wx + CHUNK_PX || j.y1 < wy || j.y0 > wy + CHUNK_PX) continue;
      j.draw(c);
    }
    c.restore();
    c.setTransform(1, 0, 0, 1, 0, 0);
    return cvs;
  };

  const drawStatic = (ctx: CanvasRenderingContext2D, camX: number, camY: number): void => {
    const cx0 = Math.max(0, Math.floor(camX / CHUNK_PX));
    const cx1 = Math.min(WORLD_CHUNKS - 1, Math.floor((camX + W - 1) / CHUNK_PX));
    const cz0 = Math.max(0, Math.floor(camY / CHUNK_PX));
    const cz1 = Math.min(WORLD_CHUNKS - 1, Math.floor((camY + H - 1) / CHUNK_PX));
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
        ctx.drawImage(cv, 0, 0, cv.width, cv.height, cx * CHUNK_PX - camX, cz * CHUNK_PX - camY, CHUNK_PX, CHUNK_PX);
      }
    }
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
  for (const b of buildings) {
    mctx.fillStyle = b.kind === 'dungeon' ? '#b79cff' : b.roof;
    mctx.fillRect(b.tx, b.tz, b.tw, b.th);
    mctx.fillStyle = b.roofLight;
    mctx.fillRect(b.tx, b.tz, b.tw, 1);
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
  const playerSpawn = { x: tileToWorld(38), y: tileToWorld(45) };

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
    miniCanvas,
    portal: { x: tileToWorld(63), y: tileToWorld(29) },
    tower: { x: towerCx, y: 50 * TILE - 34 },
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
  ctx.drawImage(s.img, 0, 0, sw, sh, Math.round(x + s.ox), Math.round(y + s.oy), w, h);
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
