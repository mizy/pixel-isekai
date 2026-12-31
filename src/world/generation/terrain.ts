import { H as BASE_H, W as BASE_W, TILE } from '../../data';
import {
  CHUNK_HD,
  CHUNK_PX,
  CHUNK_TILES,
  createTerrainChunks,
  type TerrainChunkHandle,
} from '../chunks/terrain';
import { createPaving } from '../terrain/paving';
import type { districts } from './districts';
import { createRuinsGroundPainter } from './ruins-ground-art';
import { createForestCampGroundPainter } from './forest-camp-ground';
import { createBanditCampGroundPainter } from './bandit-camp-ground';
import { banditCollapsedArt,wolfKingGroundQuiet } from './bandit-life-art';
import { createCreekRestGroundPainter } from './creek-rest-ground';
import { createEastMarketYardPainter } from './east-market-yard';
import { createDungeonForecourtPainter } from './dungeon-forecourt-ground';
import { createHerbWorkshopGroundPainter } from './herb-workshop-ground';
import { createTownThresholdPainter } from './town-threshold-art';
import { createFarmMudPainter } from './farm-road-life';
import { createLakeLifePainter } from './lake-life-art';
import { createMoonRiverBridgePainter } from './river-life-art';
import { NS, T, World, hash2, tileToWorld } from './tiles';

// Six wind silhouettes followed by seven wave stages for shallow and deep water.
export function paintMotion(ctx: CanvasRenderingContext2D, x: number, y: number, id: number) {
  if (id >= 6) {
    const shape = (id - 6) % 7;
    ctx.fillStyle = id < 13 ? '#56aeda' : '#2078a5';
    ctx.fillRect(x, y + 3, 7, 1);
    ctx.fillStyle = shape >= 5 ? '#ddffff' : 'rgba(157,234,251,.66)';
    ctx.fillRect(x + 1, y + 2, Math.min(5, shape + 1), 1);
    ctx.fillRect(x + 6, y + 1, 2, 1);
    if (shape === 6) ctx.fillRect(x + 3, y, 1, 4);
    return;
  }
  const reed = id >= 3, wind = id % 3 - 1;
  for (let i = -1; i <= 1; i++) {
    const len = (reed ? 6 : 3) - Math.abs(i);
    ctx.fillStyle = reed ? '#5c7941' : '#385a2b';
    ctx.fillRect(x + 3 + i * 2, y + 7 - len, 1, len);
    ctx.fillStyle = reed ? '#d8ae57' : '#a9c554';
    ctx.fillRect(x + 3 + i * 2 + wind, y + 6 - len, 1, 2);
  }
}

type SurfaceContext = Pick<ReturnType<typeof districts>,
  'decor' | 'walls' | 'paving' | 'ground' | 'buildings' | 'stalls' | 'getG' |
  'tileset' | 'tileSrcPx' | 'turf' | 'entries' | 'fronts' | 'districts'> & {
  paintGroundArt?: (ctx: CanvasRenderingContext2D, tx: number, tz: number, tile: number) => void;
  occludesGroundMotion?: (tx: number, tz: number, tile: number, x: number, y: number, w: number, h: number) => boolean;
};

export type TerrainSurface = Pick<World, 'visitMotion' | 'clearTerrain' | 'disposeTerrain' | 'drawMotion' | 'drawStatic' | 'visibleTerrainChunks' | 'miniCanvas' | 'cachedChunks'>;

export function terrainSurface(context: SurfaceContext, size = NS, regionId = 'terrain'): TerrainSurface {
  const { decor, walls, paving, ground, buildings, stalls, getG,
    tileset, tileSrcPx, turf, entries, fronts, districts, paintGroundArt, occludesGroundMotion } = context;
  if (!Number.isSafeInteger(size) || size < 1 || size % CHUNK_TILES || ground.length !== size * size)
    throw new RangeError('Invalid terrain surface grid');

  const water = (t: number) => t === T.WATER || t === T.WATER_DEEP;
  const meadow = (t: number) => t <= T.FOREST || t === T.FLOWERS;
  const road = (t: number) => t >= T.DIRT && t <= T.STONE_DARK;
  const edges = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ] as const;

  // 在块内沿边向内描画，用世界邻格决定边界。相邻块不需要先绘制。
  function paintDetail(c: CanvasRenderingContext2D, tx: number, tz: number, t: number): void {
    const x = tx * TILE,
      y = tz * TILE;
    const h = hash2(tx * 19, tz * 73);
    const u = x + 3 + Math.floor(hash2(tx * 13, tz * 17) * 9),
      v = y + 3 + Math.floor(hash2(tx, tz) * 10);
    const green = meadow(t);
    const wet = water(t);
    const sand = t === T.SAND;
    if (!green && !wet && !sand && !road(t)) return;
    if (green) {
      // 苔斑聚散随地势变化，碎花和石砾避免整格重复。
      const patch = Math.sin(tx * 0.65 + tz * 0.24) + Math.cos(tz * 0.81 - tx * 0.15);
      c.fillStyle = patch > 0 ? 'rgba(180,206,73,.13)' : 'rgba(12,63,54,.18)';
      c.fillRect(u - 5, v - 2, 9, 4);
      c.fillRect(u - 2, v - 4, 7, 6);
      if (h < 0.33 || patch > 0.9) {
        c.fillStyle = '#274831';
        c.fillRect(u - 3, v, 6, 1);
        c.fillRect(u - 1, v - 2, 1, 2);
        c.fillStyle = patch > 0 ? '#9db846' : '#658941';
        c.fillRect(u - 2, v - 2, 1, 2);
        c.fillRect(u + 1, v - 3, 1, 2);
      }
      if (h < 0.16 && patch > 0.2 && !wolfKingGroundQuiet(tx,tz)) {
        c.fillStyle = h < 0.055 ? '#ffa58e' : '#ffdc7b';
        c.fillRect(u - 3, v - 3, 2, 1);
        c.fillRect(u + 1, v - 4, 2, 1);
        c.fillStyle = '#fff5bf';
        c.fillRect(u, v - 2, 1, 1);
      }
    }
    if (!wet && h > (wolfKingGroundQuiet(tx,tz) ? (green ? 0.96 : 0.88) : (green ? 0.89 : 0.69))) {
      c.fillStyle = green ? '#283d32' : sand ? '#bb8555' : 'rgba(36,29,31,.48)';
      c.fillRect(u - 2, v, 5, 2);
      c.fillRect(u + 3, v - 2, 2, 1);
      c.fillStyle = sand ? '#ffe5ad' : green ? '#89a182' : 'rgba(246,222,177,.52)';
      c.fillRect(u - 2, v - 1, 4, 1);
      c.fillRect(u + 3, v - 3, 1, 1);
    }
    // Very slight dry-soil lift on the existing north lane only; no new
    // trail or hazard shape. The east lane keeps fewer bright chips.
    if(tx>=291&&tx<=293&&tz===160&&t===T.DIRT){
      c.fillStyle='rgba(153,146,118,.12)';c.fillRect(x+2,y+6,12,3);
      c.fillStyle='rgba(168,163,135,.09)';c.fillRect(x+4,y+9,8,2);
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
          const start = (dir: number) => (dir < 0 ? offset : dir > 0 ? TILE - offset - depth : i);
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

  const visitMotion: NonNullable<World['visitMotion']> = (emit, camX, camY, time, low, W = BASE_W, H = BASE_H) => {
    const phase = Math.floor(time * (low ? 3 : 8));
    for (
      let tz = Math.max(0, Math.floor((camY - 4) / TILE));
      tz <= Math.min(size - 1, (camY + H + 4) / TILE);
      tz++
    ) {
      for (let tx = Math.max(0, Math.floor(camX / TILE)); tx <= Math.min(size - 1, (camX + W) / TILE); tx++) {
        const t = ground[tz * size + tx]!;
        const h = hash2(tx * 11, tz * 7);
        const x = tx * TILE - camX,
          y = tz * TILE - camY;
        if (water(t) && h < (low ? 0.18 : 0.65)) {
          const wave = Math.sin(phase * 0.28 + tx * 0.7 + tz * 4);
          const u = x + 4 + Math.round(wave * 3);
          const v = y + 3 + Math.floor(h * 13);
          const shape = wave > 0.93 ? 6 : wave > 0.75 ? 5 : 2 + Math.round(wave * 2);
          // Water ripple covers a 7×2 logical pixel glyph. Skip only a
          // glyph intersecting an opaque regional ground structure.
          if (!occludesGroundMotion?.(tx,tz,t,u-x,v-y+1,7,2))
            emit(u, v - 2, (t === T.WATER ? 6 : 13) + shape);
        } else if ((meadow(t) || (t === T.SAND && water(getG(tx, tz - 1)))) && h < (low ? 0.06 : 0.24)) {
          const reed = t === T.SAND;
          const wind = Math.round(Math.sin(phase * 0.38 + tx * 0.58 + tz * 0.28));
          const u = x + 3 + Math.floor(h * 38),
            v = y + (reed ? 2 : 5 + ((tz * 7 + tx) % 9));
          emit(u - 3, v - 7, (reed ? 4 : 1) + wind);
        }
      }
    }
  };

  const drawMotion: World['drawMotion'] = (ctx, x, y, time, low, w, h) =>
    visitMotion((u, v, id) => paintMotion(ctx, u, v, id), x, y, time, low, w, h);

  const trees = districts
    .filter(([id]) => id === 8 || id === 9)
    .map(([, tx, tz, size]) => ({ x: tileToWorld(tx), y: tileToWorld(tz), size }));
  const surface = paving
    ? createPaving(
        paving,
        (x, z) => {
          const t = getG(x, z);
          if (t === T.BRIDGE) return 'bridge';
          if (water(t)) return 'water';
          if (t <= T.GRASS_FLOWER || t === T.FLOWERS) return 'grass';
          if (t === T.DIRT || t === T.DIRT_DARK) return 'soil';
          if (
            t === T.STONE ||
            t === T.STONE_DARK ||
            (x >= 149 && x <= 155 && z >= 153 && z <= 155 && road(t))
          )
            return 'slabs';
          if (t === T.COBBLE || t === T.COBBLE_DARK) return 'setts';
          return 'other';
        },
        hash2,
        entries,
        decor ? trees : [],
      )
    : null;
  const paintChunk = (cx: number, cz: number): HTMLCanvasElement => {
    const cvs = document.createElement('canvas');
    cvs.width = CHUNK_PX * CHUNK_HD;
    cvs.height = CHUNK_PX * CHUNK_HD;
    const c = cvs.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    c.setTransform(CHUNK_HD, 0, 0, CHUNK_HD, 0, 0);
    const wx = cx * CHUNK_PX,
      wy = cz * CHUNK_PX;
    c.save();
    // 先平移到世界原点再 cliр：clip 路径同样受 CHUNK_HD 变换影响，
    // 若先 rect(wx,wy,…) 再 translate，块 (cx+cz>0) 的裁剪区会被放大到画布外，
    // 整块空白（v1.1 地图看不到地面的回归）。
    c.translate(-wx, -wy);
    c.beginPath();
    c.rect(wx, wy, CHUNK_PX, CHUNK_PX);
    c.clip();
    const tx0 = cx * CHUNK_TILES,
      tz0 = cz * CHUNK_TILES;
    const tx1 = Math.min(size, tx0 + CHUNK_TILES),
      tz1 = Math.min(size, tz0 + CHUNK_TILES);
    // 地面贴图（HD 48×48 → 逻辑 16×16，3× 下 1:1）
    for (let tz = tz0; tz < tz1; tz++) {
      for (let tx = tx0; tx < tx1; tx++) {
        const t = ground[tz * size + tx]!;
        if (surface?.tile(c, tx, tz)) continue;
        const tt = meadow(t) ? T.GRASS : t === T.COBBLE_DARK ? T.COBBLE : t === T.DIRT_DARK ? T.DIRT : t;
        const sx = (tt % 8) * tileSrcPx;
        const sy = Math.floor(tt / 8) * tileSrcPx;
        const px = tx * TILE,
          py = tz * TILE;
        const h = hash2(tx * 29, tz * 31);
        if (tt === T.GRASS) {
          const u = Math.floor(h * tileSrcPx);
          const v = Math.floor(hash2(tz * 17, tx * 7) * tileSrcPx);
          c.drawImage(turf, u, v, tileSrcPx, tileSrcPx, px, py, TILE, TILE);
        } else c.drawImage(tileset, sx, sy, tileSrcPx, tileSrcPx, px, py, TILE, TILE);
        let variant: number = t;
        if (t === T.GRASS && h < 0.25) variant = h < 0.13 ? T.GRASS_TUFT : T.GRASS_FLOWER;
        if (t === T.COBBLE && h < 0.24) variant = T.COBBLE_DARK;
        if (t === T.DIRT && h < 0.2) variant = T.DIRT_DARK;
        if (variant !== tt) {
          c.globalAlpha = variant === T.FOREST ? 0.42 : 0.31;
          c.drawImage(
            tileset,
            (variant % 8) * tileSrcPx,
            Math.floor(variant / 8) * tileSrcPx,
            tileSrcPx,
            tileSrcPx,
            px,
            py,
            TILE,
            TILE,
          );
          c.globalAlpha = 1;
        }
        paintDetail(c, tx, tz, t);
      }
    }
    if (surface) {
      // 邻块草叶可以越过接缝，按相同世界坐标在两块内裁切。
      for (let z = tz0 - 1; z <= tz1; z++) for (let x = tx0 - 1; x <= tx1; x++) surface.trim(c, x, z);
      surface.steps(c, wx, wy, CHUNK_PX);
    }
    // Regional flat ground painting comes after the paving atlas and before actors.
    if (paintGroundArt) {
      for (let tz = tz0; tz < tz1; tz++) for (let tx = tx0; tx < tx1; tx++)
        paintGroundArt(c, tx, tz, ground[tz * size + tx]!);
    }
    // 未加载格子的故障像素 + 符文微光
    for (let tz = tz0; tz < tz1; tz++) {
      for (let tx = tx0; tx < tx1; tx++) {
        const t = ground[tz * size + tx]!;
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
            c.fillRect(px + (Math.floor(h * 100) % 12) + 2, py + (Math.floor(h * 57) % 12) + 2, 2, 2);
          }
          const nearWalk = [
            [tx + 1, tz],
            [tx - 1, tz],
            [tx, tz + 1],
            [tx, tz - 1],
          ].some(([nx, nz]) => {
            if (nx < 0 || nz < 0 || nx >= size || nz >= size) return false;
            const ng = ground[nz * size + nx]!;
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

  const terrainChunks = createTerrainChunks(paintChunk, size / CHUNK_TILES, regionId);
  const visibleTerrainChunks = (
    camX: number,
    camY: number,
    W = BASE_W,
    H = BASE_H,
  ): readonly TerrainChunkHandle[] => terrainChunks.visible(camX, camY, W, H);

  const drawStatic = (
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    W = BASE_W,
    H = BASE_H,
  ): void => {
    const chunks = visibleTerrainChunks(camX, camY, W, H);
    // 非整数 DPR 缩放时，独立 drawImage 的亚像素边缘会透出底色。
    // 先算相邻块共享的物理像素边界，再以整数矩形拼接。
    const transform = ctx.getTransform();
    const left = (x: number) => Math.round((x - camX) * transform.a + transform.e);
    const top = (y: number) => Math.round((y - camY) * transform.d + transform.f);
    ctx.save();
    ctx.resetTransform();
    ctx.imageSmoothingEnabled = false;
    for (const chunk of chunks) {
      const x = left(chunk.x),
        y = top(chunk.y);
      ctx.drawImage(chunk.source, x, y, left(chunk.x + chunk.width) - x, top(chunk.y + chunk.height) - y);
    }
    ctx.restore();
  };

  // ---------- 14. 小地图 ----------
  const miniCanvas = document.createElement('canvas');
  miniCanvas.width = size;
  miniCanvas.height = size;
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
  for (let tz = 0; tz < size; tz++) {
    for (let tx = 0; tx < size; tx++) {
      mctx.fillStyle = miniColor[ground[tz * size + tx]!] ?? '#2c5b43';
      mctx.fillRect(tx, tz, 1, 1);
    }
  }
  mctx.fillStyle = '#80798a';
  for (const { tx, tz, tw } of walls) mctx.fillRect(tx, tz, tw, 1);
  for (const b of buildings) {
    mctx.fillStyle = b.kind === 'dungeon' ? '#b79cff' : b.roof;
    mctx.fillRect(b.tx, b.tz, b.tw, b.th);
    mctx.fillStyle = b.roofLight;
    mctx.fillRect(b.tx, b.tz, b.tw, 1);
  }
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

  return {
    drawStatic, visibleTerrainChunks, drawMotion,
    get cachedChunks() { return terrainChunks.cachedChunks; },
    visitMotion, clearTerrain: terrainChunks.clear, disposeTerrain: terrainChunks.dispose,
    miniCanvas,
  };
}

export function terrain(context: ReturnType<typeof districts>): World {
  const paintRuins=createRuinsGroundPainter(context),paintCamp=createForestCampGroundPainter(context);
  const paintBandit=createBanditCampGroundPainter(context,!!banditCollapsedArt(context.env,context)),paintDungeonCourt=createDungeonForecourtPainter(context);
  const paintHerbWorkshop=createHerbWorkshopGroundPainter(context),paintCreekRest=createCreekRestGroundPainter(context);
  const paintMoonRiverBridge=createMoonRiverBridgePainter(context);
  const paintMarketYard=createEastMarketYardPainter(context),paintTownThresholds=createTownThresholdPainter(context),paintFarmMud=createFarmMudPainter(context),paintLakeLife=createLakeLifePainter(context);
  const surface = terrainSurface({ ...context, paintGroundArt:(c,x,z,tile)=>{paintRuins(c,x,z,tile);paintCamp(c,x,z,tile);paintBandit(c,x,z,tile);paintDungeonCourt(c,x,z,tile);paintHerbWorkshop(c,x,z,tile);paintCreekRest(c,x,z,tile);paintMarketYard(c,x,z,tile);paintTownThresholds(c,x,z,tile);paintFarmMud(c,x,z,tile);paintLakeLife(c,x,z,tile);paintMoonRiverBridge(c,x,z,tile);} });
  const { lamps, buildings, stalls, props, query, navigation, moveWithCollision,
    visibleDecorations, clearDecorationFrames, scenery } = context;
  return {
    lamps, buildings, stalls, props, ...query, navigation,
    visibleDecorations, clearDecorationFrames, scenery, moveWithCollision,
    drawStatic: surface.drawStatic,
    visibleTerrainChunks: surface.visibleTerrainChunks,
    drawMotion: surface.drawMotion, visitMotion: surface.visitMotion,
    clearTerrain: surface.clearTerrain, disposeTerrain: surface.disposeTerrain,
    get cachedChunks() { return surface.cachedChunks; },
    miniCanvas: surface.miniCanvas,
  };
}
