import type { MonsterSpawn, NpcSpawn } from '../../data';
import { PLACES, STRONGHOLDS, TILE } from '../../data';
import type { settlement } from './settlement';
import { NS, T, tileToWorld } from './tiles';

export function spawns(context: ReturnType<typeof settlement>) {
  const { solid, buildings, stalls, props, objectInteractables, getG, markSolid, clearSolid } = context;

  // 可采集月光草
  const herbSpots: [number, number][] = [
    [143, 186],
    [146, 188],
    [144, 190],
  ];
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
    {
      id: 'mira',
      name: '接待员·米拉',
      sprite: 'mira',
      portrait: 8,
      tx: 154,
      tz: 155.2,
      wander: false,
      range: 0,
      speed: 0,
    },
    {
      id: 'roland',
      name: '卫兵·罗兰',
      sprite: 'guard',
      portrait: 2,
      tx: 161,
      tz: 155.5,
      wander: false,
      range: 0,
      speed: 0,
    },
    {
      id: 'balo',
      name: '行商·巴洛',
      sprite: 'balo',
      portrait: 9,
      tx: 163,
      tz: 159.5,
      wander: true,
      range: 0,
      speed: 20,
    },
    {
      id: 'geln',
      name: '铁匠·格伦',
      sprite: 'villager',
      portrait: 1,
      tx: 174.5,
      tz: 152.4,
      wander: false,
      range: 0,
      speed: 0,
    },
    {
      id: 'rosa',
      name: '老板娘·罗莎',
      sprite: 'innkeeper',
      portrait: 5,
      tx: 175.8,
      tz: 179.6,
      wander: false,
      range: 0,
      speed: 0,
    },
    {
      id: 'luna',
      name: '学徒法师·露娜',
      sprite: 'mage',
      portrait: 4,
      tx: 151,
      tz: 179.2,
      wander: false,
      range: 0,
      speed: 0,
    },
    {
      id: 'vera',
      name: '草药师·薇拉',
      sprite: 'villager',
      portrait: 17,
      tx: 151.8,
      tz: 190.2,
      wander: false,
      range: 0,
      speed: 0,
    },
    {
      id: 'aila',
      name: '觉醒者·艾拉',
      sprite: 'awakened',
      portrait: 6,
      tx: 74,
      tz: 71.7,
      wander: false,
      range: 0,
      speed: 0,
    },
    {
      id: 'ranger',
      name: '巡林客·芬',
      sprite: 'guard',
      portrait: 18,
      tx: 272,
      tz: 197,
      wander: false,
      range: 0,
      speed: 0,
    },
    {
      id: 'tom',
      name: '镇民·托姆',
      sprite: 'villager',
      portrait: 19,
      tx: 166,
      tz: 160.5,
      wander: true,
      range: 52,
      speed: 18,
    },
    {
      id: 'lily',
      name: '杂货商·莉莉',
      sprite: 'lily',
      portrait: 10,
      tx: 164.5,
      tz: 165.5,
      wander: false,
      range: 0,
      speed: 0,
    },
    {
      id: 'pip',
      name: '酒客·老皮',
      sprite: 'innkeeper',
      portrait: 20,
      tx: 170.8,
      tz: 181,
      wander: true,
      range: 40,
      speed: 16,
    },
    {
      id: 'nico',
      name: '采药少女·妮可',
      sprite: 'villager',
      portrait: 21,
      tx: 147.5,
      tz: 192.5,
      wander: true,
      range: 28,
      speed: 16,
    },
    {
      id: 'bain',
      name: '守卫·贝恩',
      sprite: 'guard',
      portrait: 22,
      tx: 159.5,
      tz: 133,
      wander: true,
      range: 46,
      speed: 19,
    },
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
    if (
      ptx >= PLACES.dungeon.tx - 3 &&
      ptx <= PLACES.dungeon.tx + PLACES.dungeon.tw + 2 &&
      ptz >= PLACES.dungeon.tz - 5 &&
      ptz <= PLACES.dungeon.tz + PLACES.dungeon.th + 7
    ) {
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
        if (g === T.WATER || g === T.WATER_DEEP || g === T.VOID_A || g === T.VOID_B || g === T.VOID_EDGE)
          continue;
        if (solid[z * NS + x] === 1) {
          // 只清理树/栅栏/柱子类道具，不动建筑
          const idx = props.findIndex(
            (p) =>
              (p.kind === 'tree' || p.kind === 'pillar' || p.kind === 'fence') &&
              Math.floor(p.x / TILE) === x &&
              Math.floor(p.y / TILE) === z,
          );
          const inBuilding = buildings.some(
            (b) => x >= b.tx && x < b.tx + b.tw && z >= b.tz && z < b.tz + b.th,
          );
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
  for (const s of stalls) markSolid(s.tx, s.tz, 3, 2);
  markSolid(PLACES.fountain.tx - 1, PLACES.fountain.tz - 1, 3, 3);
  markSolid(155, 158);
  return { ...context, npcSpawns, monsterSpawns };
}
