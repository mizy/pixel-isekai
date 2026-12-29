// 腐朽地牢内部：小型独立区域（入口大厅 → 囚牢回廊 → 王座石室），全部运行时程序化像素绘制
import { TILE } from '../../data';
import type { Lamp, MonsterKind } from '../../data';
import type { EnvAssets } from '../../assets';
import { tileCollision } from '../collision/tiles';
import { readonlyRecords } from '../generation/records';
import { masonry, type Paint } from './masonry';
import { paintDungeonInterior } from './interior-art';
import { paintDungeonLife } from './dungeon-life-art';
import { brazier, prison, remains, stairs } from './relics';
import { regalia } from './regalia';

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

export function createDungeon(env:EnvAssets|null=null): DungeonData {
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
  const paint: Paint = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  masonry(paint, GW, GH, openAt);
  paintDungeonInterior(paint, openAt);
  paintDungeonLife(ctx,openAt,env);
  stairs(paint, Math.round(exit.x), Math.round(exit.y));
  prison(paint);
  regalia(paint, Math.round(bossSpawn.x), Math.round(bossSpawn.y));
  remains(paint);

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
    brazier(paint, Math.round(tx + 1), Math.round(ty));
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
