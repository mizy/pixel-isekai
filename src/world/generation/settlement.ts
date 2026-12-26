import type { Building, Lamp, WorldProp } from '../../data';
import { PLACES, POIS, TILE } from '../../data';
import type { landscape } from './landscape';
import { NS, T, hash2, tileToWorld } from './tiles';

export function settlement(context: ReturnType<typeof landscape>) {
  const {
    lanes,
    solid,
    buildings,
    stalls,
    props,
    objectInteractables,
    setG,
    getG,
    markSolid,
    addLamp,
    addObj,
  } = context;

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
    accent: string,
  ): void => {
    const b: Building = {
      tx,
      tz,
      tw,
      th,
      kind,
      roof,
      roofLight,
      roofDark,
      wall,
      wallDark,
      accent,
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
  addBuilding(
    G.tx,
    G.tz,
    G.tw,
    G.th,
    'guild',
    '#3d568f',
    '#6c8cc8',
    '#273a63',
    '#8a8fa8',
    '#565b74',
    '#f0c75a',
  );
  // 铁匠铺
  addBuilding(
    S.tx,
    S.tz,
    S.tw,
    S.th,
    'smithy',
    '#7a4634',
    '#a8664c',
    '#4f2a1e',
    '#6e6470',
    '#48414f',
    '#ff9a4a',
  );
  // 醉月鹿酒馆
  addBuilding(
    TV.tx,
    TV.tz,
    TV.tw,
    TV.th,
    'tavern',
    '#8a5a2e',
    '#bd8646',
    '#5a381c',
    '#c9b78f',
    '#8f7f60',
    '#e2513f',
  );
  // 星辉魔法塔
  addBuilding(
    TW.tx,
    TW.tz,
    TW.tw,
    TW.th,
    'tower',
    '#4b3a8f',
    '#7f6ad0',
    '#2c2160',
    '#7d84a6',
    '#4d5370',
    '#7fe7ff',
  );
  // 民居（六栋，绕镇分布）
  addBuilding(132, 139, 7, 7, 'house', '#6b3b5e', '#965a84', '#45243c', '#cbb994', '#93846a', '#8be88f');
  addBuilding(172, 133, 7, 7, 'house', '#3f6250', '#63907a', '#2a4436', '#cbb994', '#93846a', '#f0c75a');
  addBuilding(162, 133, 7, 6, 'house', '#3d4a7a', '#5f73ad', '#283254', '#cbb994', '#93846a', '#ff9a4a');
  addBuilding(130, 166, 7, 7, 'house', '#7a4634', '#a8664c', '#4f2a1e', '#cbb994', '#93846a', '#8be88f');
  addBuilding(130, 175, 7, 7, 'house', '#5f4a7a', '#8a72ad', '#3f3054', '#cbb994', '#93846a', '#f0c75a');
  addBuilding(180, 171, 6, 6, 'house', '#4a5a6b', '#6f8499', '#303c49', '#cbb994', '#93846a', '#ff9a4a');
  // 腐朽地牢入口（岩丘 + 石拱，藏在东部森林深处）
  addBuilding(
    DG.tx,
    DG.tz,
    DG.tw,
    DG.th,
    'dungeon',
    '#4a4f66',
    '#6b7190',
    '#2d3145',
    '#565b74',
    '#33374a',
    '#a06bff',
  );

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
    { tx: 171, tz: 155, color: '#c99a3f', colorDark: '#8c6a26' },
  );

  // ---------- 8. 道具与地标 ----------
  const addProp = (kind: WorldProp['kind'], tx: number, tz: number, extra: Partial<WorldProp> = {}): void => {
    props.push({ kind, x: tileToWorld(tx), y: tileToWorld(tz) + TILE / 2, ...extra });
  };
  // 广场喷泉（3x3 石台）
  props.push({
    kind: 'fountain',
    x: tileToWorld(PLACES.fountain.tx),
    y: tileToWorld(PLACES.fountain.tz),
    w: 48,
    h: 48,
  });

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
    [66, 66],
    [71, 63],
    [79, 62],
    [87, 65],
    [68, 73],
    [74, 77],
    [86, 77],
    [88, 71],
    [78, 78],
  ];
  for (const [tx, tz] of pillarTiles) {
    props.push({
      kind: 'pillar',
      x: tileToWorld(tx),
      y: tileToWorld(tz) + 6,
      variant: Math.floor(hash2(tx, tz) * 3),
    });
    markSolid(tx, tz);
  }
  // 古代石碑
  props.push({
    kind: 'grave',
    x: tileToWorld(PLACES.stele.tx),
    y: tileToWorld(PLACES.stele.tz) + 6,
    variant: 2,
  });
  markSolid(PLACES.stele.tx, PLACES.stele.tz);
  // 药草园围栏（x140..150 / y184..194，南侧留门，东侧通往土路）
  {
    const gx = PLACES.herbGarden.tx;
    const gz = PLACES.herbGarden.tz;
    const fence = (tx: number, tz: number): void => {
      props.push({
        kind: 'fence',
        x: tileToWorld(tx),
        y: tileToWorld(tz),
        variant: Math.round(hash2(tx, tz) * 2),
      });
      markSolid(tx, tz);
    };
    for (let x = gx; x <= gx + 10; x++) {
      fence(x, gz);
      if (x < gx + 5 || x > gx + 6) fence(x, gz + 10);
      else if (x === gx + 5)
        props.push({ kind: 'fence', x: tileToWorld(x), y: tileToWorld(gz + 10), variant: 2 });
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
    if (!(g === T.GRASS || g === T.FOREST || g === T.GRASS_TUFT || g === T.GRASS_FLOWER || g === T.FLOWERS))
      return false;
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
    props.push({
      kind: 'tree',
      x: tileToWorld(tx) + Math.round((hash2(tx, tz) - 0.5) * 6),
      y: tileToWorld(tz) + 4,
      r,
    });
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
  for (const [x, z] of [
    [152, 159],
    [165, 156],
    [153, 165],
    [168, 167],
    [157, 158],
    [161, 170],
    [157, 176],
    [165, 165],
  ] as [number, number][]) {
    lampTile(x, z);
  }
  // 官道 / 主路路灯
  for (const x of [
    24, 48, 72, 96, 120, 134, 142, 148, 171, 178, 198, 220, 244, 260, 276, 292, 308, 324, 342, 360,
  ])
    lampTile(x, 163);
  for (const z of [24, 48, 104, 124, 188, 208, 232, 256, 280, 300, 340]) lampTile(161, z);
  // 地标门前
  for (const [x, z] of [
    [149, 154],
    [157, 154],
    [172, 152],
    [178, 152],
    [168, 180],
    [176, 180],
    [144, 179],
    [150, 179],
    [134, 147],
    [174, 141],
    [164, 140],
    [132, 174],
    [132, 183],
    [182, 178],
  ] as [number, number][]) {
    lampTile(x, z);
  }
  for (const s of stalls) {
    addLamp(
      (s.tx + 1.5) * TILE,
      (s.tz + 0.8) * TILE,
      'torch',
      s === stalls[1] ? [182, 131, 255] : [255, 162, 65],
      32,
      0.63,
    );
  }
  addLamp(tileToWorld(177), tileToWorld(152), 'torch', [255, 98, 27], 41, 0.9);
  if (lanes) {
    addLamp(tileToWorld(172), tileToWorld(177), 'torch', [255, 145, 59], 52, 0.74);
    addLamp(tileToWorld(175), tileToWorld(177), 'torch', [255, 145, 59], 42, 0.67);
  }
  // 传送门：魔法蓝灯 + 石柱
  addLamp(tileToWorld(183), tileToWorld(139), 'magic', [120, 225, 255], 44, 1);
  addLamp(tileToWorld(185), tileToWorld(141), 'magic', [255, 122, 217], 38, 0.9);
  for (const [x, z] of [
    [182, 138],
    [186, 138],
    [182, 142],
    [186, 142],
  ] as [number, number][]) {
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
  return { ...context, towerCx };
}
