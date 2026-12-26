import type { TileKind } from '../../data';
import { H as BASE_H, W as BASE_W, PLACES, TILE, WORLD } from '../../data';
import {
  CHUNK_HD,
  CHUNK_PX,
  CHUNK_TILES,
  createTerrainChunks,
  type TerrainChunkHandle,
} from '../chunks/terrain';
import { createPaving } from '../terrain/paving';
import type { districts } from './districts';
import { NS, T, World, hash2, tileToWorld } from './tiles';

export function terrain(context: ReturnType<typeof districts>): World {
  const {
    decor,
    lanes,
    guild,
    paving,
    ground,
    solid,
    lamps,
    buildings,
    stalls,
    props,
    objectInteractables,
    getG,
    tileset,
    towerCx,
    npcSpawns,
    monsterSpawns,
    tileSrcPx,
    turf,
    entries,
    motion,
    fronts,
    districts,
    visibleDecorations,
    scenery,
  } = context;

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
      if (h < 0.16 && patch > 0.2) {
        c.fillStyle = h < 0.055 ? '#ffa58e' : '#ffdc7b';
        c.fillRect(u - 3, v - 3, 2, 1);
        c.fillRect(u + 1, v - 4, 2, 1);
        c.fillStyle = '#fff5bf';
        c.fillRect(u, v - 2, 1, 1);
      }
    }
    if (!wet && h > (green ? 0.89 : 0.69)) {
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

  const drawMotion: World['drawMotion'] = (ctx, camX, camY, time, low, W = BASE_W, H = BASE_H) => {
    motion.time = low ? Math.floor(time * 10) / 10 : time;
    const phase = Math.floor(time * (low ? 3 : 8));
    for (
      let tz = Math.max(0, Math.floor((camY - 4) / TILE));
      tz <= Math.min(NS - 1, (camY + H + 4) / TILE);
      tz++
    ) {
      for (let tx = Math.max(0, Math.floor(camX / TILE)); tx <= Math.min(NS - 1, (camX + W) / TILE); tx++) {
        const t = ground[tz * NS + tx]!;
        const h = hash2(tx * 11, tz * 7);
        const x = tx * TILE - camX,
          y = tz * TILE - camY;
        if (water(t) && h < (low ? 0.18 : 0.65)) {
          const wave = Math.sin(phase * 0.28 + tx * 0.7 + tz * 4);
          const u = x + 4 + Math.round(wave * 3);
          const v = y + 3 + Math.floor(h * 13);
          ctx.fillStyle = t === T.WATER ? '#56aeda' : '#2078a5';
          ctx.fillRect(u, v + 1, 7, 1);
          ctx.fillStyle = wave > 0.75 ? '#ddffff' : 'rgba(157,234,251,.66)';
          ctx.fillRect(u + 1, v, 3 + Math.round(wave * 2), 1);
          ctx.fillRect(u + 6, v - 1, 2, 1);
          if (wave > 0.93) ctx.fillRect(u + 3, v - 2, 1, 4);
        } else if ((meadow(t) || (t === T.SAND && water(getG(tx, tz - 1)))) && h < (low ? 0.06 : 0.24)) {
          const reed = t === T.SAND;
          const wind = Math.round(Math.sin(phase * 0.38 + tx * 0.58 + tz * 0.28));
          const u = x + 3 + Math.floor(h * 38),
            v = y + (reed ? 2 : 5 + ((tz * 7 + tx) % 9));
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
    const tx1 = Math.min(NS, tx0 + CHUNK_TILES),
      tz1 = Math.min(NS, tz0 + CHUNK_TILES);
    // 地面贴图（HD 48×48 → 逻辑 16×16，3× 下 1:1）
    for (let tz = tz0; tz < tz1; tz++) {
      for (let tx = tx0; tx < tx1; tx++) {
        const t = ground[tz * NS + tx]!;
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
            c.fillRect(px + (Math.floor(h * 100) % 12) + 2, py + (Math.floor(h * 57) % 12) + 2, 2, 2);
          }
          const nearWalk = [
            [tx + 1, tz],
            [tx - 1, tz],
            [tx, tz + 1],
            [tx, tz - 1],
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

  const terrainChunks = createTerrainChunks(paintChunk);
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
  if (guild && lanes) {
    mctx.fillStyle = '#80798a';
    mctx.fillRect(137, 131, 18, 1);
    mctx.fillRect(164, 131, 18, 1);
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
    if (
      isSolidAt(cx - r, cy - r) ||
      isSolidAt(cx + r, cy - r) ||
      isSolidAt(cx - r, cy + r) ||
      isSolidAt(cx + r, cy + r)
    )
      return true;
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
    lamps,
    buildings,
    stalls,
    props,
    objectInteractables,
    npcSpawns,
    monsterSpawns,
    playerSpawn,
    drawStatic,
    visibleTerrainChunks,
    drawMotion,
    visibleDecorations,
    scenery,
    get cachedChunks() {
      return terrainChunks.cachedChunks;
    },
    miniCanvas,
    portal: { x: tileToWorld(PLACES.portal.tx), y: tileToWorld(PLACES.portal.tz) },
    tower: { x: towerCx, y: 170 * TILE - 34 },
    isSolidAt,
    circleBlocked,
    moveWithCollision,
    tileKindAt,
  };
}
