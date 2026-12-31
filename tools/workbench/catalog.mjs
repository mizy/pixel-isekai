export const catalog = [
  [
    'actor',
    '角色',
    '角色动作',
    '角色',
    ['hero-sword', 'hero', 'mira', 'hero-four', 'stride', 'broken_thread_knight', 'bristle_boar'],
    ['主角 · 八向铁剑', '主角 · 正面', '米拉 · 正面', '主角 · 八向基础动作', '足底锁定', '断线骑士', '野猪'],
  ],
  ['dress', '装备', '纸娃娃试装', '上装', ['ember', 'silver', 'base'], ['赤焰', '霜银', '旅装']],
  ['weapon', '武器', '三段剑术', '武器', ['iron_sword', 'apprentice_sword'], ['铁剑', '学徒短剑']],
  [
    'skill',
    '技能',
    '星环爆发',
    '色调',
    ['ice', 'fire', 'lilac', 'strike'],
    ['冰蓝', '烈焰', '星紫', '铁剑联动'],
  ],
  ['scene', '场景', '镇街布景', '建筑', ['guild', 'smithy', 'house_0'], ['公会', '铁匠铺', '民居']],
  ['map', '地图', '晨星镇巡逻', '居民', ['balo', 'tom', 'pip', 'bain'], ['Balo', 'Tom', 'Pip', 'Bain']],
  [
    'quest',
    '任务',
    '出发前的准备',
    '首个目标',
    ['sword', 'outfit', 'fireball'],
    ['购剑', '换装', '学习火球'],
  ],
  ['balance', '数值', '同阶段武器对照', '基准', ['iron_sword', 'apprentice_sword'], ['铁剑', '学徒短剑']],
  ['arena', '仿真', '石像守护者', '种子', ['41', '42', '43'], ['41', '42', '43']],
].map(([id, label, title, field, values, labels]) => ({ id, label, title, field, values, labels }));
export function resolveJob(id, value) {
  const item = catalog.find((x) => x.id === id);
  if (!item || !item.values.includes(value ?? item.values[0])) throw Error('未知工厂或参数');
  return { ...item, value: value ?? item.values[0] };
}

// A generation recipe identifies a deliverable, not a separate character.
const actors = {
  hero: ['hero', '主角', '正面步态'],
  'hero-four': ['hero', '主角', '基础动作'],
  'hero-sword': ['hero', '主角', '铁剑三连击'],
  stride: ['hero', '主角', '足底锁定'],
  mira: ['mira', '米拉', '正面步态'],
  broken_thread_knight: ['broken_thread_knight', '断线骑士', '角色动作'],
  bristle_boar: ['bristle_boar', '野猪', '角色动作'],
};
export function asset(row) {
  const [key, name, group] = row.id === 'actor' ? (actors[row.value] ?? []) : [];
  return { key: key ?? row.value, name: name ?? row.value, group: group ?? row.value };
}
