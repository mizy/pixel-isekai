import { asset } from '../catalog.mjs';
import { WEAPONS } from '../../../src/data/index.ts';

const families = { sword: '剑', spear: '长枪', staff: '长棍', fist: '拳套', bow: '弓' };
const slots = { set: '套装', coat: '上装', trousers: '下装' };
export const looks = { base: '旅装', silver: '霜银', ember: '赤焰' };
export const keyOf = (row) => (row.slot ? row.slot + '-' + row.value : asset(row).key);
export function category(f, row) {
  switch (f.id) {
    case 'dress':
      return slots[row.slot ?? 'set'];
    case 'weapon':
      return families[WEAPONS.find((w) => w.id === row.value)?.family] ?? '其他';
    case 'actor':
      return ['hero', 'mira'].includes(keyOf(row)) ? '人物' : '怪物';
    case 'skill':
      return row.value === 'strike' ? '近战联动' : '星环法阵';
    case 'scene':
      return '镇街建筑';
    case 'map':
      return '晨星镇巡逻';
    case 'quest':
      return '出发前的准备';
    case 'balance':
      return '武器对照';
    case 'arena':
      return '石像守护者';
  }
}
export function assetTitle(f, row) {
  if (f.id === 'actor') return asset(row).name;
  if (f.id === 'weapon') return WEAPONS.find((w) => w.id === row.value)?.name ?? row.value;
  if (f.id === 'dress')
    return looks[row.value] + (row.slot === 'coat' ? '上衣' : row.slot === 'trousers' ? '长裤' : '');
  if (f.id === 'arena') return '种子 ' + row.value;
  return f.labels[f.values.indexOf(row.value)] ?? row.value;
}
export function entries(f, rows) {
  const items = new Map();
  function add(value, slot) {
    const row = {
      id: f.id,
      value,
      slot,
      ok: true,
      builtin: true,
      run: [f.id, slot, value].filter(Boolean).join('-'),
    };
    items.set(keyOf(row), row);
  }
  if (f.id === 'dress')
    for (const slot of [undefined, 'coat', 'trousers'])
      for (const value of Object.keys(looks)) add(value, slot);
  if (f.id === 'weapon') for (const w of WEAPONS) add(w.id);
  for (const r of rows) {
    if (!r.ok || r.id !== f.id) continue;
    const key = keyOf(r),
      prev = items.get(key);
    if (!prev || prev.builtin || (r.value === 'hero-four' && prev.value !== 'hero-four')) items.set(key, r);
  }
  return [...items.values()];
}
