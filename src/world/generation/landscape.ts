import type { Building, Interactable, Lamp, Stall, WorldProp } from '../../data';
import { FOREST_TRAIL_POINTS, PLACES } from '../../data';
import { NS, T, hash2, tileToWorld } from './tiles';
import { paintNorthRoad } from './north-road';
import { paintLakeShore } from './lake-shore';
import { paintLakeVillage } from './lake-village';

// Version, dimensions and bridge presence precede two contiguous byte planes.
// This buffer is exclusively owned by a single region, never by a live arena.
const version = 1;
const cells = NS * NS;
const headerBytes = 4 * Uint32Array.BYTES_PER_ELEMENT;

export function validLandscape(buffer: ArrayBuffer) {
  if (buffer.byteLength !== headerBytes + cells * 2) return false;
  const [revision, width, height, bridge] = new Uint32Array(buffer, 0, 4);
  return revision === version && width === NS && height === NS && bridge <= 1;
}

function grid(buffer: ArrayBuffer) {
  const ground = new Uint8Array(buffer, headerBytes, cells);
  const solid = new Uint8Array(buffer, headerBytes + cells, cells);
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
    for (let z = tz; z < tz + th; z++)
      for (let x = tx; x < tx + tw; x++) {
        if (x >= 0 && z >= 0 && x < NS && z < NS) solid[z * NS + x] = 1;
      }
  };
  const clearSolid = (tx: number, tz: number, tw = 1, th = 1): void => {
    for (let z = tz; z < tz + th; z++)
      for (let x = tx; x < tx + tw; x++) {
        if (x >= 0 && z >= 0 && x < NS && z < NS) solid[z * NS + x] = 0;
      }
  };
  return { ground, solid, setG, getG, fillG, markSolid, clearSolid };
}

export function generateLandscape(): ArrayBuffer {
  const buffer = new ArrayBuffer(headerBytes + cells * 2);
  const header = new Uint32Array(buffer, 0, 4);
  header.set([version, NS, NS, 0]);
  const { ground, setG, getG, fillG, markSolid, clearSolid } = grid(buffer);
  ground.fill(T.GRASS);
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
    header[3] = Number(hasBridge);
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
  paintNorthRoad({ getG, setG });
  paintLakeShore({ getG, setG });
  paintLakeVillage({ getG, setG });
  // 镇东农田：田埂土路（与东西官道、南北田道分开）
  fillG(219, 146, 5, 62, T.DIRT);
  fillG(190, 174, 62, 3, T.DIRT);
  fillG(190, 189, 62, 2, T.DIRT);
  // 药草园 → 南北主路
  fillG(150, 188, 9, 2, T.DIRT);
  // 南北主路 → 森林营地（林道）
  fillG(270, 162, 3, 39, T.DIRT);
  // Beaten two-tile track from the forest stele to the old tree-root chest.
  // Paint the actual ground before tree placement, not a visual arrow over collisions.
  for (let i = 1; i < FOREST_TRAIL_POINTS.length; i++) {
    const a = FOREST_TRAIL_POINTS[i - 1]!, b = FOREST_TRAIL_POINTS[i]!;
    for (let z = Math.min(a.tz, b.tz); z <= Math.max(a.tz, b.tz) + 1; z++) {
      for (let x = Math.min(a.tx, b.tx); x <= Math.max(a.tx, b.tx) + 1; x++) {
        const ground = getG(x, z);
        if (ground === T.GRASS || ground === T.FOREST) setG(x, z, T.DIRT_DARK);
      }
    }
  }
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
  return buffer;
}

export function landscape(buffer = generateLandscape()) {
  const { ground, solid, setG, getG, markSolid, clearSolid } = grid(buffer);
  const lamps: Lamp[] = [];
  const buildings: Building[] = [];
  const stalls: Stall[] = [];
  const props: WorldProp[] = [];
  const objectInteractables: Interactable[] = [];

  const addLamp = (
    x: number,
    y: number,
    kind: Lamp['kind'] = 'lamp',
    color: [number, number, number] = [255, 205, 122],
    r = 34,
    intensity = 1,
  ): void => {
    lamps.push({ x, y, r, color, intensity, kind });
  };
  const addObj = (id: string, tx: number, tz: number, r: number, label: string): void => {
    objectInteractables.push({ id, kind: 'object', x: tileToWorld(tx), y: tileToWorld(tz), r, label });
  };

  if (new Uint32Array(buffer, 0, 4)[3]) {
    addLamp(tileToWorld(152), tileToWorld(305), 'lamp');
    addLamp(tileToWorld(166), tileToWorld(305), 'lamp');
  }
  return {
    ground,
    solid,
    lamps,
    buildings,
    stalls,
    props,
    objectInteractables,
    setG,
    getG,
    markSolid,
    clearSolid,
    addLamp,
    addObj,
  };
}
