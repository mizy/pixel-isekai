import { domainRows } from './domains.js';
import { createWorldQuery } from '../../../src/world/index.ts';
import { creatureIds, CAST_CELL } from '../../../src/assets/index.ts';
import {
  FIELD_BOSSES,
  monsterBase,
  creatureId,
  WEAPONS,
  OUTFITS,
  KIT_STYLES,
  garments,
} from '../../../src/data/index.ts';

export const families = { sword: '剑', spear: '长枪', staff: '长棍', fist: '拳套', bow: '弓' };
export const looks = { base: '旅装', silver: '霜银', ember: '赤焰' };
export function item(id, value, name, category, fields = {}) {
  return { id, value, name, category, ok: true, builtin: true, run: id + '-' + value, ...fields };
}
let residents;
export function actors() {
  if (residents) return residents;
  const { npcSpawns, monsterSpawns } = createWorldQuery();
  const rows = [
    item('actor', 'hero-four', '主角', '主角', { portrait: 'hero-civil', cell: 0 }),
    ...npcSpawns.map((n) =>
      item('actor', n.id, n.name, '城镇居民', { portrait: n.id, cell: CAST_CELL[n.portrait] }),
    ),
  ];
  const spawns = new Map(monsterSpawns.filter((m) => m.name).map((m) => [creatureId(m), m]));
  for (const id of creatureIds) {
    const spawn = spawns.get(id),
      boss = FIELD_BOSSES[id],
      base = monsterBase(id);
    const group =
      boss || id === 'goblin_king' || id === 'wolf_king' ? '首领' : base ? '普通魔物' : '精英魔物';
    rows.push(
      item(
        'actor',
        id,
        boss?.name ?? spawn?.name ?? base?.name ?? (id === 'valley_guard' ? '残线守卫' : id),
        group,
        { creature: true, kind: boss?.kind ?? spawn?.kind ?? (id === 'valley_guard' ? 'goblin' : id) },
      ),
    );
  }
  rows.push(item('actor', 'hero-sword', '主角', '主角', { portrait: 'hero-civil', cell: 0 }));
  residents = rows;
  return rows;
}
export function wardrobe() {
  const rows = OUTFITS.map((o) =>
    item('dress', o.id, o.name + (o.available ? '' : '（预留）'), '游戏时装', {
      outfit: o,
      cell: CAST_CELL[o.portrait],
    }),
  );
  for (const style of KIT_STYLES) {
    const {id:pieceId, slot, tone, name} = garments[style];
    rows.push(
      item('dress', tone, name, slot === 'coat' ? '上装' : '下装', {
        slot,
        style, pieceId,
        run: 'dress-' + slot + '-' + tone,
      }),
    );
  }
  for (const [value, name] of Object.entries(looks)) rows.push(item('dress', value, name, '试穿组合'));
  for (const slot of ['coat', 'trousers'])
    rows.push(
      item('dress', 'base', slot === 'coat' ? '默认上衣' : '默认长裤', slot === 'coat' ? '上装' : '下装', {
        slot,
        run: 'dress-' + slot + '-base',
      }),
    );
  return rows;
}
export function official(id) {
  switch (id) {
    case 'actor':
      return actors();
    case 'dress':
      return wardrobe();
    case 'weapon':
      return WEAPONS.map((w) => item(id, w.id, w.name, families[w.family], { weapon: w, cast: actors().filter(a => a.cell >= 2) }));
    default:
      return domainRows(id, item, () => actors().filter((r) => r.value !== 'hero-sword'));
  }
}
