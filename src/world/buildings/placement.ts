import { PLACES, TILE, type Building } from '../../data';
import { tileToWorld } from '../generation/tiles';

export function townBuildings() {
  const buildings: Building[] = [];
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

  return buildings;
}
