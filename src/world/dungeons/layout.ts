// 腐朽地牢内部：小型独立区域（入口大厅 → 囚牢回廊 → 王座石室），全部运行时程序化像素绘制
import { TILE } from '../../data';
import type { Lamp, MonsterKind } from '../../data';
import { tileCollision } from '../collision/tiles';
import { readonlyRecords } from '../generation/records';

export interface DungeonSpawn {
  kind: MonsterKind;
  x: number;
  y: number;
  name?: string;
  hp?: number;
  dmg?: number;
  speed?: number;
  exp?: number;
  ink?: number;
}

export interface DungeonRoomRect {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DungeonData {
  width: number;
  height: number;
  staticCanvas: HTMLCanvasElement;
  lamps: readonly Lamp[];
  spawn: { x: number; y: number };
  exit: { x: number; y: number };
  bossSpawn: { x: number; y: number };
  rooms: readonly DungeonRoomRect[];
  monsterSpawns: readonly DungeonSpawn[];
  isSolidAt: (px: number, py: number) => boolean;
  circleBlocked: (cx: number, cy: number, r: number) => boolean;
  moveWithCollision: (e: { x: number; y: number }, dx: number, dy: number, r: number) => void;
  roomAt: (x: number, y: number) => string;
}

const GW = 32;
const GH = 20;

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileCenter(tx: number, tz: number): { x: number; y: number } {
  return { x: tx * TILE + TILE / 2, y: tz * TILE + TILE / 2 };
}

function dungeonLayout() {
  const WIDTH = GW * TILE;
  const HEIGHT = GH * TILE;
  const solid = new Uint8Array(GW * GH).fill(1);
  const carve = (x0: number, z0: number, w: number, h: number): void => {
    for (let z = z0; z < z0 + h; z++) {
      for (let x = x0; x < x0 + w; x++) {
        if (x >= 0 && z >= 0 && x < GW && z < GH) solid[z * GW + x] = 0;
      }
    }
  };
  // 三个石室 + 两段石廊
  carve(2, 6, 9, 9); // 入口大厅
  carve(10, 9, 4, 3); // 石廊 A→B
  carve(13, 3, 9, 15); // 囚牢回廊
  carve(21, 9, 4, 3); // 石廊 B→C
  carve(24, 2, 7, 17); // 王座石室

  const rooms: DungeonRoomRect[] = [
    { name: '入口大厅', x: 2 * TILE, y: 6 * TILE, w: 9 * TILE, h: 9 * TILE },
    { name: '囚牢回廊', x: 13 * TILE, y: 3 * TILE, w: 9 * TILE, h: 15 * TILE },
    { name: '王座石室', x: 24 * TILE, y: 2 * TILE, w: 7 * TILE, h: 17 * TILE },
  ];

  const spawn = tileCenter(5.2, 10);
  const exit = tileCenter(3.1, 10);
  const bossSpawn = tileCenter(27.9, 10);

  const monsterSpawns: DungeonSpawn[] = [
    { kind: 'slime', ...tileCenter(8, 7.6), name: '地牢史莱姆', hp: 20, dmg: 7, speed: 30, exp: 13, ink: 1 },
    {
      kind: 'slime',
      ...tileCenter(7.4, 12.2),
      name: '地牢史莱姆',
      hp: 20,
      dmg: 7,
      speed: 30,
      exp: 13,
      ink: 1,
    },
    {
      kind: 'goblin',
      ...tileCenter(9.2, 10.2),
      name: '哥布林斥候',
      hp: 24,
      dmg: 8,
      speed: 40,
      exp: 17,
      ink: 2,
    },
    {
      kind: 'goblin',
      ...tileCenter(15.2, 5.6),
      name: '哥布林守卫',
      hp: 26,
      dmg: 9,
      speed: 41,
      exp: 18,
      ink: 2,
    },
    {
      kind: 'goblin',
      ...tileCenter(19.6, 6.6),
      name: '哥布林守卫',
      hp: 26,
      dmg: 9,
      speed: 41,
      exp: 18,
      ink: 2,
    },
    {
      kind: 'goblin',
      ...tileCenter(16.8, 13.8),
      name: '哥布林守卫',
      hp: 26,
      dmg: 9,
      speed: 41,
      exp: 18,
      ink: 2,
    },
    {
      kind: 'goblin',
      ...tileCenter(20.2, 13.4),
      name: '哥布林守卫',
      hp: 26,
      dmg: 9,
      speed: 41,
      exp: 18,
      ink: 2,
    },
  ];

  const { isSolidAt, circleBlocked, moveWithCollision } = tileCollision(solid, WIDTH, HEIGHT);
  const roomAt = (x: number, y: number): string => {
    for (const rm of rooms) {
      if (x >= rm.x && x <= rm.x + rm.w && y >= rm.y && y <= rm.y + rm.h) return rm.name;
    }
    return '石廊';
  };

  const query = {
    width: WIDTH,
    height: HEIGHT,
    spawn,
    exit,
    bossSpawn,
    rooms,
    monsterSpawns,
    isSolidAt,
    circleBlocked,
    roomAt,
  };
  return { query, solid, moveWithCollision };
}

export type DungeonQuery = ReturnType<typeof createDungeonQuery>;

export function createDungeonQuery() {
  const { query } = dungeonLayout();
  return Object.freeze({
    ...query,
    spawn: Object.freeze(query.spawn),
    exit: Object.freeze(query.exit),
    bossSpawn: Object.freeze(query.bossSpawn),
    rooms: readonlyRecords(query.rooms),
    monsterSpawns: readonlyRecords(query.monsterSpawns),
  });
}

export function createDungeon(): DungeonData {
  const { query, solid, moveWithCollision } = dungeonLayout();
  const { width: WIDTH, height: HEIGHT, bossSpawn, exit } = query;
  const lamps: Lamp[] = [];

  // ---------- 预渲染 ----------
  const staticCanvas = document.createElement('canvas');
  staticCanvas.width = WIDTH;
  staticCanvas.height = HEIGHT;
  const ctx = staticCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const openAt = (x: number, z: number): boolean =>
    x >= 0 && z >= 0 && x < GW && z < GH && solid[z * GW + x] === 0;
  const nearOpen = (x: number, z: number): boolean => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (openAt(x + dx, z + dz)) return true;
    return false;
  };

  // 石块底
  ctx.fillStyle = '#070812';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 地面
  for (let z = 0; z < GH; z++) {
    for (let x = 0; x < GW; x++) {
      if (!openAt(x, z)) continue;
      const px = x * TILE;
      const py = z * TILE;
      const h = hash(x * 3 + 1, z * 5 + 2);
      ctx.fillStyle = h < 0.33 ? '#2a2c44' : h < 0.66 ? '#272940' : '#2e3049';
      ctx.fillRect(px, py, TILE, TILE);
      // 石板缝
      ctx.fillStyle = 'rgba(12,13,26,0.7)';
      ctx.fillRect(px, py + TILE - 1, TILE, 1);
      ctx.fillRect(px + TILE - 1, py, 1, TILE);
      ctx.fillStyle = 'rgba(90,96,140,0.22)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, 1);
      // 裂纹 / 青苔
      if (h < 0.14) {
        ctx.fillStyle = '#1c1d32';
        ctx.fillRect(px + 3, py + 5, 8, 1);
        ctx.fillRect(px + 7, py + 6, 1, 5);
        ctx.fillRect(px + 8, py + 10, 4, 1);
      } else if (h > 0.86) {
        ctx.fillStyle = '#355746';
        ctx.fillRect(px + 4, py + 10, 7, 2);
        ctx.fillRect(px + 6, py + 9, 3, 1);
      }
    }
  }

  // 王座石室中央符文圈
  {
    const cx = bossSpawn.x;
    const cy = bossSpawn.y;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const r = 54;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(160,107,255,0.75)' : 'rgba(127,231,255,0.6)';
      ctx.fillRect(Math.round(cx + Math.cos(a) * r) - 2, Math.round(cy + Math.sin(a) * r * 0.8) - 2, 4, 4);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.26;
      const r = 34;
      ctx.fillStyle = 'rgba(200,140,255,0.5)';
      ctx.fillRect(Math.round(cx + Math.cos(a) * r) - 1, Math.round(cy + Math.sin(a) * r * 0.8) - 1, 2, 2);
    }
    // 王座台阶
    ctx.fillStyle = '#3a3550';
    ctx.fillRect(WIDTH - 26, cy - 36, 22, 72);
    ctx.fillStyle = '#4a4466';
    ctx.fillRect(WIDTH - 24, cy - 32, 16, 64);
    ctx.fillStyle = '#6a6490';
    ctx.fillRect(WIDTH - 22, cy - 28, 4, 56);
  }

  // 墙体
  for (let z = 0; z < GH; z++) {
    for (let x = 0; x < GW; x++) {
      if (openAt(x, z) || !nearOpen(x, z)) continue;
      const px = x * TILE;
      const py = z * TILE;
      const h = hash(x * 7 + 3, z * 11 + 5);
      ctx.fillStyle = h < 0.5 ? '#1c1e36' : '#20223c';
      ctx.fillRect(px, py, TILE, TILE);
      // 砖缝
      ctx.fillStyle = '#121322';
      ctx.fillRect(px, py + 7, TILE, 1);
      ctx.fillRect(px + (z % 2) * 8, py, 1, 7);
      ctx.fillRect(px + 8 - (z % 2) * 8, py + 8, 1, 8);
      ctx.fillStyle = 'rgba(95,102,150,0.3)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, 1);
      // 迎向地面的亮边
      if (openAt(x, z + 1)) {
        ctx.fillStyle = '#4a4f7a';
        ctx.fillRect(px, py + TILE - 3, TILE, 2);
        ctx.fillStyle = '#2a2d4c';
        ctx.fillRect(px, py + TILE - 1, TILE, 1);
      }
      if (openAt(x, z - 1)) {
        ctx.fillStyle = 'rgba(70,76,120,0.5)';
        ctx.fillRect(px, py, TILE, 2);
      }
      if (openAt(x - 1, z)) {
        ctx.fillStyle = 'rgba(70,76,120,0.45)';
        ctx.fillRect(px, py, 2, TILE);
      }
      if (openAt(x + 1, z)) {
        ctx.fillStyle = 'rgba(12,13,26,0.6)';
        ctx.fillRect(px + TILE - 2, py, 2, TILE);
      }
    }
  }

  // 深处岩壁噪点
  for (let i = 0; i < 240; i++) {
    const tx = Math.floor(hash(i, 11) * GW);
    const tz = Math.floor(hash(i * 3, 29) * GH);
    if (openAt(tx, tz) || nearOpen(tx, tz)) continue;
    ctx.fillStyle = i % 3 === 0 ? '#121327' : '#0c0d1a';
    ctx.fillRect(tx * TILE + Math.floor(hash(i, 7) * 12), tz * TILE + Math.floor(hash(i, 17) * 12), 3, 2);
  }

  // 入口石阶（出口）
  {
    const ex = exit.x - 10;
    const ey = exit.y - 9;
    ctx.fillStyle = '#141522';
    ctx.fillRect(ex - 4, ey - 4, 28, 26);
    ctx.fillStyle = '#3a3f66';
    ctx.fillRect(ex, ey, 20, 5);
    ctx.fillStyle = '#2c3052';
    ctx.fillRect(ex, ey + 5, 20, 5);
    ctx.fillStyle = '#22264a';
    ctx.fillRect(ex, ey + 10, 20, 5);
    ctx.fillStyle = '#4a5080';
    ctx.fillRect(ex, ey, 20, 1);
    ctx.fillRect(ex, ey + 5, 20, 1);
    ctx.fillRect(ex, ey + 10, 20, 1);
    // 向上的淡光
    ctx.fillStyle = 'rgba(127,231,255,0.25)';
    ctx.fillRect(ex + 2, ey - 2, 16, 2);
  }

  // 入口石拱（房间 C 门前）
  {
    const gx = 24 * TILE;
    const gy = 8 * TILE;
    ctx.fillStyle = '#161830';
    ctx.fillRect(gx, gy - 4, 10, 16);
    ctx.fillRect(gx, gy + 3 * TILE + 12, 10, 16);
    ctx.fillStyle = '#8088ab';
    ctx.fillRect(gx + 1, gy - 2, 8, 12);
    ctx.fillRect(gx + 1, gy + 3 * TILE + 14, 8, 12);
    ctx.fillStyle = '#a06bff';
    ctx.fillRect(gx + 3, gy + 2, 4, 3);
    ctx.fillRect(gx + 3, gy + 3 * TILE + 18, 4, 3);
  }

  // 铁链 / 骸骨 / 囚笼装饰
  const chains: [number, number][] = [
    [13.4, 4.2],
    [13.4, 16.6],
    [21.6, 4.2],
    [21.6, 16.6],
    [24.4, 3.0],
    [24.4, 17.8],
  ];
  for (const [tx, tz] of chains) {
    const x = tx * TILE;
    const y = tz * TILE;
    ctx.fillStyle = '#5a5f7e';
    for (let i = 0; i < 5; i++) ctx.fillRect(x + (i % 2), y + i * 5, 3, 3);
    ctx.fillStyle = '#8a90b0';
    ctx.fillRect(x, y, 2, 2);
  }
  // 石柱（囚牢回廊四角）
  for (const [tx, tz] of [
    [14, 4],
    [20, 4],
    [14, 15],
    [20, 15],
    [13, 10],
    [21, 10],
  ] as [number, number][]) {
    const x = tx * TILE + 8;
    const y = tz * TILE + 12;
    ctx.fillStyle = 'rgba(4,6,16,0.45)';
    ctx.fillRect(x - 9, y, 18, 5);
    ctx.fillStyle = '#3a3550';
    ctx.fillRect(x - 8, y - 5, 16, 5);
    ctx.fillStyle = '#5c567e';
    ctx.fillRect(x - 6, y - 28, 12, 24);
    ctx.fillStyle = '#8a84b0';
    ctx.fillRect(x - 6, y - 28, 4, 24);
    ctx.fillStyle = '#4a4568';
    ctx.fillRect(x + 4, y - 28, 2, 24);
    ctx.fillStyle = '#6a6490';
    ctx.fillRect(x - 8, y - 32, 16, 5);
    ctx.fillStyle = '#3f6250';
    ctx.fillRect(x - 6, y - 10, 5, 3);
  }
  // 骸骨与瓦罐
  for (const [tx, tz] of [
    [10.6, 8.2],
    [22.4, 12.0],
    [25.0, 5.0],
    [29.6, 15.6],
    [16.5, 16.4],
    [7.0, 13.8],
  ] as [number, number][]) {
    const x = tx * TILE;
    const y = tz * TILE;
    ctx.fillStyle = '#cfc9b8';
    ctx.fillRect(x, y, 7, 5);
    ctx.fillRect(x + 2, y + 5, 2, 3);
    ctx.fillStyle = '#161830';
    ctx.fillRect(x + 1, y + 2, 2, 2);
    ctx.fillRect(x + 4, y + 2, 2, 2);
    ctx.fillStyle = '#6b4a2c';
    ctx.fillRect(x + 12, y + 1, 7, 8);
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(x + 12, y + 1, 7, 2);
  }

  // 火把（静态壁挂 + 动态光晕）
  const torches: [number, number, number][] = [
    [2 * TILE + 7, 7.4 * TILE, 60],
    [2 * TILE + 7, 13.0 * TILE, 60],
    [10.2 * TILE, 8.5 * TILE, 54],
    [13.6 * TILE, 3.5 * TILE, 62],
    [21.6 * TILE, 3.5 * TILE, 62],
    [13.6 * TILE, 17.2 * TILE, 62],
    [21.6 * TILE, 17.2 * TILE, 62],
    [24.5 * TILE, 2.8 * TILE, 66],
    [24.5 * TILE, 17.6 * TILE, 66],
    [30.2 * TILE, 5.2 * TILE, 64],
    [30.2 * TILE, 15.2 * TILE, 64],
  ];
  for (const [tx, ty, r] of torches) {
    // 支架
    ctx.fillStyle = '#2a2438';
    ctx.fillRect(tx - 2, ty, 6, 12);
    ctx.fillStyle = '#4a3a30';
    ctx.fillRect(tx - 1, ty - 2, 4, 8);
    // 火焰
    ctx.fillStyle = '#ff7a3c';
    ctx.fillRect(tx - 3, ty - 10, 8, 9);
    ctx.fillStyle = '#ffb04a';
    ctx.fillRect(tx - 2, ty - 12, 6, 10);
    ctx.fillStyle = '#fff0a8';
    ctx.fillRect(tx - 1, ty - 14, 4, 7);
    lamps.push({ x: tx + 1, y: ty - 8, r, color: [255, 160, 90], intensity: 1, kind: 'torch' });
  }
  // Boss 室紫色魔光
  lamps.push({
    x: bossSpawn.x,
    y: bossSpawn.y,
    r: 86,
    color: [160, 100, 255],
    intensity: 0.65,
    kind: 'magic',
  });

  return { ...query, staticCanvas, lamps, moveWithCollision };
}
